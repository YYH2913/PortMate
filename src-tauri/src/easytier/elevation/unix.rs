use super::*;
use tokio::net::{UnixListener, UnixStream};

pub(super) struct Launcher {
    _child: tokio::process::Child,
}

const SOCKET_NAME: &str = "control";

fn socket_directory(id: Uuid) -> PathBuf {
    Path::new("/tmp").join(format!("portmate-easytier-{id}"))
}

pub(super) fn is_elevated() -> bool {
    // SAFETY: no arguments or pointers.
    unsafe { libc::geteuid() == 0 }
}

pub(super) async fn authorize(
    _window: &WebviewWindow,
    id: Uuid,
) -> Result<(Channel, Launcher), EasyTierError> {
    let path = socket_directory(id);
    let mut builder = fs::DirBuilder::new();
    use std::os::unix::fs::DirBuilderExt;
    builder.mode(0o700);
    builder.create(&path).map_err(channel_error)?;
    let directory = SocketDirectory(path);
    let listener = UnixListener::bind(directory.0.join(SOCKET_NAME)).map_err(channel_error)?;
    let (mut command, _executable) =
        tokio::task::spawn_blocking(move || authorization_command(std::process::id(), id))
            .await
            .map_err(|e| failure("authorization-failed", e))??;
    let mut launcher = command
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(channel_error)?;
    let stderr = launcher.stderr.take().ok_or_else(|| {
        failure(
            "authorization-failed",
            "Missing system authorization diagnostics",
        )
    })?;
    let diagnostics = tokio::spawn(async move {
        // Drain the subprocess pipe even after reaching the display limit.
        let mut stderr = stderr;
        let mut bytes = Vec::new();
        let _ = (&mut stderr).take(8192).read_to_end(&mut bytes).await;
        let _ = tokio::io::copy(&mut stderr, &mut tokio::io::sink()).await;
        bytes
    });
    loop {
        tokio::select! {
            result = listener.accept() => {
                let (peer, _) = result.map_err(channel_error)?;
                if peer.peer_cred().is_ok_and(|cred| cred.uid() == 0) {
                    // The worker exits on EOF even if the authorization
                    // command has switched to a different effective user.
                    return Ok((Box::new(peer), Launcher { _child: launcher }));
                }
            }
            status = launcher.wait() => {
                let status = status.map_err(channel_error)?;
                let bytes = diagnostics.await.unwrap_or_default();
                let diagnostic = String::from_utf8_lossy(&bytes);
                return Err(authorization_error(status, &diagnostic));
            }
        }
    }
}

struct SocketDirectory(PathBuf);

impl Drop for SocketDirectory {
    fn drop(&mut self) {
        let _ = fs::remove_file(self.0.join(SOCKET_NAME));
        let _ = fs::remove_dir(&self.0);
    }
}

#[cfg(target_os = "linux")]
fn authorization_command(
    parent: u32,
    id: Uuid,
) -> Result<(tokio::process::Command, Option<fs::File>), EasyTierError> {
    let pkexec = Path::new("/usr/bin/pkexec");
    if !pkexec.is_file() {
        return Err(failure(
            "authorization-unavailable",
            "Install polkit and run a desktop authentication agent",
        ));
    }
    let executable = std::env::current_exe().map_err(channel_error)?;
    // The private AppImage mount belongs to the desktop user. Use a sealed
    // copy of the running image to avoid extracting a root AppImage in /tmp.
    let image = if std::env::var_os("APPDIR")
        .is_some_and(|appdir| !appdir.is_empty() && executable.starts_with(Path::new(&appdir)))
    {
        Some(sealed_executable().map_err(channel_error)?)
    } else {
        None
    };
    use std::os::fd::AsRawFd;
    let program = image.as_ref().map_or(executable, |file| {
        PathBuf::from(format!("/proc/{parent}/fd/{}", file.as_raw_fd()))
    });
    let mut command = tokio::process::Command::new(pkexec);
    command
        .arg("--disable-internal-agent")
        .arg(program)
        .arg(WORKER_ARG)
        .arg(parent.to_string())
        .arg(id.to_string());
    Ok((command, image))
}

