use super::transport_timing::{TCP_RUNTIME_SHUTDOWN_TIMEOUT, TCP_RUNTIME_WRITE_TIMEOUT};
use super::*;

pub(super) struct TcpRuntime {
    pub(super) runtime_id: String,
    pub(super) writer: Arc<tokio::sync::Mutex<TcpWriteHalf>>,
    pub(super) tap: broadcast::Sender<Vec<u8>>,
    pub(super) closed: Arc<AtomicBool>,
    pub(super) telnet: Option<Arc<TelnetRuntimeState>>,
}

pub(super) async fn shutdown_tcp_writer(
    writer: &Arc<tokio::sync::Mutex<TcpWriteHalf>>,
    label: &str,
) -> Result<(), String> {
    tokio::time::timeout(TCP_RUNTIME_SHUTDOWN_TIMEOUT, async {
        let mut writer = writer.lock().await;
        writer.shutdown().await
    })
    .await
    .map_err(|_| {
        format!(
            "{label} socket shutdown exceeded {}ms",
            TCP_RUNTIME_SHUTDOWN_TIMEOUT.as_millis()
        )
    })?
    .map_err(|error| format!("{label} socket shutdown failed: {error}"))
}

pub(super) async fn write_tcp_bytes_with_timeout(
    writer: &Arc<tokio::sync::Mutex<TcpWriteHalf>>,
    bytes: &[u8],
    timeout: Duration,
    label: &str,
) -> Result<(), String> {
    write_tcp_bytes_with_cancellation(writer, bytes, timeout, label, None).await
}

pub(super) async fn write_tcp_bytes_with_cancellation(
    writer: &Arc<tokio::sync::Mutex<TcpWriteHalf>>,
    bytes: &[u8],
    timeout: Duration,
    label: &str,
    cancellation: Option<&AtomicBool>,
) -> Result<(), String> {
    tokio::time::timeout(timeout, async {
        let mut writer = writer.lock().await;
        if cancellation.is_some_and(|flag| flag.load(Ordering::SeqCst)) {
            return Err(std::io::Error::new(
                std::io::ErrorKind::Interrupted,
                "发送已取消",
            ));
        }
        writer.write_all(bytes).await
    })
    .await
    .map_err(|_| format!("{label}超时（{} ms）", timeout.as_millis()))?
    .map_err(|error| format!("{label}失败: {error}"))
}

pub(super) async fn write_tcp_bytes(
    writer: &Arc<tokio::sync::Mutex<TcpWriteHalf>>,
    bytes: &[u8],
    label: &str,
) -> Result<(), String> {
    write_tcp_bytes_with_timeout(writer, bytes, TCP_RUNTIME_WRITE_TIMEOUT, label).await
}

pub(super) async fn open_tcp_session(
    state: &AppState,
    profile: SessionProfile,
) -> Result<SessionSummary, String> {
    let (tcp, label) = tcp_connection_details(&profile)?;
    if let Some(existing) = {
        let mut connections = state.tcp.lock().map_err(|error| error.to_string())?;
        connections.remove(&profile.id)
    } {
        existing.closed.store(true, Ordering::SeqCst);
        if let Err(error) = shutdown_tcp_writer(&existing.writer, label).await {
            eprintln!("PortMate: failed to close replaced {label} runtime: {error}");
        }
    }

    let stream = connect_tcp_transport(&tcp, label).await?;

    let runtime_id = Uuid::new_v4().to_string();
    let (read_half, write_half) = stream.split();
    let writer = Arc::new(tokio::sync::Mutex::new(write_half));
    let (tap, _) = broadcast::channel(1024);
    let closed = Arc::new(AtomicBool::new(false));
    let telnet = TelnetRuntimeState::from_profile(&profile);
    {
        let mut connections = state.tcp.lock().map_err(|error| error.to_string())?;
        connections.insert(
            profile.id.clone(),
            TcpRuntime {
                runtime_id: runtime_id.clone(),
                writer: Arc::clone(&writer),
                tap: tap.clone(),
                closed: Arc::clone(&closed),
                telnet: telnet.as_ref().map(Arc::clone),
            },
        );
    }

    let finalize_result = match state.store.lock() {
        Ok(mut store) => {
            commit_tracked_store_mutation(&mut store, &state.store_path, |next_store| {
                mark_session_connected_with_events(
                    next_store,
                    &profile,
                    [format!("PortMate: {label} socket connected")],
                )
            })
        }
        Err(error) => Err(error.to_string()),
    };
    let summary = match finalize_result {
        Ok(summary) => summary,
        Err(error) => {
            closed.store(true, Ordering::SeqCst);
            let cleanup_error = remove_runtime_if_owned(&state.tcp, &profile.id, |runtime| {
                runtime.runtime_id == runtime_id
            })
            .err();
            let shutdown_error = shutdown_tcp_writer(&writer, label).await.err();
            let mut errors = vec![error];
            if let Some(cleanup_error) = cleanup_error {
                errors.push(format!("{label} runtime cleanup failed: {cleanup_error}"));
            }
            if let Some(shutdown_error) = shutdown_error {
                errors.push(shutdown_error);
            }
            return Err(errors.join("; "));
        }
    };

    tauri::async_runtime::spawn(read_tcp_stream(TcpReadTask {
        state: state.clone(),
        profile,
        runtime_id,
        label: label.to_string(),
        tap,
        writer,
        read_half,
        closed,
        telnet,
    }));
    Ok(summary)
}

