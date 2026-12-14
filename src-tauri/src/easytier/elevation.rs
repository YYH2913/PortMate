//! One-shot authorization for the bundled core. The private IPC channel is
//! also the lease: breaking it stops the privileged process tree.
use super::*;
use std::future::Future;
use std::io;
use tokio::sync::oneshot;

#[cfg(unix)]
mod unix;
#[cfg(unix)]
use unix as platform;
#[cfg(windows)]
mod windows;
#[cfg(windows)]
use windows as platform;

const WORKER_ARG: &str = "--portmate-easytier-worker";
const AUTH_TIMEOUT: Duration = Duration::from_secs(120);
const IPC_TIMEOUT: Duration = Duration::from_secs(15);
const START_TIMEOUT: Duration = Duration::from_secs(60);
const FRAME_LIMIT: usize = 256 * 1024;

trait WorkerIo: AsyncRead + AsyncWrite + Send + Unpin {}
impl<T: AsyncRead + AsyncWrite + Send + Unpin> WorkerIo for T {}
type Channel = Box<dyn WorkerIo>;

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct LaunchRequest {
    config: EasyTierConfig,
    secret: String,
}

impl Drop for LaunchRequest {
    fn drop(&mut self) {
        self.secret.zeroize();
    }
}

#[derive(Serialize, Deserialize)]
enum Event {
    Started(u32),
    Failed(String, String),
    Log(String),
    AdapterReady,
    AdapterError,
    Ipv4(Option<std::net::Ipv4Addr>),
    PeerAdded(u32),
    PeerRemoved(u32),
    Stopped,
}

pub(super) struct ManagedRun {
    pub(super) pid: u32,
    pub(super) wait_for_adapter: bool,
    // Dropping the sender wakes the monitor even during synchronous app exit.
    stop: Option<oneshot::Sender<()>>,
    done: oneshot::Receiver<Result<(), EasyTierError>>,
}

impl ManagedRun {
    pub(super) fn try_wait(&mut self) -> Option<EasyTierError> {
        match self.done.try_recv() {
            Err(oneshot::error::TryRecvError::Empty) => None,
            Ok(Err(error)) => Some(error),
            Ok(Ok(())) | Err(oneshot::error::TryRecvError::Closed) => {
                Some(failure("network-failed", "The EasyTier helper has exited"))
            }
        }
    }

    pub(super) async fn stop(&mut self) -> Result<(), EasyTierError> {
        self.stop.take();
        tokio::time::timeout(Duration::from_secs(10), &mut self.done)
            .await
            .map_err(|_| failure("stop-failed", "Timed out waiting for EasyTier to stop"))?
            .map_err(|_| failure("stop-failed", "Lost the EasyTier helper"))?
    }
}

pub(super) struct Monitor {
    channel: Channel,
    _launcher: platform::Launcher,
    stop: oneshot::Receiver<()>,
    done: oneshot::Sender<Result<(), EasyTierError>>,
}

impl Monitor {
    pub(super) async fn read_events(self, inner: Weak<Mutex<Inner>>, id: String) {
        let Self {
            channel,
            _launcher,
            mut stop,
            done,
        } = self;
        let (mut read, mut write) = tokio::io::split(channel);
        // read_frame can consume a partial frame. Keep that future alive while
        // sending the stop byte on the other half, then wait for confirmation.
        let events = async {
            while let Ok(event) = read_frame::<Event>(&mut read).await {
                match event {
                    Event::Stopped => return Ok(()),
                    Event::Failed(code, detail) => return Err(worker_error(&code, detail)),
                    Event::Log(line) => push_log(&inner, &id, line),
                    event => apply_event(&inner, &id, event),
                }
            }
            Err(failure(
                "network-failed",
                "Lost the connection to the EasyTier helper",
            ))
        };
        tokio::pin!(events);
        let result = tokio::select! {
            biased;
            _ = &mut stop => {
                // The worker watches for a byte or EOF on this channel.
                let _ = tokio::time::timeout(Duration::from_secs(1), write.write_all(&[0])).await;
                tokio::time::timeout(Duration::from_secs(8), events)
                    .await
                    .unwrap_or_else(|_| Err(failure("stop-failed", "The EasyTier helper did not confirm shutdown")))
            }
            result = &mut events => result,
        };
        let _ = done.send(result);
    }
}

