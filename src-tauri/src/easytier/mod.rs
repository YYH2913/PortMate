//! Built-in EasyTier networking, explicitly started by the user.
use super::*;
use config::EasyTierConfig;
use tauri::Manager;

mod bundled;
mod config;
mod elevation;
pub(crate) mod npcap;

#[cfg(feature = "desktop")]
pub(crate) use elevation::run_worker_if_requested;

const VERSION: &str = env!("PORTMATE_EASYTIER_VERSION");
const MAX_LOG_LINES: usize = 160;

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct EasyTierError {
    code: &'static str,
    detail: String,
}

fn failure(code: &'static str, detail: impl ToString) -> EasyTierError {
    EasyTierError {
        code,
        detail: detail.to_string(),
    }
}

#[derive(Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
struct Peer {
    id: String,
    hostname: String,
    ipv4: String,
    route: String,
    latency: String,
    received: String,
    sent: String,
    protocol: String,
}

#[derive(Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
struct NetworkStatus {
    phase: &'static str,
    pid: Option<u32>,
    virtual_ipv4: String,
    hostname: String,
    peers: Vec<Peer>,
    logs: VecDeque<String>,
    error: Option<EasyTierError>,
    limited_status: bool,
}

struct CoreProcess {
    child: tokio::process::Child,
    tree: host_script_process::ProcessTree,
}

impl CoreProcess {
    fn terminate(&mut self) {
        self.tree.terminate();
        let _ = self.child.start_kill();
    }
}

impl Drop for CoreProcess {
    fn drop(&mut self) {
        self.terminate();
    }
}

struct DirectRun {
    core: CoreProcess,
    _files: tempfile::TempDir,
    cli: PathBuf,
    rpc: String,
    component: npcap::RunFiles,
}

enum Process {
    Direct(Box<DirectRun>),
    Elevated(elevation::ManagedRun),
}

struct Running {
    id: String,
    process: Process,
    started: Instant,
}

#[derive(Default)]
struct Inner {
    running: Option<Running>,
    status: NetworkStatus,
}

#[derive(Default)]
pub(crate) struct EasyTierRuntime {
    gate: tokio::sync::Mutex<()>,
    inner: Arc<Mutex<Inner>>,
    exiting: AtomicBool,
    npcap: npcap::NpcapRuntime,
}

impl Drop for EasyTierRuntime {
    fn drop(&mut self) {
        self.npcap.shutdown();
        inner(self).running.take();
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct EasyTierView {
    config: EasyTierConfig,
    component_ready: bool,
    component_version: &'static str,
    elevation_needed: bool,
    status: NetworkStatus,
    npcap: npcap::NpcapStatus,
}

fn authorize(window: &WebviewWindow) -> Result<(), EasyTierError> {
    if window.label() == "main" || window.label().starts_with("workspace-") {
        Ok(())
    } else {
        Err(failure(
            "unavailable",
            "EasyTier requires a workspace window",
        ))
    }
}

fn root(state: &AppState) -> Result<PathBuf, EasyTierError> {
    state
        .store_path
        .parent()
        .map(|path| path.join("easytier"))
        .ok_or_else(|| failure("config-failed", "Application data directory is unavailable"))
}

fn private_directory(path: &Path) -> Result<(), EasyTierError> {
    let mut builder = fs::DirBuilder::new();
    builder.recursive(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::DirBuilderExt;
        builder.mode(0o700);
    }
    builder
        .create(path)
        .map_err(|e| failure("config-failed", e))?;
    let metadata = fs::symlink_metadata(path).map_err(|e| failure("config-failed", e))?;
    if !metadata.is_dir() || metadata.file_type().is_symlink() {
        return Err(failure(
            "config-failed",
            "Expected a regular private directory",
        ));
    }
    Ok(())
}

fn inner(runtime: &EasyTierRuntime) -> std::sync::MutexGuard<'_, Inner> {
    runtime
        .inner
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
}

fn view(
    state: &AppState,
    runtime: &EasyTierRuntime,
    owner: &str,
) -> Result<EasyTierView, EasyTierError> {
    let root = root(state)?;
    let config = config::load_config(&root)?;
    let mut status = inner(runtime).status.clone();
    if status.phase.is_empty() {
        status.phase = "idle";
    }
    Ok(EasyTierView {
        config,
        component_ready: !bundled::FILES.is_empty(),
        component_version: VERSION,
        elevation_needed: elevation::needs_authorization(),
        status,
        npcap: runtime.npcap.status(owner),
    })
}

fn ensure_idle(runtime: &EasyTierRuntime) -> Result<(), EasyTierError> {
    runtime.npcap.ensure_idle()?;
    if runtime.exiting.load(Ordering::SeqCst) {
        return Err(failure("unavailable", "PortMate is exiting"));
    }
    if inner(runtime).running.is_some() {
        return Err(failure(
            "already-running",
            "Disconnect before changing the configuration or component",
        ));
    }
    Ok(())
}

#[tauri::command]
pub(crate) fn easy_tier_status(
    window: WebviewWindow,
    state: State<'_, AppState>,
    runtime: State<'_, EasyTierRuntime>,
) -> Result<EasyTierView, EasyTierError> {
    authorize(&window)?;
    view(&state, &runtime, window.label())
}

#[tauri::command]
pub(crate) async fn save_easy_tier_config(
    window: WebviewWindow,
    state: State<'_, AppState>,
    runtime: State<'_, EasyTierRuntime>,
    config: EasyTierConfig,
) -> Result<EasyTierView, EasyTierError> {
    authorize(&window)?;
    let _gate = runtime
        .gate
        .try_lock()
        .map_err(|_| failure("busy", "EasyTier operation is already running"))?;
    ensure_idle(&runtime)?;
    config::save_config(&root(&state)?, &config)?;
    view(&state, &runtime, window.label())
}

fn clean_environment(command: &mut tokio::process::Command) {
    // Upstream accepts configuration via ET_*; inherited values must not
    // override the UI, start a config-server client, or expose its control port.
    for (name, _) in std::env::vars_os() {
        if name.to_string_lossy().starts_with("ET_") {
            command.env_remove(name);
        }
    }
    command
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);
}