pub(super) struct TcpReadTask {
    pub(super) state: AppState,
    pub(super) profile: SessionProfile,
    pub(super) runtime_id: String,
    pub(super) label: String,
    pub(super) tap: broadcast::Sender<Vec<u8>>,
    pub(super) writer: Arc<tokio::sync::Mutex<TcpWriteHalf>>,
    pub(super) read_half: TcpReadHalf,
    pub(super) closed: Arc<AtomicBool>,
    pub(super) telnet: Option<Arc<TelnetRuntimeState>>,
}

enum TcpReaderTransition {
    Disconnect,
    Reconnect,
}

pub(super) fn read_tcp_stream(
    task: TcpReadTask,
) -> std::pin::Pin<Box<dyn std::future::Future<Output = ()> + Send + 'static>> {
    Box::pin(async move {
        let TcpReadTask {
            state,
            profile,
            runtime_id,
            label,
            tap,
            writer,
            mut read_half,
            closed,
            telnet,
        } = task;
        let io = state.session_io();
        let session_id = profile.id.clone();
        let mut buffer = vec![0_u8; 8192];
        let mut telnet = telnet.map(TelnetNegotiator::new);
        let mut disconnect_reason = None;
        let mut disconnect_reason_recorded = false;
        let mut decoder = StreamDecoder::default();

        'read_loop: loop {
            if closed.load(Ordering::SeqCst) {
                break;
            }
            // shutdown() only closes the sending direction. A peer may keep
            // its half open forever, so periodically observe local cancellation.
            let received = tokio::select! {
                result = read_half.read(&mut buffer) => result,
                _ = tokio::time::sleep(Duration::from_millis(25)) => continue,
            };
            match received {
                Ok(0) => break,
                Ok(size) => {
                    let _telnet_lane_guard = if telnet.is_some() {
                        match acquire_telnet_protocol_lane(&io.runtimes, &session_id).await {
                            Ok(guard) => guard,
                            Err(error) => {
                                disconnect_reason = Some(format!(
                                    "{label} Telnet negotiation outbound lane failed: {error}"
                                ));
                                eprintln!(
                                    "PortMate: Telnet negotiation outbound lane failed: {error}"
                                );
                                break 'read_loop;
                            }
                        }
                    } else {
                        None
                    };
                    let (bytes, replies) = if let Some(negotiator) = telnet.as_mut() {
                        negotiator.filter(&buffer[..size])
                    } else {
                        (buffer[..size].to_vec(), Vec::new())
                    };
                    let has_protocol_bytes = !bytes.is_empty();
                    record_channel_bytes_with_accepted_side_effect_async(
                        &io,
                        &session_id,
                        Some(&runtime_id),
                        EventStream::Stdout,
                        ChannelByteViews {
                            raw_log: &buffer[..size],
                            terminal: &bytes,
                        },
                        decoder.feed(&bytes),
                        || {
                            if has_protocol_bytes {
                                let _ = tap.send(bytes.clone());
                            }
                        },
                    )
                    .await;
                    for reply in replies {
                        let write_result =
                            write_tcp_bytes(&writer, &reply, "Telnet 协商回复写入").await;
                        if let Err(error) = write_result {
                            let reason = format!("{label} {error}");
                            disconnect_reason = Some(reason.clone());
                            disconnect_reason_recorded = record_runtime_system_event(
                                &io,
                                &session_id,
                                &runtime_id,
                                format!("PortMate: {reason}"),
                                "Telnet negotiation failure event",
                            );
                            break 'read_loop;
                        }
                        record_outbound_control_event_for_runtime(
                            &io,
                            &session_id,
                            &runtime_id,
                            &reply,
                            "telnet-negotiation",
                            true,
                        );
                    }
                    if bytes.is_empty() {
                        continue;
                    }
                }
                Err(error) => {
                    let reason = format!("{label} read failed: {error}");
                    disconnect_reason = Some(reason.clone());
                    disconnect_reason_recorded = record_runtime_system_event(
                        &io,
                        &session_id,
                        &runtime_id,
                        format!("PortMate: {reason}"),
                        "TCP/Telnet read failure event",
                    );
                    break;
                }
            }
        }

        if let Some(negotiator) = telnet.as_mut() {
            let bytes = negotiator.finish();
            if !bytes.is_empty() {
                record_channel_bytes_with_accepted_side_effect_async(
                    &io,
                    &session_id,
                    Some(&runtime_id),
                    EventStream::Stdout,
                    ChannelByteViews {
                        raw_log: &[],
                        terminal: &bytes,
                    },
                    decoder.feed(&bytes),
                    || {
                        let _ = tap.send(bytes.clone());
                    },
                )
                .await;
            }
        }

        finish_channel_decoder_async(
            &io,
            &session_id,
            &runtime_id,
            EventStream::Stdout,
            &mut decoder,
        )
        .await;
        let disconnect_reason = portmate_core::normalize_session_disconnect_reason(
            &disconnect_reason.unwrap_or_else(|| format!("{label} socket closed")),
        )
        .unwrap_or_else(|| format!("{label} socket closed"));

        let transition =
            match with_current_session_runtime_store(&io, &session_id, &runtime_id, |store| {
                clear_active_command(&io, &session_id);
                let reconnect_profile = (!closed.load(Ordering::SeqCst))
                    .then(|| store.profile(&session_id).map(normalize_session_profile))
                    .flatten()
                    .filter(tcp_reconnect_enabled);
                if let Some(reconnect_profile) = reconnect_profile {
                    let reconnect_delay = tcp_reconnect_delay(&reconnect_profile);
                    let _ = store.set_runtime_status_with_reason(
                        &session_id,
                        SessionStatus::Reconnecting,
                        Some(disconnect_reason.clone()),
                    );
                    store.record_system_event(
                        &session_id,
                        format!(
                            "PortMate: {disconnect_reason}; reconnecting in {}ms",
                            reconnect_delay.as_millis()
                        ),
                    );
                    if let Err(error) = persist_applied_store(
                        store,
                        &io.store_path,
                        "TCP/Telnet reconnect transition",
                    ) {
                        eprintln!("PortMate: failed to persist {label} reconnect event: {error}");
                    }
                    TcpReaderTransition::Reconnect
                } else {
                    let _ = store.set_runtime_status_with_reason(
                        &session_id,
                        SessionStatus::Disconnected,
                        Some(disconnect_reason.clone()),
                    );
                    if !disconnect_reason_recorded {
                        store.record_system_event(
                            &session_id,
                            format!("PortMate: {disconnect_reason}"),
                        );
                    }
                    if let Err(error) = persist_applied_store(
                        store,
                        &io.store_path,
                        "TCP/Telnet disconnect transition",
                    ) {
                        eprintln!("PortMate: failed to persist {label} close event: {error}");
                    }
                    TcpReaderTransition::Disconnect
                }
            }) {
                Ok(Some(transition)) => transition,
                Ok(None) => return,
                Err(error) => {
                    eprintln!("PortMate: failed to commit {label} reader transition: {error}");
                    if let Ok(Some(runtime)) =
                        remove_runtime_if_owned(&io.runtimes.tcp, &session_id, |runtime| {
                            runtime.runtime_id == runtime_id
                        })
                    {
                        runtime.closed.store(true, Ordering::SeqCst);
                    }
                    return;
                }
            };

        match transition {
            TcpReaderTransition::Reconnect => {
                let still_current = io.runtimes.tcp.lock().ok().is_some_and(|connections| {
                    connections
                        .get(&session_id)
                        .is_some_and(|runtime| runtime.runtime_id == runtime_id)
                });
                if still_current {
                    tauri::async_runtime::spawn(reconnect_tcp_session(
                        state, session_id, runtime_id, closed,
                    ));
                }
            }
            TcpReaderTransition::Disconnect => {
                if let Ok(Some(runtime)) =
                    remove_runtime_if_owned(&io.runtimes.tcp, &session_id, |runtime| {
                        runtime.runtime_id == runtime_id
                    })
                {
                    runtime.closed.store(true, Ordering::SeqCst);
                }
            }
        }
    })
}