#[cfg(target_os = "linux")]
fn sealed_executable() -> io::Result<fs::File> {
    use std::os::fd::{AsRawFd, FromRawFd};

    let name = c"portmate-easytier";
    let flags = libc::MFD_CLOEXEC | libc::MFD_ALLOW_SEALING;
    let mut fd = unsafe { libc::memfd_create(name.as_ptr(), flags | libc::MFD_EXEC) };
    // Older kernels implement memfd but lack the explicit MFD_EXEC flag.
    if fd < 0 && io::Error::last_os_error().raw_os_error() == Some(libc::EINVAL) {
        fd = unsafe { libc::memfd_create(name.as_ptr(), flags) };
    }
    if fd < 0 {
        return Err(io::Error::last_os_error());
    }
    let mut file = unsafe { fs::File::from_raw_fd(fd) };
    io::copy(&mut fs::File::open("/proc/self/exe")?, &mut file)?;
    let seals = libc::F_SEAL_GROW | libc::F_SEAL_SHRINK | libc::F_SEAL_WRITE | libc::F_SEAL_SEAL;
    if unsafe { libc::fcntl(file.as_raw_fd(), libc::F_ADD_SEALS, seals) } < 0 {
        return Err(io::Error::last_os_error());
    }
    // An executable image must not be held open for writing, even when sealed.
    fs::File::open(format!("/proc/self/fd/{}", file.as_raw_fd()))
}

#[cfg(target_os = "macos")]
fn authorization_command(
    parent: u32,
    id: Uuid,
) -> Result<(tokio::process::Command, Option<fs::File>), EasyTierError> {
    const SCRIPT: &str = r#"
on run argv
    set toolPath to quoted form of (item 1 of argv)
    set workerFlag to quoted form of (item 2 of argv)
    set parentId to quoted form of (item 3 of argv)
    set sessionId to quoted form of (item 4 of argv)
    do shell script ("exec " & toolPath & " " & workerFlag & " " & parentId & " " & sessionId) with administrator privileges
end run
"#;
    let executable = std::env::current_exe().map_err(channel_error)?;
    let mut command = tokio::process::Command::new("/usr/bin/osascript");
    command.args(["-e", SCRIPT]).arg(executable);
    command
        .arg(WORKER_ARG)
        .arg(parent.to_string())
        .arg(id.to_string());
    Ok((command, None))
}

#[cfg(not(any(target_os = "linux", target_os = "macos")))]
fn authorization_command(
    _parent: u32,
    _id: Uuid,
) -> Result<(tokio::process::Command, Option<fs::File>), EasyTierError> {
    Err(failure(
        "authorization-unavailable",
        "Desktop authorization is unavailable on this platform",
    ))
}

fn authorization_error(status: std::process::ExitStatus, diagnostic: &str) -> EasyTierError {
    if (cfg!(target_os = "linux") && status.code() == Some(126))
        || (cfg!(target_os = "macos") && diagnostic.contains("(-128)"))
    {
        return failure(
            "authorization-cancelled",
            "System authorization was cancelled",
        );
    }
    if cfg!(target_os = "linux") && diagnostic.contains("No authentication agent") {
        return failure(
            "authorization-unavailable",
            "No desktop authentication agent is running",
        );
    }
    let detail = diagnostic
        .lines()
        .next()
        .map(str::trim)
        .filter(|line| !line.is_empty());
    failure(
        "authorization-failed",
        detail.map_or_else(
            || format!("System authorization exited without starting EasyTier ({status})"),
            |line| line.chars().take(512).collect(),
        ),
    )
}

pub(super) async fn connect(parent: u32, id: Uuid) -> io::Result<Channel> {
    let peer = UnixStream::connect(socket_directory(id).join(SOCKET_NAME)).await?;
    let credentials = peer.peer_cred()?;
    if credentials.pid().and_then(|pid| u32::try_from(pid).ok()) != Some(parent) {
        return Err(io::Error::new(
            io::ErrorKind::PermissionDenied,
            "Unexpected EasyTier controller",
        ));
    }
    Ok(Box::new(peer))
}

pub(super) fn private_workspace() -> Result<tempfile::TempDir, EasyTierError> {
    tempfile::Builder::new()
        .prefix("portmate-easytier-root-")
        .permissions(fs::Permissions::from_mode(0o700))
        .tempdir_in("/tmp")
        .map_err(|e| failure("component-failed", e))
}

pub(super) fn configure_core(command: &mut tokio::process::Command, workspace: &Path) {
    command
        .env("PATH", "/usr/sbin:/usr/bin:/sbin:/bin")
        .env("TMPDIR", workspace);
}

#[cfg(test)]
#[path = "../../../../test/rust/portmate/unit/easytier_elevation_unix.rs"]
mod tests;