async fn bounded_output<R: tokio::io::AsyncRead + Unpin>(
    mut reader: R,
    limit: usize,
) -> Result<Vec<u8>, EasyTierError> {
    let mut bytes = Vec::new();
    let mut buffer = [0; 4096];
    loop {
        let count = reader
            .read(&mut buffer)
            .await
            .map_err(|e| failure("status-failed", e))?;
        if count == 0 {
            return Ok(bytes);
        }
        if bytes.len() + count > limit {
            return Err(failure(
                "status-failed",
                "EasyTier command output exceeds its limit",
            ));
        }
        bytes.extend_from_slice(&buffer[..count]);
    }
}

async fn command_output(
    path: &Path,
    args: &[&str],
    component: &npcap::RunFiles,
) -> Result<Vec<u8>, EasyTierError> {
    let mut command = tokio::process::Command::new(path);
    clean_environment(&mut command);
    command.args(args).current_dir(
        path.parent()
            .ok_or_else(|| failure("component-missing", "Invalid component path"))?,
    );
    component.configure_command(&mut command)?;
    let (mut child, _tree) =
        host_script_process::spawn(&mut command).map_err(|e| failure("component-failed", e))?;
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| failure("component-failed", "Missing command output"))?;
    let stderr = child
        .stderr
        .take()
        .ok_or_else(|| failure("component-failed", "Missing command error output"))?;
    tokio::time::timeout(Duration::from_secs(4), async {
        let (status, out, _) = tokio::try_join!(
            async {
                child
                    .wait()
                    .await
                    .map_err(|e| failure("component-failed", e))
            },
            bounded_output(stdout, 256 * 1024),
            bounded_output(stderr, 16 * 1024),
        )?;
        if !status.success() {
            return Err(failure(
                "component-failed",
                "EasyTier command did not succeed",
            ));
        }
        Ok(out)
    })
    .await
    .map_err(|_| failure("status-failed", "EasyTier command timed out"))?
}

