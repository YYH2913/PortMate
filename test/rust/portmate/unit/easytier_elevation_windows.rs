use super::*;

#[tokio::test]
async fn pipe_client_requires_the_controller_process_id() {
    let pid = std::process::id();
    for (controller_pid, accepted) in [(pid + 1, false), (pid, true)] {
        let id = Uuid::new_v4();
        let server = ServerOptions::new()
            .first_pipe_instance(true)
            .reject_remote_clients(true)
            .create(pipe_name(id))
            .unwrap();
        let result = tokio::time::timeout(Duration::from_secs(1), connect(controller_pid, id))
            .await
            .unwrap();
        if accepted {
            assert!(result.is_ok());
        } else {
            assert!(
                matches!(result, Err(error) if error.kind() == io::ErrorKind::PermissionDenied)
            );
        }
        drop(server);
    }
}
