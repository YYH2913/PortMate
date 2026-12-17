use super::*;

#[test]
fn ymodem_metadata_preserves_significant_file_name_whitespace() {
    let (name, size) = parse_ymodem_metadata(b" report.bin \x00123 0 0\0padding");
    assert_eq!(name, " report.bin ");
    assert_eq!(size, Some(123));

    let encoded = ymodem_metadata_block(&name, 123).unwrap();
    assert_eq!(encoded.len(), XMODEM_BLOCK_SIZE);
    let (round_trip_name, round_trip_size) = parse_ymodem_metadata(&encoded);
    assert_eq!(round_trip_name, name);
    assert_eq!(round_trip_size, size);

    let oversized = "x".repeat(XMODEM_BLOCK_SIZE);
    let error = ymodem_metadata_block(&oversized, 1).unwrap_err();
    assert!(error.contains("无法无损编码"), "{error}");
    assert!(ymodem_metadata_block("bad\0name", 1).is_err());
}

#[test]
fn ymodem_final_empty_batch_accepts_uninterpreted_header_tail() {
    let mut data = vec![0; XMODEM_BLOCK_SIZE];
    data[126] = 0xc2;
    data[127] = 0x69;
    let packet = ModemPacket { block_no: 0, data };

    assert!(crate::modem_ymodem::is_ymodem_empty_batch_block(
        MODEM_SOH, &packet
    ));
    assert!(!crate::modem_ymodem::is_ymodem_empty_batch_block(
        MODEM_STX, &packet
    ));

    let packet = ModemPacket {
        block_no: 1,
        data: packet.data.clone(),
    };
    assert!(!crate::modem_ymodem::is_ymodem_empty_batch_block(
        MODEM_SOH, &packet
    ));

    let mut nonempty_header = vec![0; XMODEM_BLOCK_SIZE];
    nonempty_header[0] = b'x';
    let packet = ModemPacket {
        block_no: 0,
        data: nonempty_header,
    };
    assert!(!crate::modem_ymodem::is_ymodem_empty_batch_block(
        MODEM_SOH, &packet
    ));
}

#[test]
fn ymodem_directory_suffix_selects_an_incoming_file_before_directory_creation() {
    let root = tempfile::tempdir().unwrap();
    let directory = root.path().join("new destination ");
    let directory_syntax = format!("{}/", directory.display());
    assert!(!directory.exists());
    assert_eq!(
        ymodem_local_target_path(&directory_syntax, " report.bin ").unwrap(),
        directory.join(" report.bin ")
    );

    let explicit_file = root.path().join("download.bin ");
    assert_eq!(
        ymodem_local_target_path(explicit_file.to_str().unwrap(), "ignored.bin").unwrap(),
        explicit_file
    );
}