#[tauri::command]
pub(crate) async fn start_easy_tier(
    window: WebviewWindow,
    state: State<'_, AppState>,
    runtime: State<'_, EasyTierRuntime>,
    config: EasyTierConfig,
    network_secret: String,
) -> Result<EasyTierView, EasyTierError> {
    authorize(&window)?;
    let secret = Zeroizing::new(network_secret);
    let _gate = runtime
        .gate
        .try_lock()
        .map_err(|_| failure("busy", "EasyTier operation is already running"))?;
    ensure_idle(&runtime)?;
    config.validate()?;
    config::validate_secret(&secret)?;
    let root = root(&state)?;
    update_commands::ensure_not_updating(&state).map_err(|e| failure("busy", e))?;
    let elevated =
        config.address_mode != config::AddressMode::Relay && elevation::needs_authorization();
    let id = Uuid::new_v4();
    let (process, pid, output) = if elevated {
        let (process, output) =
            elevation::launch(&window, &state, &runtime, id, &config, secret).await?;
        let pid = Some(process.pid);
        (Process::Elevated(process), pid, output)
    } else {
        let (direct, output) = start_direct(&root, &id.to_string(), &config, secret, || {
            ensure_start_available(&window, &state, &runtime)
        })
        .await?;
        let pid = direct.core.child.id();
        (Process::Direct(Box::new(direct)), pid, output)
    };
    ensure_start_available(&window, &state, &runtime)?;
    config::save_config(&root, &config)?;
    let id = id.to_string();
    {
        let mut guard = inner(&runtime);
        if runtime.exiting.load(Ordering::SeqCst) {
            return Err(failure("unavailable", "PortMate is exiting"));
        }
        guard.status = NetworkStatus {
            phase: "starting",
            pid,
            hostname: if elevated {
                config.hostname
            } else {
                String::new()
            },
            virtual_ipv4: if elevated && config.address_mode == config::AddressMode::Static {
                config.virtual_ipv4
            } else {
                String::new()
            },
            limited_status: elevated,
            ..NetworkStatus::default()
        };
        guard.running = Some(Running {
            id: id.clone(),
            process,
            started: Instant::now(),
        });
    }
    let shared = Arc::downgrade(&runtime.inner);
    match output {
        ProcessOutput::Direct {
            stdout,
            stderr,
            secret,
        } => {
            if let Some(stdout) = stdout {
                spawn_log_reader(stdout, shared.clone(), id.clone(), secret.clone());
            }
            if let Some(stderr) = stderr {
                spawn_log_reader(stderr, shared.clone(), id.clone(), secret);
            }
        }
        ProcessOutput::Elevated(monitor) => {
            tokio::spawn(monitor.read_events(shared.clone(), id.clone()));
        }
    }
    tokio::spawn(supervise(shared, id));
    view(&state, &runtime, window.label())
}

enum ProcessOutput {
    Direct {
        stdout: Option<tokio::process::ChildStdout>,
        stderr: Option<tokio::process::ChildStderr>,
        secret: Arc<Zeroizing<String>>,
    },
    Elevated(elevation::Monitor),
}

fn ensure_start_available(
    window: &WebviewWindow,
    state: &AppState,
    runtime: &EasyTierRuntime,
) -> Result<(), EasyTierError> {
    ensure_idle(runtime)?;
    update_commands::ensure_not_updating(state).map_err(|e| failure("busy", e))?;
    if window
        .app_handle()
        .get_webview_window(window.label())
        .is_none()
    {
        return Err(failure("unavailable", "Workspace window closed"));
    }
    Ok(())
}

async fn start_direct(
    root: &Path,
    id: &str,
    config: &EasyTierConfig,
    secret: Zeroizing<String>,
    check_launch: impl FnOnce() -> Result<(), EasyTierError>,
) -> Result<(DirectRun, ProcessOutput), EasyTierError> {
    let component_root = root.to_path_buf();
    let directory = tauri::async_runtime::spawn_blocking(move || bundled::prepare(&component_root))
        .await
        .map_err(|e| failure("component-failed", e))??;
    let component = npcap::prepare_run(root, directory).await?;
    let directory = &component.directory;
    let core = bundled::executable(directory, "easytier-core")?;
    let cli = bundled::executable(directory, "easytier-cli")?;
    for binary in [&core, &cli] {
        let output = command_output(binary, &["--version"], &component).await?;
        if !String::from_utf8_lossy(&output)
            .split_whitespace()
            .any(|word| word == VERSION || word.starts_with(&format!("{VERSION}-")))
        {
            return Err(failure(
                "version-mismatch",
                "EasyTier core and CLI must both be version 2.6.4",
            ));
        }
    }
    let mut builder = tempfile::Builder::new();
    builder.prefix("run-");
    #[cfg(unix)]
    builder.permissions(fs::Permissions::from_mode(0o700));
    let files = builder
        .tempdir_in(root)
        .map_err(|e| failure("config-failed", e))?;
    let file_path = write_run_config(files.path(), config, &secret, id)?;
    let (reservation, rpc) = reserve_rpc()?;
    let mut command = core_command(&core, directory, &file_path, &rpc, "127.0.0.1/32");
    component.configure_command(&mut command)?;
    check_launch()?;
    drop(reservation);
    let (mut child, tree) =
        host_script_process::spawn(&mut command).map_err(|e| failure("start-failed", e))?;
    let output = ProcessOutput::Direct {
        stdout: child.stdout.take(),
        stderr: child.stderr.take(),
        secret: Arc::new(secret),
    };
    Ok((
        DirectRun {
            core: CoreProcess { child, tree },
            _files: files,
            cli,
            rpc,
            component,
        },
        output,
    ))
}

