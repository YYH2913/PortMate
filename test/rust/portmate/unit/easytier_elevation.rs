use super::*;

#[test]
fn only_the_current_instance_updates_authorized_status() {
    let line =
        |event: &str| format!("2026-12-06T07:00:00-08:00  INFO CORE::INSTANCE: [instance] {event}");
    assert!(matches!(
        parse_console_event(&line("tun device ready dev=\"tun0\""), "instance"),
        Some(Event::AdapterReady)
    ));
    assert!(parse_console_event(&line("tun device ready dev=\"tun0\""), "other").is_none());
    assert!(matches!(
        parse_console_event(&line("new peer added peer_id=42"), "instance"),
        Some(Event::PeerAdded(42))
    ));
    assert!(matches!(
        parse_console_event(&line("peer removed peer_id=42"), "instance"),
        Some(Event::PeerRemoved(42))
    ));
    assert!(matches!(
        parse_console_event(&line("dhcp ip changed old=None new=Some(10.0.0.2/24)"), "instance"),
        Some(Event::Ipv4(Some(ip))) if ip.octets() == [10, 0, 0, 2]
    ));
}

#[tokio::test]
async fn rejects_unsupported_config_before_starting_a_core() {
    let (mut controller, child) = tokio::io::duplex(4096);
    let mut config = EasyTierConfig::default();
    config.address_mode = config::AddressMode::Relay;
    let worker = tokio::spawn(run_worker(Box::new(child), Uuid::new_v4()));
    write_frame(
        &mut controller,
        &LaunchRequest {
            config,
            secret: "fixture".into(),
        },
    )
    .await
    .unwrap();
    assert!(
        matches!(read_frame(&mut controller).await, Ok(Event::Failed(_, detail)) if detail.contains("Relay"))
    );
    worker.await.unwrap();
}

#[tokio::test]
async fn rejects_oversized_private_frames_without_waiting_for_a_body() {
    let (mut write, mut read) = tokio::io::duplex(64);
    write.write_u32(FRAME_LIMIT as u32 + 1).await.unwrap();
    let error = read_frame::<LaunchRequest>(&mut read).await.err().unwrap();
    assert_eq!(error.kind(), io::ErrorKind::InvalidData);
}

#[cfg(unix)]
#[tokio::test]
async fn explicit_stop_and_controller_disconnect_reap_the_worker_child() {
    for explicit_stop in [true, false] {
        let (mut controller, channel) = tokio::io::duplex(4096);
        let (mut read, mut write) = tokio::io::split(channel);
        let mut command = tokio::process::Command::new("/bin/sleep");
        command.arg("30");
        clean_environment(&mut command);
        let (mut child, tree) = host_script_process::spawn(&mut command).unwrap();
        let stdout = child.stdout.take().unwrap();
        let stderr = child.stderr.take().unwrap();
        let mut process = CoreProcess { child, tree };
        if explicit_stop {
            controller.write_all(&[0]).await.unwrap();
        } else {
            drop(controller);
        }
        let mut stop = [0];
        tokio::time::timeout(
            Duration::from_secs(2),
            follow_core(
                &mut process,
                &mut write,
                read.read(&mut stop),
                stdout,
                stderr,
                "test".into(),
                Arc::new(Zeroizing::new("fixture".into())),
            ),
        )
        .await
        .unwrap()
        .unwrap();
        assert!(process.child.try_wait().unwrap().is_some());
    }
}