pub(super) fn needs_authorization() -> bool {
    !platform::is_elevated()
}

pub(super) async fn launch(
    window: &WebviewWindow,
    state: &AppState,
    runtime: &EasyTierRuntime,
    id: Uuid,
    config: &EasyTierConfig,
    secret: Zeroizing<String>,
) -> Result<(ManagedRun, ProcessOutput), EasyTierError> {
    if bundled::FILES.is_empty() {
        return Err(failure(
            "component-missing",
            "This build does not include EasyTier",
        ));
    }
    #[cfg(windows)]
    npcap::ensure_installed()?;
    let (mut channel, launcher) =
        tokio::time::timeout(AUTH_TIMEOUT, platform::authorize(window, id))
            .await
            .map_err(|_| failure("authorization-failed", "System authorization timed out"))??;
    // Consent can outlive the invoking window or an update request. The
    // helper cannot start networking until it receives this one request.
    ensure_idle(runtime)?;
    update_commands::ensure_not_updating(state).map_err(|e| failure("busy", e))?;
    if window
        .app_handle()
        .get_webview_window(window.label())
        .is_none()
    {
        return Err(failure(
            "authorization-cancelled",
            "Workspace window closed",
        ));
    }
    let pid = tokio::time::timeout(START_TIMEOUT, async {
        let mut secret = secret;
        let request = LaunchRequest {
            config: config.clone(),
            secret: std::mem::take(&mut *secret),
        };
        write_frame(&mut channel, &request)
            .await
            .map_err(channel_error)?;
        drop(request);
        match read_frame(&mut channel).await.map_err(channel_error)? {
            Event::Started(pid) if pid != 0 => Ok(pid),
            Event::Failed(code, detail) => Err(worker_error(&code, detail)),
            _ => Err(failure(
                "start-failed",
                "Unexpected reply from the EasyTier helper",
            )),
        }
    })
    .await
    .map_err(|_| {
        failure(
            "start-failed",
            "Timed out starting the authorized EasyTier process",
        )
    })??;
    let (stop, stop_signal) = oneshot::channel();
    let (done, completion) = oneshot::channel();
    Ok((
        ManagedRun {
            pid,
            wait_for_adapter: config.address_mode == config::AddressMode::Static,
            stop: Some(stop),
            done: completion,
        },
        ProcessOutput::Elevated(Monitor {
            channel,
            _launcher: launcher,
            stop: stop_signal,
            done,
        }),
    ))
}

fn channel_error(error: io::Error) -> EasyTierError {
    failure("authorization-failed", error)
}

fn worker_error(code: &str, detail: String) -> EasyTierError {
    failure(
        match code {
            "npcap-required" => "npcap-required",
            "npcap-conflict" => "npcap-conflict",
            "npcap-verification" => "npcap-verification",
            "component-missing" => "component-missing",
            "config-failed" => "config-failed",
            "stop-failed" => "stop-failed",
            "network-failed" => "network-failed",
            _ => "start-failed",
        },
        detail,
    )
}

async fn read_frame<T: serde::de::DeserializeOwned>(
    channel: &mut (impl AsyncRead + Unpin),
) -> io::Result<T> {
    let size = channel.read_u32().await? as usize;
    if size == 0 || size > FRAME_LIMIT {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "Invalid EasyTier message length",
        ));
    }
    let mut data = Zeroizing::new(vec![0; size]);
    channel.read_exact(&mut data).await?;
    serde_json::from_slice(&data).map_err(|_| {
        io::Error::new(
            io::ErrorKind::InvalidData,
            "Invalid EasyTier helper message",
        )
    })
}