fn write_run_config(
    directory: &Path,
    config: &EasyTierConfig,
    secret: &str,
    id: &str,
) -> Result<PathBuf, EasyTierError> {
    let configuration = Zeroizing::new(config::render_config(config, secret, id));
    let file_path = directory.join("network.toml");
    let mut options = OpenOptions::new();
    options.create_new(true).write(true);
    #[cfg(unix)]
    options.mode(0o600);
    options
        .open(&file_path)
        .and_then(|mut file| file.write_all(configuration.as_bytes()))
        .map_err(|e| failure("config-failed", e))?;
    Ok(file_path)
}

fn reserve_rpc() -> Result<(std::net::TcpListener, String), EasyTierError> {
    let reservation =
        std::net::TcpListener::bind("127.0.0.1:0").map_err(|e| failure("start-failed", e))?;
    let rpc = reservation
        .local_addr()
        .map_err(|e| failure("start-failed", e))?
        .to_string();
    Ok((reservation, rpc))
}

fn core_command(
    core: &Path,
    directory: &Path,
    file_path: &Path,
    rpc: &str,
    whitelist: &str,
) -> tokio::process::Command {
    let mut command = tokio::process::Command::new(core);
    clean_environment(&mut command);
    command
        .current_dir(directory)
        .arg("--config-file")
        .arg(file_path)
        .args([
            "--rpc-portal",
            rpc,
            "--rpc-portal-whitelist",
            whitelist,
            "--console-log-level",
            "warn",
            "--multi-thread",
            "true",
        ]);
    command
}

fn sanitize_log(line: &[u8], secret: &str) -> String {
    let line = String::from_utf8_lossy(line);
    if ["network_secret", "networkSecret", "NetworkIdentity"]
        .iter()
        .any(|needle| line.contains(needle))
    {
        return "[network credentials omitted]".into();
    }
    let escaped = serde_json::to_string(secret).unwrap_or_default();
    let mut text = line.replace(secret, "[redacted]");
    if escaped.len() > 2 {
        text = text.replace(&escaped[1..escaped.len() - 1], "[redacted]");
    }
    text.chars()
        .filter(|ch| !ch.is_control() || *ch == '\t')
        .take(1024)
        .collect()
}

fn spawn_log_reader<R: AsyncRead + Unpin + Send + 'static>(
    reader: R,
    inner: std::sync::Weak<Mutex<Inner>>,
    id: String,
    secret: Arc<Zeroizing<String>>,
) {
    tokio::spawn(async move {
        read_log_lines(reader, |line| {
            push_log(&inner, &id, sanitize_log(line, &secret))
        })
        .await;
    });
}

async fn read_log_lines<R: AsyncRead + Unpin>(mut reader: R, mut handle_line: impl FnMut(&[u8])) {
    let mut buffer = [0; 4096];
    let mut line = Vec::new();
    let mut oversized = false;
    loop {
        let count = match reader.read(&mut buffer).await {
            Ok(count) => count,
            Err(_) => return,
        };
        for byte in &buffer[..count] {
            if *byte == b'\n' {
                handle_line(if oversized {
                    b"[oversized log line omitted]"
                } else {
                    &line
                });
                line.clear();
                oversized = false;
            } else if line.len() < 16 * 1024 {
                line.push(*byte);
            } else {
                oversized = true;
            }
        }
        if count == 0 {
            if !line.is_empty() && !oversized {
                handle_line(&line);
            }
            return;
        }
    }
}