#[test]
fn remote_modem_command_uses_raw_tty_and_non_echoing_markers() {
    let token = "modem-token-1";
    let command = modem_remote_command(
        TransferProtocol::Ymodem,
        true,
        "/tmp/transfers/file.bin",
        token,
    );
    assert!(command.contains("stty raw -echo"));
    assert!(command.contains("stty sane"));
    assert!(command.contains("rb -y"));
    assert!(command.contains(token));
    assert!(!command.contains("__PORTMATE_MODEM_modem-token-1_READY__"));
    assert!(!command.contains("__PORTMATE_MODEM_modem-token-1_DONE__"));

    let xmodem_upload = modem_remote_command(
        TransferProtocol::Xmodem,
        true,
        "/tmp/nested-transfers/file.bin.portmate-part",
        token,
    );
    assert!(
        xmodem_upload.contains("mkdir -p '/tmp/nested-transfers' && cd '/tmp/nested-transfers' &&"),
        "{xmodem_upload}"
    );
    assert!(
        xmodem_upload.contains("rm -f 'file.bin.portmate-part' && rx 'file.bin.portmate-part'"),
        "{xmodem_upload}"
    );
    assert!(
        !xmodem_upload.contains("rx '/tmp/nested-transfers/file.bin.portmate-part'"),
        "{xmodem_upload}"
    );

    let quoted_xmodem_upload = modem_remote_command(
        TransferProtocol::Xmodem,
        true,
        "/tmp/nested transfer/file name 'one'.bin.portmate-part",
        token,
    );
    assert!(
        quoted_xmodem_upload
            .contains("mkdir -p '/tmp/nested transfer' && cd '/tmp/nested transfer' &&"),
        "{quoted_xmodem_upload}"
    );
    assert!(
        quoted_xmodem_upload.contains(
            r#"rm -f 'file name '\''one'\''.bin.portmate-part' && rx 'file name '\''one'\''.bin.portmate-part'"#
        ),
        "{quoted_xmodem_upload}"
    );

    let root_command = modem_remote_command(TransferProtocol::Zmodem, true, "/file.bin", token);
    assert!(root_command.contains("mkdir -p '/'"), "{root_command}");
    assert!(root_command.contains("cd '/'"), "{root_command}");
    assert!(root_command.contains("rz -y"), "{root_command}");

    let finalize =
        xmodem_remote_finalize_command("/tmp/file.bin.portmate-part", "/tmp/file.bin", 37, token);
    assert!(finalize.contains("portable_path()"));
    assert!(finalize.contains("truncate -s 37"));
    assert!(finalize.contains("count=37"));
    assert!(finalize.contains("portmate_status"));
    assert!(!finalize.contains(" status="));
    assert!(!finalize.contains(" -- \"$target\""));
    assert!(!finalize.contains("mv -f --"));
    assert!(!finalize.contains("rm -f --"));
    assert!(finalize.ends_with('\r'));
    let atomic_finalize =
        remote_modem_finalize_command("/tmp/file.bin.portmate-part", "/tmp/file.bin", token);
    assert!(atomic_finalize.contains("mv -f \"$part\" \"$target\""));
    assert!(atomic_finalize.contains("__PORTMATE_MODEM_FINALIZE_%s_DONE__"));
    assert!(atomic_finalize.ends_with('\r'));
    assert!(is_modem_timeout("modem byte timeout"));
    assert!(is_modem_timeout("timed out waiting for modem ACK"));
}

#[cfg(unix)]
#[test]
fn remote_modem_upload_finalizes_relative_paths_in_the_original_shell_directory() {
    for protocol in [
        TransferProtocol::Xmodem,
        TransferProtocol::Ymodem,
        TransferProtocol::Zmodem,
    ] {
        let root = tempfile::tempdir().unwrap();
        fs::create_dir_all(root.path().join("other/nested/sub")).unwrap();
        let target = "nested/sub/received.bin";
        let part = remote_resume_part_path(target);
        let start = modem_remote_command(protocol.clone(), true, &part, "upload");
        let finalize = if protocol == TransferProtocol::Xmodem {
            xmodem_remote_finalize_command(&part, target, 3, "finish")
        } else {
            remote_modem_finalize_command(&part, target, "finish")
        };
        let script = format!(
            r#"original=$PWD
               stty() {{ :; }}
               rx() {{ printf 'abcPAD' > "$1"; }}
               rb() {{ printf 'abc' > received.bin.portmate-part; }}
               rz() {{ rb; }}
               {}
               {}
               test "$PWD" = "$original""#,
            start.trim_end_matches('\r'),
            finalize.trim_end_matches('\r'),
        );
        let output = Command::new("sh")
            .arg("-c")
            .arg(script)
            .current_dir(root.path())
            .env("CDPATH", "other")
            .output()
            .unwrap();
        let stdout = String::from_utf8_lossy(&output.stdout);
        assert!(
            output.status.success() && stdout.contains("_finish_DONE__"),
            "{protocol:?}: {stdout} {}",
            String::from_utf8_lossy(&output.stderr)
        );
        assert_eq!(fs::read(root.path().join(target)).unwrap(), b"abc");
        assert!(!root.path().join(&part).exists());
        assert!(!root.path().join("other").join(&part).exists());
    }
}