async fn write_frame(
    channel: &mut (impl AsyncWrite + Unpin),
    message: &impl Serialize,
) -> io::Result<()> {
    let data = Zeroizing::new(serde_json::to_vec(message).map_err(io::Error::other)?);
    if data.len() > FRAME_LIMIT {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "Oversized EasyTier message",
        ));
    }
    channel.write_u32(data.len() as u32).await?;
    channel.write_all(&data).await?;
    channel.flush().await
}

#[cfg(feature = "desktop")]
pub(crate) fn run_worker_if_requested() -> Option<i32> {
    let mut args = std::env::args_os().skip(1);
    if args.next().as_deref() != Some(std::ffi::OsStr::new(WORKER_ARG)) {
        return None;
    }
    let parsed = args
        .next()
        .and_then(|value| value.to_str()?.parse::<u32>().ok())
        .filter(|pid| *pid > 0)
        .zip(
            args.next()
                .and_then(|value| Uuid::parse_str(value.to_str()?).ok()),
        );
    let Some((parent, id)) = parsed.filter(|_| args.next().is_none() && platform::is_elevated())
    else {
        return Some(1);
    };
    Some(tauri::async_runtime::block_on(async move {
        let Ok(Ok(channel)) =
            tokio::time::timeout(IPC_TIMEOUT, platform::connect(parent, id)).await
        else {
            return 1;
        };
        run_worker(channel, id).await;
        0
    }))
}

async fn run_worker(mut channel: Channel, id: Uuid) {
    let result = async {
        let request = tokio::time::timeout(IPC_TIMEOUT, read_frame(&mut channel))
            .await
            .map_err(|_| failure("start-failed", "EasyTier request timed out"))?
            .map_err(channel_error)?;
        serve_worker(&mut channel, id, request).await
    }
    .await;
    let event = match result {
        Ok(()) => Event::Stopped,
        Err(err) => Event::Failed(err.code.to_owned(), err.detail),
    };
    let _ = tokio::time::timeout(Duration::from_secs(1), write_frame(&mut channel, &event)).await;
}

async fn serve_worker(
    channel: &mut Channel,
    id: Uuid,
    mut request: LaunchRequest,
) -> Result<(), EasyTierError> {
    request.config.validate()?;
    config::validate_secret(&request.secret)?;
    if request.config.address_mode == config::AddressMode::Relay {
        return Err(failure(
            "start-failed",
            "Relay does not need the EasyTier helper",
        ));
    }
    let secret = Arc::new(Zeroizing::new(std::mem::take(&mut request.secret)));
    let (mut read, mut write) = tokio::io::split(channel);
    let mut control = [0];
    let stop = read.read(&mut control);
    tokio::pin!(stop);
    let (workspace, directory) = tauri::async_runtime::spawn_blocking(|| {
        let workspace = platform::private_workspace()?;
        let directory = bundled::prepare(workspace.path())?;
        Ok::<_, EasyTierError>((workspace, directory))
    })
    .await
    .map_err(|e| failure("component-failed", e))??;
    let component_prepare = npcap::prepare_run(workspace.path(), directory);
    let component = tokio::select! {
        biased;
        _ = &mut stop => return Ok(()),
        component = component_prepare => component?,
    };
    let id = id.to_string();
    let file_path = write_run_config(workspace.path(), &request.config, &secret, &id)?;
    let core = bundled::executable(&component.directory, "easytier-core")?;
    let (reservation, rpc) = reserve_rpc()?;
    // 2.6.4 exposes mutating RPCs with only an IP whitelist. An IPv6-only
    // whitelist on an IPv4 socket rejects every client, including local ones.
    let mut command = core_command(&core, &component.directory, &file_path, &rpc, "::1/128");
    command
        .env_clear()
        .env("RUST_LOG", "warn,CORE::INSTANCE=info")
        .arg("--file-log-dir")
        .arg(workspace.path());
    platform::configure_core(&mut command, workspace.path());
    component.configure_command(&mut command)?;
    drop(reservation);
    let (mut child, tree) =
        host_script_process::spawn(&mut command).map_err(|e| failure("start-failed", e))?;
    let pid = child
        .id()
        .ok_or_else(|| failure("start-failed", "EasyTier has no process ID"))?;
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| failure("start-failed", "Missing EasyTier output"))?;
    let stderr = child
        .stderr
        .take()
        .ok_or_else(|| failure("start-failed", "Missing EasyTier error output"))?;
    let mut process = CoreProcess { child, tree };
    let started = Event::Started(pid);
    let accepted = tokio::select! {
        biased;
        _ = &mut stop => false,
        result = tokio::time::timeout(Duration::from_secs(2), write_frame(&mut write, &started)) => matches!(result, Ok(Ok(()))),
    };
    if accepted {
        follow_core(&mut process, &mut write, stop, stdout, stderr, id, secret).await
    } else {
        terminate_core(&mut process).await
    }
}