fn push_log(inner: &std::sync::Weak<Mutex<Inner>>, id: &str, text: String) {
    let Some(inner) = inner.upgrade() else { return };
    let mut guard = inner
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    if guard
        .running
        .as_ref()
        .is_none_or(|running| running.id != id)
    {
        return;
    }
    guard.status.logs.push_back(text);
    while guard.status.logs.len() > MAX_LOG_LINES {
        guard.status.logs.pop_front();
    }
}

async fn supervise(inner: std::sync::Weak<Mutex<Inner>>, id: String) {
    loop {
        tokio::time::sleep(Duration::from_millis(1500)).await;
        let Some(shared) = inner.upgrade() else {
            return;
        };
        let request = {
            let mut guard = shared
                .lock()
                .unwrap_or_else(std::sync::PoisonError::into_inner);
            let Some(running) = guard.running.as_mut().filter(|running| running.id == id) else {
                return;
            };
            let error = match &mut running.process {
                Process::Direct(direct) => match direct.core.child.try_wait() {
                    Ok(None) => None,
                    Ok(Some(status)) => Some(failure(
                        "network-failed",
                        format!("EasyTier exited: {status}"),
                    )),
                    Err(error) => Some(failure(
                        "network-failed",
                        format!("Cannot inspect EasyTier: {error}"),
                    )),
                },
                Process::Elevated(process) => process.try_wait(),
            };
            if let Some(error) = error {
                guard.running.take();
                guard.status.phase = "failed";
                guard.status.pid = None;
                guard.status.peers.clear();
                guard.status.virtual_ipv4.clear();
                guard.status.error = Some(error);
                return;
            }
            let elapsed = running.started.elapsed();
            match &running.process {
                Process::Direct(direct) => Some((
                    direct.cli.clone(),
                    direct.rpc.clone(),
                    elapsed,
                    direct.component.clone(),
                )),
                Process::Elevated(process) => {
                    // EasyTier creates no DHCP adapter until a peer supplies
                    // a route. A standalone DHCP node can wait indefinitely.
                    if !process.wait_for_adapter && guard.status.phase == "starting" {
                        guard.status.phase = "running";
                    } else if elapsed > Duration::from_secs(30) && guard.status.phase == "starting"
                    {
                        guard.running.take();
                        guard.status.phase = "failed";
                        guard.status.pid = None;
                        if guard.status.error.is_none() {
                            guard.status.error = Some(failure(
                                "start-failed",
                                "Timed out waiting for the EasyTier virtual adapter",
                            ));
                        }
                        guard.status.virtual_ipv4.clear();
                        return;
                    }
                    None
                }
            }
        };
        let Some(request) = request else { continue };
        let result = query_network(&request.0, &request.1, &id, &request.3).await;
        let mut guard = shared
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        if guard
            .running
            .as_ref()
            .is_none_or(|running| running.id != id)
        {
            return;
        }
        match result {
            Ok((ip, hostname, peers)) => {
                guard.status.phase = "running";
                guard.status.virtual_ipv4 = ip;
                guard.status.hostname = hostname;
                guard.status.peers = peers;
                guard.status.error = None;
            }
            Err(error)
                if request.2 > Duration::from_secs(20) && guard.status.phase == "starting" =>
            {
                guard.running.take();
                guard.status.phase = "failed";
                guard.status.pid = None;
                guard.status.error = Some(error);
                return;
            }
            Err(error) => {
                guard.status.peers.clear();
                if guard.status.phase == "running" {
                    guard.status.error = Some(error);
                }
            }
        }
    }
}