#[cfg(unix)]
#[test]
fn xmodem_remote_finalize_command_handles_dash_prefixed_path() {
    let root = tempfile::tempdir().unwrap();
    let target = root.path().join("-received.bin");
    let part = root.path().join("-received.bin.portmate-part");
    fs::write(&part, b"abcdef").unwrap();

    let command = xmodem_remote_finalize_command(
        "-received.bin.portmate-part",
        "-received.bin",
        3,
        "modem-token",
    );
    let output = Command::new("sh")
        .arg("-c")
        .arg(command.trim_end_matches('\r'))
        .current_dir(root.path())
        .output()
        .unwrap();

    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    assert_eq!(fs::read(&target).unwrap(), b"abc");
    assert!(!part.exists());
    assert!(
        String::from_utf8_lossy(&output.stdout).contains("__PORTMATE_XMODEM_modem-token_DONE__")
    );
}

#[cfg(unix)]
#[test]
fn remote_modem_finalize_command_moves_part_atomically() {
    let root = tempfile::tempdir().unwrap();
    let part = root.path().join("-received.bin.portmate-part");
    let target = root.path().join("-received.bin");
    fs::write(&part, b"complete modem payload").unwrap();
    fs::write(&target, b"old payload").unwrap();

    let command = remote_modem_finalize_command(
        "-received.bin.portmate-part",
        "-received.bin",
        "modem-token",
    );
    let output = Command::new("sh")
        .arg("-c")
        .arg(command.trim_end_matches('\r'))
        .current_dir(root.path())
        .output()
        .unwrap();

    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    assert_eq!(fs::read(&target).unwrap(), b"complete modem payload");
    assert!(!part.exists());
    assert!(String::from_utf8_lossy(&output.stdout)
        .contains("__PORTMATE_MODEM_FINALIZE_modem-token_DONE__"));
}

#[cfg(unix)]
#[test]
fn xmodem_remote_finalize_falls_back_when_truncate_fails() {
    use std::os::unix::fs::PermissionsExt;

    let root = tempfile::tempdir().unwrap();
    let target = root.path().join("received.bin");
    let part = root.path().join("received.bin.portmate-part");
    fs::write(&part, b"abcdef").unwrap();
    let tools = root.path().join("tools");
    fs::create_dir_all(&tools).unwrap();
    let truncate = tools.join("truncate");
    fs::write(&truncate, "#!/bin/sh\nexit 1\n").unwrap();
    let mut permissions = fs::metadata(&truncate).unwrap().permissions();
    permissions.set_mode(0o755);
    fs::set_permissions(&truncate, permissions).unwrap();
    let inherited_path = std::env::var_os("PATH").unwrap_or_default();
    let path =
        std::env::join_paths(std::iter::once(tools).chain(std::env::split_paths(&inherited_path)))
            .unwrap();

    let output = Command::new("sh")
        .arg("-c")
        .arg(
            xmodem_remote_finalize_command(
                "received.bin.portmate-part",
                "received.bin",
                3,
                "modem-token",
            )
            .trim_end_matches('\r'),
        )
        .current_dir(root.path())
        .env("PATH", path)
        .output()
        .unwrap();

    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    assert_eq!(fs::read(&target).unwrap(), b"abc");
    assert!(!part.exists());
    assert!(
        String::from_utf8_lossy(&output.stdout).contains("__PORTMATE_XMODEM_modem-token_DONE__")
    );
}

