use super::*;

#[tokio::test]
async fn helper_rejects_a_mismatched_controller_pid() {
    let id = Uuid::new_v4();
    let directory = SocketDirectory(socket_directory(id));
    fs::create_dir(&directory.0).unwrap();
    let _listener = UnixListener::bind(directory.0.join(SOCKET_NAME)).unwrap();
    let pid = std::process::id();
    assert!(
        matches!(connect(pid + 1, id).await, Err(error) if error.kind() == io::ErrorKind::PermissionDenied)
    );
    assert!(connect(pid, id).await.is_ok());
}

#[cfg(target_os = "linux")]
#[test]
fn pkexec_distinguishes_dismissal_from_missing_desktop_agent() {
    use std::os::unix::process::ExitStatusExt;
    let cancelled = authorization_error(std::process::ExitStatus::from_raw(126 << 8), "");
    let unavailable = authorization_error(
        std::process::ExitStatus::from_raw(127 << 8),
        "No session for cookie",
    );
    assert_eq!(cancelled.code, "authorization-cancelled");
    assert_eq!(unavailable.code, "authorization-failed");
}

#[test]
fn worker_workspace_is_accessible_only_to_its_user() {
    let dir = private_workspace().unwrap();
    assert_eq!(
        dir.path().metadata().unwrap().permissions().mode() & 0o777,
        0o700
    );
}