async fn query_network(
    cli: &Path,
    rpc: &str,
    id: &str,
    component: &npcap::RunFiles,
) -> Result<(String, String, Vec<Peer>), EasyTierError> {
    let node = command_output(cli, &["-p", rpc, "-o", "json", "-i", id, "node"], component).await?;
    let node: serde_json::Value = serde_json::from_slice(&node)
        .map_err(|_| failure("status-failed", "Invalid EasyTier node status"))?;
    if node.get("inst_id").and_then(|v| v.as_str()) != Some(id) {
        return Err(failure(
            "status-failed",
            "EasyTier control endpoint identity does not match",
        ));
    }
    let own_peer = node
        .get("peer_id")
        .and_then(|v| v.as_u64())
        .map(|v| v.to_string())
        .unwrap_or_default();
    let output =
        command_output(cli, &["-p", rpc, "-o", "json", "-i", id, "peer"], component).await?;
    let list: Vec<serde_json::Value> = serde_json::from_slice(&output)
        .map_err(|_| failure("status-failed", "Invalid EasyTier peer status"))?;
    let text = |value: &serde_json::Value, key: &str| {
        value
            .get(key)
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .chars()
            .take(256)
            .collect::<String>()
    };
    let peers = list
        .iter()
        .filter(|value| text(value, "id") != own_peer)
        .take(256)
        .map(|value| Peer {
            id: text(value, "id"),
            hostname: text(value, "hostname"),
            ipv4: text(value, "ipv4"),
            route: text(value, "cost"),
            latency: text(value, "lat_ms"),
            received: text(value, "rx_bytes"),
            sent: text(value, "tx_bytes"),
            protocol: text(value, "tunnel_proto"),
        })
        .collect();
    Ok((text(&node, "ipv4_addr"), text(&node, "hostname"), peers))
}

async fn stop(runtime: &EasyTierRuntime) -> Result<(), EasyTierError> {
    let running = {
        let mut guard = inner(runtime);
        guard.status.phase = "stopping";
        guard.running.take()
    };
    let result = match running {
        Some(Running {
            process: Process::Direct(mut direct),
            ..
        }) => {
            direct.core.terminate();
            tokio::time::timeout(Duration::from_secs(5), direct.core.child.wait())
                .await
                .map_err(|_| failure("stop-failed", "Timed out waiting for EasyTier to exit"))
                .and_then(|result| result.map(|_| ()).map_err(|e| failure("stop-failed", e)))
        }
        Some(Running {
            process: Process::Elevated(mut elevated),
            ..
        }) => elevated.stop().await,
        None => Ok(()),
    };
    let mut guard = inner(runtime);
    guard.status.phase = if result.is_ok() { "idle" } else { "failed" };
    guard.status.pid = None;
    guard.status.peers.clear();
    guard.status.virtual_ipv4.clear();
    guard.status.limited_status = false;
    guard.status.error = result.as_ref().err().cloned();
    result
}

#[tauri::command]
pub(crate) async fn stop_easy_tier(
    window: WebviewWindow,
    state: State<'_, AppState>,
    runtime: State<'_, EasyTierRuntime>,
) -> Result<EasyTierView, EasyTierError> {
    authorize(&window)?;
    let _gate = runtime
        .gate
        .try_lock()
        .map_err(|_| failure("busy", "EasyTier operation is already running"))?;
    stop(&runtime).await?;
    view(&state, &runtime, window.label())
}

pub(super) async fn stop_before_update(state: &AppState) -> Result<(), String> {
    if let Some(runtime) = state
        .app_handle
        .as_ref()
        .and_then(|app| app.try_state::<EasyTierRuntime>())
    {
        runtime.npcap.ensure_idle().map_err(|error| error.detail)?;
        runtime.npcap.cancel_download();
        let _gate = runtime.gate.lock().await;
        runtime.npcap.ensure_idle().map_err(|error| error.detail)?;
        stop(&runtime).await.map_err(|error| error.detail)?;
    }
    Ok(())
}

pub(super) fn shutdown_for_app(state: &AppState) {
    if let Some(runtime) = state
        .app_handle
        .as_ref()
        .and_then(|app| app.try_state::<EasyTierRuntime>())
    {
        runtime.exiting.store(true, Ordering::SeqCst);
        runtime.npcap.shutdown();
        // Dropping the process tree kills all owned descendants immediately;
        // kill-on-drop also covers cancellation of the async supervisor.
        inner(&runtime).running.take();
    }
}

pub(super) fn window_closed_for_app(state: &AppState, owner: &str) {
    if let Some(runtime) = state
        .app_handle
        .as_ref()
        .and_then(|app| app.try_state::<EasyTierRuntime>())
    {
        runtime.npcap.cancel_owner(owner);
    }
}

#[cfg(test)]
#[path = "../../../test/rust/portmate/unit/easytier.rs"]
mod tests;

#[cfg(all(
    test,
    target_os = "linux",
    not(feature = "desktop"),
    feature = "bundled-easytier"
))]
#[path = "../../../test/rust/portmate/unit/easytier_lifecycle.rs"]
mod lifecycle_tests;