#[test]
fn modem_sender_retries_packet_and_eot_after_ack_timeout() {
    tauri::async_runtime::block_on(async {
        let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
        let address = listener.local_addr().unwrap();
        let payload = b"retry after a lost ACK";
        let expected_packet = modem_packet_bytes(MODEM_SOH, 1, payload, XMODEM_BLOCK_SIZE, true);
        let packet_len = expected_packet.len();
        let (release_tx, release_rx) = tokio::sync::oneshot::channel();
        let server = tokio::spawn(async move {
            let (mut socket, _) = listener.accept().await.unwrap();
            let mut first_packet = vec![0_u8; packet_len];
            socket.read_exact(&mut first_packet).await.unwrap();
            let mut retry_packet = vec![0_u8; packet_len];
            socket.read_exact(&mut retry_packet).await.unwrap();
            socket.write_all(&[MODEM_ACK]).await.unwrap();

            let mut first_eot = [0_u8; 1];
            socket.read_exact(&mut first_eot).await.unwrap();
            let mut retry_eot = [0_u8; 1];
            socket.read_exact(&mut retry_eot).await.unwrap();
            socket.write_all(&[MODEM_ACK]).await.unwrap();
            let _ = release_rx.await;

            assert_eq!(first_eot, [MODEM_EOT]);
            assert_eq!(retry_eot, first_eot);
            (first_packet, retry_packet)
        });

        let profile = test_tcp_profile(ConnectionConfig::Tcp(portmate_core::TcpConnection {
            host: "127.0.0.1".to_string(),
            port: address.port(),
            reconnect: false,
            ..Default::default()
        }));
        let root = std::env::temp_dir().join(format!("portmate-modem-retry-{}", Uuid::new_v4()));
        let state = test_app_state(profile.clone(), root.join("portmate-store.sqlite3"));
        open_tcp_session(&state, profile.clone()).await.unwrap();
        let receiver = runtime_tap_receiver(&state, &profile.id).unwrap();
        let mut reader = ModemByteReader::new(receiver, Arc::new(AtomicBool::new(false)))
            .watch_connection(Arc::clone(&state.store), profile.id.clone());

        modem_send_packet_bytes_with_retries(
            &state,
            &profile.id,
            &mut reader,
            1,
            &expected_packet,
            Duration::from_millis(50),
        )
        .await
        .unwrap();
        modem_finish_eot_with_timeout(&state, &profile.id, &mut reader, Duration::from_millis(50))
            .await
            .unwrap();

        let _ = release_tx.send(());
        let (first_packet, retry_packet) =
            tokio::time::timeout(TEST_RUNTIME_TRANSITION_TIMEOUT, server)
                .await
                .expect("modem retry server timed out")
                .expect("modem retry server failed");
        assert_eq!(first_packet, expected_packet);
        assert_eq!(retry_packet, first_packet);
        tokio::time::timeout(TEST_RUNTIME_TRANSITION_TIMEOUT, async {
            loop {
                if !state.tcp.lock().unwrap().contains_key(&profile.id) {
                    break;
                }
                tokio::time::sleep(Duration::from_millis(10)).await;
            }
        })
        .await
        .expect("modem retry session did not close");
        let _ = fs::remove_dir_all(root);
    });
}

#[test]
fn modem_ready_marker_discards_stale_bytes_and_preserves_handshake() {
    tauri::async_runtime::block_on(async {
        let (tap, receiver) = broadcast::channel(8);
        tap.send(b"old-C-old-__PORTMATE_MODEM_token_REA".to_vec())
            .unwrap();
        tap.send([b"DY__".as_slice(), &[MODEM_CRC_REQUEST]].concat())
            .unwrap();

        let mut reader = ModemByteReader::after_marker(
            receiver,
            "__PORTMATE_MODEM_token_READY__",
            Arc::new(AtomicBool::new(false)),
            None,
        )
        .await
        .unwrap();
        assert_eq!(
            reader.next_byte(Duration::from_millis(10)).await.unwrap(),
            MODEM_CRC_REQUEST
        );
    });
}