async fn terminate_core(process: &mut CoreProcess) -> Result<(), EasyTierError> {
    #[cfg(unix)]
    if let Some(pid) = process.child.id().and_then(|pid| i32::try_from(pid).ok()) {
        // Let EasyTier release the adapter and any routes before falling
        // back to terminating the process group.
        unsafe { libc::kill(pid, libc::SIGTERM) };
        if matches!(
            tokio::time::timeout(Duration::from_secs(1), process.child.wait()).await,
            Ok(Ok(_))
        ) {
            return Ok(());
        }
    }
    process.terminate();
    tokio::time::timeout(Duration::from_secs(5), process.child.wait())
        .await
        .map_err(|_| failure("stop-failed", "Timed out stopping the EasyTier core"))?
        .map_err(|error| failure("stop-failed", error))?;
    Ok(())
}

async fn follow_core(
    process: &mut CoreProcess,
    channel: &mut (impl AsyncWrite + Unpin),
    stop: impl Future,
    stdout: impl AsyncRead + Unpin + Send + 'static,
    stderr: impl AsyncRead + Unpin + Send + 'static,
    id: String,
    secret: Arc<Zeroizing<String>>,
) -> Result<(), EasyTierError> {
    let (logs, mut output) = mpsc::channel(128);
    let (events, mut controls) = mpsc::channel(128);
    let first = forward_logs(
        stdout,
        id.clone(),
        secret.clone(),
        logs.clone(),
        events.clone(),
    );
    let second = forward_logs(stderr, id, secret, logs, events);
    tokio::pin!(stop);
    let mut logs_open = true;
    let mut events_open = true;
    let end = loop {
        enum Output {
            Event(Option<Event>),
            Log(Option<String>),
        }
        let next = tokio::select! {
            biased;
            _ = &mut stop => break Ok(()),
            status = process.child.wait() => {
                break Err(failure("network-failed", match status {
                    Ok(status) => format!("EasyTier exited: {status}"),
                    Err(error) => error.to_string(),
                }));
            }
            event = controls.recv(), if events_open => Output::Event(event),
            log = output.recv(), if logs_open => Output::Log(log),
        };
        let (event, log) = match next {
            Output::Event(Some(event)) => (Some(event), None),
            Output::Event(None) => {
                events_open = false;
                if !logs_open {
                    break Err(failure("network-failed", "EasyTier output closed"));
                }
                continue;
            }
            Output::Log(Some(log)) => (None, Some(log)),
            Output::Log(None) => {
                logs_open = false;
                if !events_open {
                    break Err(failure("network-failed", "EasyTier output closed"));
                }
                continue;
            }
        };
        // Keep the event and diagnostic streams separate: diagnostic bursts
        // may drop logs, but must never evict adapter or peer state changes.
        let sent = tokio::time::timeout(Duration::from_secs(1), async {
            if let Some(event) = event {
                write_frame(channel, &event).await?;
            }
            if let Some(log) = log {
                write_frame(channel, &Event::Log(log)).await?;
            }
            Ok::<(), io::Error>(())
        })
        .await;
        if !matches!(sent, Ok(Ok(()))) {
            first.abort();
            second.abort();
            return terminate_core(process).await;
        }
    };
    first.abort();
    second.abort();
    terminate_core(process).await?;
    end
}