#[test]
fn modem_marker_and_byte_waits_observe_cancellation_promptly() {
    tauri::async_runtime::block_on(async {
        let (marker_tap, marker_receiver) = broadcast::channel(8);
        let marker_cancel = Arc::new(AtomicBool::new(false));
        let cancel = Arc::clone(&marker_cancel);
        let cancel_task = tokio::spawn(async move {
            tokio::time::sleep(Duration::from_millis(20)).await;
            cancel.store(true, Ordering::SeqCst);
        });
        let started = Instant::now();
        let result = ModemByteReader::after_marker(
            marker_receiver,
            "__PORTMATE_MODEM_never_READY__",
            marker_cancel,
            None,
        )
        .await;
        let error = match result {
            Ok(_) => panic!("cancelled modem marker wait unexpectedly succeeded"),
            Err(error) => error,
        };
        assert_eq!(error, TRANSFER_CANCELLED_MESSAGE);
        assert!(started.elapsed() < Duration::from_secs(1));
        cancel_task.await.unwrap();
        drop(marker_tap);

        let (byte_tap, byte_receiver) = broadcast::channel(8);
        let byte_cancel = Arc::new(AtomicBool::new(false));
        let cancel = Arc::clone(&byte_cancel);
        let cancel_task = tokio::spawn(async move {
            tokio::time::sleep(Duration::from_millis(20)).await;
            cancel.store(true, Ordering::SeqCst);
        });
        let mut reader = ModemByteReader::new(byte_receiver, byte_cancel);
        let started = Instant::now();
        let error = reader.next_byte(Duration::from_secs(15)).await.unwrap_err();
        assert_eq!(error, TRANSFER_CANCELLED_MESSAGE);
        assert!(started.elapsed() < Duration::from_secs(1));
        cancel_task.await.unwrap();
        drop(byte_tap);
    });
}

#[test]
fn modem_byte_wait_fails_when_session_starts_reconnecting() {
    tauri::async_runtime::block_on(async {
        let profile = test_tcp_profile(ConnectionConfig::Tcp(portmate_core::TcpConnection {
            host: "127.0.0.1".to_string(),
            port: 9,
            reconnect: true,
            ..Default::default()
        }));
        let root =
            std::env::temp_dir().join(format!("portmate-modem-disconnect-{}", Uuid::new_v4()));
        let state = test_app_state(profile.clone(), root.join("portmate-store.sqlite3"));
        state
            .store
            .lock()
            .unwrap()
            .open_session(&profile.id)
            .unwrap();
        let (tap, receiver) = broadcast::channel(8);
        let mut reader = ModemByteReader::new(receiver, Arc::new(AtomicBool::new(false)))
            .watch_connection(Arc::clone(&state.store), profile.id.clone());
        state
            .store
            .lock()
            .unwrap()
            .set_runtime_status_with_reason(
                &profile.id,
                SessionStatus::Reconnecting,
                Some("test transport loss".to_string()),
            )
            .unwrap();

        let started = Instant::now();
        let error = reader.next_byte(Duration::from_secs(15)).await.unwrap_err();
        assert!(error.contains("modem session disconnected"), "{error}");
        assert!(error.contains("Reconnecting"), "{error}");
        assert!(started.elapsed() < Duration::from_secs(1));
        drop(tap);
        let _ = fs::remove_dir_all(root);
    });
}

#[test]
fn modem_reader_drains_queued_bytes_before_observing_disconnect() {
    tauri::async_runtime::block_on(async {
        let profile = test_tcp_profile(ConnectionConfig::Tcp(portmate_core::TcpConnection {
            host: "127.0.0.1".to_string(),
            port: 9,
            reconnect: false,
            ..Default::default()
        }));
        let root =
            std::env::temp_dir().join(format!("portmate-modem-final-byte-{}", Uuid::new_v4()));
        let state = test_app_state(profile.clone(), root.join("portmate-store.sqlite3"));
        state
            .store
            .lock()
            .unwrap()
            .open_session(&profile.id)
            .unwrap();
        let (tap, receiver) = broadcast::channel(8);
        let mut reader = ModemByteReader::new(receiver, Arc::new(AtomicBool::new(false)))
            .watch_connection(Arc::clone(&state.store), profile.id.clone());
        tap.send(vec![MODEM_ACK]).unwrap();
        state
            .store
            .lock()
            .unwrap()
            .set_runtime_status_with_reason(
                &profile.id,
                SessionStatus::Disconnected,
                Some("peer closed after final ACK".to_string()),
            )
            .unwrap();

        assert_eq!(
            reader.next_byte(Duration::from_millis(50)).await.unwrap(),
            MODEM_ACK
        );
        let error = reader
            .next_byte(Duration::from_millis(50))
            .await
            .unwrap_err();
        assert!(error.contains("modem session disconnected"), "{error}");
        let _ = fs::remove_dir_all(root);
    });
}