fn forward_logs(
    reader: impl AsyncRead + Unpin + Send + 'static,
    id: String,
    secret: Arc<Zeroizing<String>>,
    logs: mpsc::Sender<String>,
    events: mpsc::Sender<Event>,
) -> tokio::task::JoinHandle<()> {
    tokio::spawn(async move {
        let mut reader = reader;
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
                    let line_to_forward = if oversized {
                        b"[oversized log line omitted]".as_slice()
                    } else {
                        line.as_slice()
                    };
                    if !forward_log_line(line_to_forward, &id, &secret, &logs, &events).await {
                        return;
                    }
                    line.clear();
                    oversized = false;
                } else if line.len() < 16 * 1024 {
                    line.push(*byte);
                } else {
                    oversized = true;
                }
            }
            if count == 0 {
                if !line.is_empty() || oversized {
                    let line_to_forward = if oversized {
                        b"[oversized log line omitted]".as_slice()
                    } else {
                        line.as_slice()
                    };
                    let _ = forward_log_line(line_to_forward, &id, &secret, &logs, &events).await;
                }
                return;
            }
        }
    })
}

async fn forward_log_line(
    line: &[u8],
    id: &str,
    secret: &Arc<Zeroizing<String>>,
    logs: &mpsc::Sender<String>,
    events: &mpsc::Sender<Event>,
) -> bool {
    let event = std::str::from_utf8(line)
        .ok()
        .and_then(|line| parse_console_event(line, id));
    let log = sanitize_log(line, secret);
    if let Some(event) = event {
        if events.send(event).await.is_err() {
            return false;
        }
    }
    // Logs are intentionally lossy under pressure; lifecycle events use the
    // independent bounded channel and remain reliable.
    let _ = logs.try_send(log);
    true
}

fn parse_console_event(line: &str, id: &str) -> Option<Event> {
    let marker = format!(" CORE::INSTANCE: [{id}] ");
    let (_, event) = line.split_once(&marker)?;
    if event.starts_with("tun device ready ") {
        Some(Event::AdapterReady)
    } else if event.starts_with("tun device error ") {
        Some(Event::AdapterError)
    } else if let Some(value) = event.strip_prefix("dhcp ip changed ") {
        let (_, address) = value.split_once("new=")?;
        if address.trim() == "None" {
            Some(Event::Ipv4(None))
        } else {
            let (address, _) = address.strip_prefix("Some(")?.split_once('/')?;
            Some(Event::Ipv4(Some(address.parse().ok()?)))
        }
    } else if event.starts_with("dhcp ip conflict ") {
        Some(Event::Ipv4(None))
    } else if let Some(peer) = event.strip_prefix("new peer added peer_id=") {
        Some(Event::PeerAdded(peer.trim().parse().ok()?))
    } else if let Some(peer) = event.strip_prefix("peer removed peer_id=") {
        Some(Event::PeerRemoved(peer.trim().parse().ok()?))
    } else {
        None
    }
}

fn apply_event(inner: &Weak<Mutex<Inner>>, id: &str, event: Event) {
    let Some(shared) = inner.upgrade() else {
        return;
    };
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
    let status = &mut guard.status;
    match event {
        Event::AdapterReady => {
            status.phase = "running";
            status.error = None;
        }
        Event::AdapterError => {
            status.error = Some(failure(
                "network-failed",
                "EasyTier could not initialize the virtual adapter. See Logs for details.",
            ));
        }
        Event::Ipv4(ip) => status.virtual_ipv4 = ip.map(|ip| ip.to_string()).unwrap_or_default(),
        Event::PeerAdded(peer) if status.peers.len() < 256 => {
            let id = peer.to_string();
            if status.peers.iter().all(|peer| peer.id != id) {
                status.peers.push(Peer {
                    id,
                    ..Peer::default()
                });
            }
        }
        Event::PeerRemoved(peer) => {
            status.peers.retain(|entry| entry.id != peer.to_string());
        }
        _ => {}
    }
}

#[cfg(test)]
#[path = "../../../test/rust/portmate/unit/easytier_elevation.rs"]
mod tests;
