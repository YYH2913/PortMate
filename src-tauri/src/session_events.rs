use super::transport_timing::STREAM_PERSIST_INTERVAL;
use super::*;

pub(super) fn finish_channel_decoder(
    io: &SessionIo,
    session_id: &str,
    runtime_id: &str,
    stream: EventStream,
    decoder: &mut StreamDecoder,
) {
    let text = decoder.finish();
    if !text.is_empty() {
        record_channel_bytes_with_accepted_side_effect(
            io,
            session_id,
            Some(runtime_id),
            stream,
            ChannelByteViews::same(&[]),
            text,
            || {},
        );
    }
}

pub(super) async fn finish_channel_decoder_async(
    io: &SessionIo,
    session_id: &str,
    runtime_id: &str,
    stream: EventStream,
    decoder: &mut StreamDecoder,
) {
    let text = decoder.finish();
    if !text.is_empty() {
        record_channel_bytes_with_accepted_side_effect_async(
            io,
            session_id,
            Some(runtime_id),
            stream,
            ChannelByteViews::same(&[]),
            text,
            || {},
        )
        .await;
    }
}

pub(super) fn append_logging_error(event: &mut SessionEvent, error: impl Into<String>) {
    let error = error.into();
    if error.is_empty() {
        return;
    }
    let current = event
        .annotations
        .entry("loggingError".to_string())
        .or_default();
    if !current.is_empty() {
        current.push_str("; ");
    }
    current.push_str(&error);
}

pub(super) fn append_logging_errors(event: &mut SessionEvent, errors: &[String]) {
    for error in errors {
        append_logging_error(event, error.clone());
    }
}

pub(super) fn sync_stored_event(store: &mut SessionStore, event: &SessionEvent) {
    // Logging metadata is normally attached to the event just appended. Search
    // from the recent end so each byte/echo does not walk the retained log.
    if let Some(stored) = store
        .events
        .iter_mut()
        .rev()
        .find(|stored| stored.id == event.id)
    {
        *stored = event.clone();
    }
}

/// Original wire bytes for raw audit logs and application bytes for the
/// terminal renderer. These views differ for negotiated transports such as Telnet.
pub(super) struct ChannelByteViews<'a> {
    pub(super) raw_log: &'a [u8],
    pub(super) terminal: &'a [u8],
}

impl<'a> ChannelByteViews<'a> {
    pub(super) fn same(bytes: &'a [u8]) -> Self {
        Self {
            raw_log: bytes,
            terminal: bytes,
        }
    }
}

pub(super) fn record_channel_bytes_with_accepted_side_effect(
    io: &SessionIo,
    session_id: &str,
    source_runtime_id: Option<&str>,
    stream: EventStream,
    bytes: ChannelByteViews<'_>,
    text: String,
    accepted_side_effect: impl FnOnce(),
) -> bool {
    #[cfg(test)]
    if io.synchronous_inbound_logs {
        let request = match prepare_inbound_log_request(
            io,
            session_id,
            source_runtime_id,
            stream,
            bytes,
            text,
            accepted_side_effect,
        ) {
            Ok(Some(request)) => request,
            Ok(None) => return false,
            Err(error) => {
                eprintln!(
                    "PortMate: runtime registry unavailable; dropping channel bytes for {session_id}: {error}"
                );
                return false;
            }
        };
        persist_inbound_log_request(request);
        return true;
    }

    let budget_units = match inbound_log_budget_units(bytes.raw_log.len(), text.len()) {
        Ok(units) => units,
        Err(error) => {
            eprintln!("PortMate: inbound event persistence unavailable for {session_id}: {error}");
            return false;
        }
    };
    let budget_permit = match reserve_inbound_log_budget_blocking(budget_units) {
        Ok(permit) => permit,
        Err(error) => {
            eprintln!("PortMate: inbound event persistence unavailable for {session_id}: {error}");
            return false;
        }
    };
    let mut request = match prepare_inbound_log_request(
        io,
        session_id,
        source_runtime_id,
        stream,
        bytes,
        text,
        accepted_side_effect,
    ) {
        Ok(Some(request)) => request,
        Ok(None) => return false,
        Err(error) => {
            eprintln!(
                "PortMate: runtime registry unavailable; dropping channel bytes for {session_id}: {error}"
            );
            return false;
        }
    };
    request._budget_permit = Some(budget_permit);
    if let Err(error) = enqueue_inbound_log_persistence_blocking(request) {
        eprintln!("PortMate: inbound event persistence unavailable for {session_id}: {error}");
    }
    true
}

pub(super) async fn record_channel_bytes_with_accepted_side_effect_async(
    io: &SessionIo,
    session_id: &str,
    source_runtime_id: Option<&str>,
    stream: EventStream,
    bytes: ChannelByteViews<'_>,
    text: String,
    accepted_side_effect: impl FnOnce(),
) -> bool {
    #[cfg(test)]
    if io.synchronous_inbound_logs {
        let request = match prepare_inbound_log_request(
            io,
            session_id,
            source_runtime_id,
            stream,
            bytes,
            text,
            accepted_side_effect,
        ) {
            Ok(Some(request)) => request,
            Ok(None) => return false,
            Err(error) => {
                eprintln!(
                    "PortMate: runtime registry unavailable; dropping channel bytes for {session_id}: {error}"
                );
                return false;
            }
        };
        persist_inbound_log_request(request);
        return true;
    }

    let budget_units = match inbound_log_budget_units(bytes.raw_log.len(), text.len()) {
        Ok(units) => units,
        Err(error) => {
            eprintln!("PortMate: inbound event persistence unavailable for {session_id}: {error}");
            return false;
        }
    };
    let budget_permit = match reserve_inbound_log_budget_async(budget_units).await {
        Ok(permit) => permit,
        Err(error) => {
            eprintln!("PortMate: inbound event persistence unavailable for {session_id}: {error}");
            return false;
        }
    };
    let mut request = match prepare_inbound_log_request(
        io,
        session_id,
        source_runtime_id,
        stream,
        bytes,
        text,
        accepted_side_effect,
    ) {
        Ok(Some(request)) => request,
        Ok(None) => return false,
        Err(error) => {
            eprintln!(
                "PortMate: runtime registry unavailable; dropping channel bytes for {session_id}: {error}"
            );
            return false;
        }
    };
    request._budget_permit = Some(budget_permit);
    if let Err(error) = enqueue_inbound_log_persistence_async(request).await {
        eprintln!("PortMate: inbound event persistence unavailable for {session_id}: {error}");
    }
    true
}

fn prepare_inbound_log_request(
    io: &SessionIo,
    session_id: &str,
    source_runtime_id: Option<&str>,
    stream: EventStream,
    bytes: ChannelByteViews<'_>,
    text: String,
    accepted_side_effect: impl FnOnce(),
) -> Result<Option<InboundLogPersistenceRequest>, String> {
    let ChannelByteViews { raw_log, terminal } = bytes;
    let Some(source_runtime_id) = source_runtime_id else {
        accepted_side_effect();
        return Ok(Some(prepare_accepted_channel_bytes(
            io, session_id, None, stream, raw_log, terminal, text,
        )));
    };
    with_current_session_runtime_generation(&io.runtimes, session_id, source_runtime_id, || {
        accepted_side_effect();
        prepare_accepted_channel_bytes(
            io,
            session_id,
            Some(source_runtime_id),
            stream,
            raw_log,
            terminal,
            text,
        )
    })
}

fn prepare_accepted_channel_bytes(
    io: &SessionIo,
    session_id: &str,
    source_runtime_id: Option<&str>,
    stream: EventStream,
    raw_log_bytes: &[u8],
    terminal_bytes: &[u8],
    text: String,
) -> InboundLogPersistenceRequest {
    let event = if text.is_empty() {
        // Binary/control-only traffic still gets a raw log entry. Publish the
        // same canonical live packet as text output so mixed binary/text
        // chunks share one ordered frontend channel.
        let event = SessionEvent {
            id: Uuid::new_v4().to_string(),
            session_id: session_id.to_string(),
            pane_id: format!("{session_id}:main"),
            ts: Utc::now(),
            direction: EventDirection::Inbound,
            stream,
            bytes_ref: None,
            text: None,
            annotations: BTreeMap::from([("binaryOnly".to_string(), "true".to_string())]),
        };
        publish_terminal_live_event(io.app_handle.as_ref(), &event, terminal_bytes);
        None
    } else {
        let annotations = active_command_id(io, session_id)
            .map(|command_id| BTreeMap::from([("commandId".to_string(), command_id)]))
            .unwrap_or_default();
        let event = SessionEvent {
            id: Uuid::new_v4().to_string(),
            session_id: session_id.to_string(),
            pane_id: format!("{session_id}:main"),
            ts: Utc::now(),
            direction: EventDirection::Inbound,
            stream,
            bytes_ref: None,
            text: Some(text),
            annotations,
        };
        publish_terminal_live_event(io.app_handle.as_ref(), &event, terminal_bytes);
        Some(event)
    };
    InboundLogPersistenceRequest {
        io: io.clone(),
        session_id: session_id.to_string(),
        source_runtime_id: source_runtime_id.map(str::to_string),
        event,
        raw_bytes: raw_log_bytes.to_vec(),
        _budget_permit: None,
    }
}

pub(super) fn with_current_session_runtime_generation<T>(
    runtimes: &RuntimeRegistry,
    session_id: &str,
    runtime_id: &str,
    operation: impl FnOnce() -> T,
) -> Result<Option<T>, String> {
    let mut operation = Some(operation);
    let ssh = runtimes.ssh.lock().map_err(|error| error.to_string())?;
    if ssh
        .get(session_id)
        .is_some_and(|runtime| runtime.runtime_id == runtime_id)
    {
        return Ok(operation.take().map(|operation| operation()));
    }
    drop(ssh);

    let shell = runtimes.shell.lock().map_err(|error| error.to_string())?;
    if shell
        .get(session_id)
        .is_some_and(|runtime| runtime.runtime_id == runtime_id)
    {
        return Ok(operation.take().map(|operation| operation()));
    }
    drop(shell);

    let tcp = runtimes.tcp.lock().map_err(|error| error.to_string())?;
    if tcp
        .get(session_id)
        .is_some_and(|runtime| runtime.runtime_id == runtime_id)
    {
        return Ok(operation.take().map(|operation| operation()));
    }
    drop(tcp);

    let serial = runtimes.serial.lock().map_err(|error| error.to_string())?;
    if serial
        .get(session_id)
        .is_some_and(|runtime| runtime.runtime_id == runtime_id)
    {
        return Ok(operation.take().map(|operation| operation()));
    }
    Ok(None)
}

pub(super) fn with_current_session_runtime_store<T>(
    io: &SessionIo,
    session_id: &str,
    runtime_id: &str,
    operation: impl FnOnce(&mut SessionStore) -> T,
) -> Result<Option<T>, String> {
    match with_current_session_runtime_generation(&io.runtimes, session_id, runtime_id, || {
        let mut store = io.store.lock().map_err(|error| error.to_string())?;
        Ok(operation(&mut store))
    })? {
        Some(result) => result.map(Some),
        None => Ok(None),
    }
}

pub(super) fn record_runtime_system_event(
    io: &SessionIo,
    session_id: &str,
    runtime_id: &str,
    text: String,
    persistence_context: &str,
) -> bool {
    match with_current_session_runtime_generation(&io.runtimes, session_id, runtime_id, || match io
        .store
        .lock()
    {
        Ok(mut store) => {
            store.record_system_event(session_id, text);
            if let Err(error) = persist_applied_store(&store, &io.store_path, persistence_context) {
                eprintln!("PortMate: failed to persist {persistence_context}: {error}");
            }
            true
        }
        Err(_) => false,
    }) {
        Ok(Some(recorded)) => recorded,
        Ok(None) => false,
        Err(error) => {
            eprintln!(
                "PortMate: runtime registry unavailable; dropping system event for {session_id}: {error}"
            );
            false
        }
    }
}

pub(super) fn publish_system_event(
    store: &Weak<Mutex<SessionStore>>,
    store_path: &Path,
    app_handle: Option<&AppHandle>,
    mut event: SessionEvent,
    profile: Option<SessionProfile>,
) {
    if let Some(profile) = profile {
        append_event_text_and_jsonl_log_shards(store_path, &profile, &mut event);
    } else {
        let session_id = event.session_id.clone();
        append_logging_error(
            &mut event,
            format!("system event profile unavailable for session {session_id}"),
        );
    }

    if event.annotations.contains_key("loggingError") {
        if let Some(store) = store.upgrade() {
            if let Ok(mut store) = store.lock() {
                sync_stored_event(&mut store, &event);
                if let Err(error) =
                    persist_applied_store(&store, store_path, "system event logging state")
                {
                    append_logging_error(
                        &mut event,
                        format!("store save after system log failure failed: {error}"),
                    );
                    sync_stored_event(&mut store, &event);
                }
            }
        }
    }

    if let Some(app_handle) = app_handle {
        let _ = app_handle.emit("portmate-session-event", event);
    }
}

#[derive(Default)]
pub(super) struct PendingEventLogs {
    pub(super) profile: Option<SessionProfile>,
    pub(super) bytes_ref: Option<String>,
    pub(super) errors: Vec<String>,
}

const INBOUND_LOG_QUEUE_CAPACITY: usize = 1024;
const INBOUND_LOG_MAX_IN_FLIGHT_BYTES: usize = 64 * 1024 * 1024;
const INBOUND_LOG_BUDGET_UNIT_BYTES: usize = 1024;
const INBOUND_LOG_BUDGET_OVERHEAD_BYTES: usize = 512;
const INBOUND_LOG_QUEUE_IDLE_TIMEOUT: Duration = Duration::from_secs(30);
const INBOUND_LOG_BATCH_MAX_REQUESTS: usize = 64;
const INBOUND_LOG_BATCH_MAX_BYTES: usize = 256 * 1024;

struct InboundLogPersistenceRequest {
    io: SessionIo,
    session_id: String,
    source_runtime_id: Option<String>,
    event: Option<SessionEvent>,
    raw_bytes: Vec<u8>,
    _budget_permit: Option<tokio::sync::OwnedSemaphorePermit>,
}

struct InboundLogQueueState {
    finished: AtomicBool,
    pending_senders: AtomicUsize,
    changed: Condvar,
    lock: Mutex<()>,
}

impl InboundLogQueueState {
    fn new() -> Self {
        Self {
            finished: AtomicBool::new(false),
            pending_senders: AtomicUsize::new(0),
            changed: Condvar::new(),
            lock: Mutex::new(()),
        }
    }

    fn finish(&self) {
        let _guard = self
            .lock
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        self.finished.store(true, Ordering::SeqCst);
        self.changed.notify_all();
    }

    fn wait_finished(&self, deadline: Instant) -> bool {
        let mut guard = self
            .lock
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        while !self.finished.load(Ordering::SeqCst) {
            let remaining = deadline.saturating_duration_since(Instant::now());
            if remaining.is_zero() {
                return false;
            }
            let (next, result) = self
                .changed
                .wait_timeout(guard, remaining)
                .unwrap_or_else(std::sync::PoisonError::into_inner);
            guard = next;
            if result.timed_out() && !self.finished.load(Ordering::SeqCst) {
                return false;
            }
        }
        true
    }
}

#[derive(Clone)]
struct InboundLogQueue {
    sender: mpsc::Sender<InboundLogPersistenceRequest>,
    state: Arc<InboundLogQueueState>,
}

type InboundLogQueues = Mutex<HashMap<(PathBuf, String), InboundLogQueue>>;

static INBOUND_LOG_QUEUES: OnceLock<InboundLogQueues> = OnceLock::new();
type InboundLogDrains = Mutex<Vec<(PathBuf, Arc<InboundLogQueueState>)>>;
static INBOUND_LOG_DRAINS: OnceLock<InboundLogDrains> = OnceLock::new();
static INBOUND_LOG_ACCEPTING: AtomicBool = AtomicBool::new(true);

static INBOUND_LOG_BUDGET: OnceLock<Arc<tokio::sync::Semaphore>> = OnceLock::new();

struct InboundLogQueueAdmission {
    sender: mpsc::Sender<InboundLogPersistenceRequest>,
    state: Arc<InboundLogQueueState>,
}

impl Drop for InboundLogQueueAdmission {
    fn drop(&mut self) {
        self.state.pending_senders.fetch_sub(1, Ordering::SeqCst);
    }
}

fn inbound_log_budget() -> Arc<tokio::sync::Semaphore> {
    Arc::clone(INBOUND_LOG_BUDGET.get_or_init(|| {
        Arc::new(tokio::sync::Semaphore::new(
            INBOUND_LOG_MAX_IN_FLIGHT_BYTES / INBOUND_LOG_BUDGET_UNIT_BYTES,
        ))
    }))
}

fn inbound_log_budget_units(raw_bytes: usize, text_bytes: usize) -> Result<u32, String> {
    let retained_bytes = raw_bytes
        .saturating_add(text_bytes)
        .saturating_add(INBOUND_LOG_BUDGET_OVERHEAD_BYTES);
    let units = retained_bytes
        .saturating_sub(1)
        .checked_div(INBOUND_LOG_BUDGET_UNIT_BYTES)
        .unwrap_or(0)
        .saturating_add(1);
    let max_units = INBOUND_LOG_MAX_IN_FLIGHT_BYTES / INBOUND_LOG_BUDGET_UNIT_BYTES;
    if units > max_units {
        return Err(format!(
            "inbound event exceeds the {INBOUND_LOG_MAX_IN_FLIGHT_BYTES}-byte queue budget"
        ));
    }
    u32::try_from(units).map_err(|_| "inbound event queue budget overflow".to_string())
}

fn reserve_inbound_log_queue(
    io: &SessionIo,
    session_id: &str,
) -> Result<InboundLogQueueAdmission, String> {
    let key = (io.store_path.clone(), session_id.to_string());
    let mut queues = INBOUND_LOG_QUEUES
        .get_or_init(|| Mutex::new(HashMap::new()))
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    if !INBOUND_LOG_ACCEPTING.load(Ordering::SeqCst) {
        return Err("终端日志 worker 正在关闭".to_string());
    }
    let queue = if let Some(queue) = queues.get(&key) {
        queue.clone()
    } else {
        let (sender, receiver) =
            mpsc::channel::<InboundLogPersistenceRequest>(INBOUND_LOG_QUEUE_CAPACITY);
        let state = Arc::new(InboundLogQueueState::new());
        tauri::async_runtime::spawn(run_inbound_log_queue(
            receiver,
            Arc::clone(&state),
            Arc::downgrade(&io.store),
            io.store_path.clone(),
            key.clone(),
        ));
        let queue = InboundLogQueue { sender, state };
        queues.insert(key, queue.clone());
        queue
    };
    // Queue retirement and admission share this lock. Count a sender before
    // releasing it so an idle worker cannot retire while this sender waits for
    // bounded channel capacity outside the registry lock.
    queue.state.pending_senders.fetch_add(1, Ordering::SeqCst);
    Ok(InboundLogQueueAdmission {
        sender: queue.sender,
        state: queue.state,
    })
}

fn reserve_inbound_log_budget_blocking(
    units: u32,
) -> Result<tokio::sync::OwnedSemaphorePermit, String> {
    #[cfg(test)]
    {
        inbound_log_budget()
            .try_acquire_many_owned(units)
            .map_err(|_| "终端日志全局字节配额已满".to_string())
    }
    #[cfg(not(test))]
    {
        inbound_log_budget()
            .blocking_acquire_many_owned(units)
            .map_err(|_| "终端日志全局队列已关闭".to_string())
    }
}

async fn reserve_inbound_log_budget_async(
    units: u32,
) -> Result<tokio::sync::OwnedSemaphorePermit, String> {
    inbound_log_budget()
        .acquire_many_owned(units)
        .await
        .map_err(|_| "终端日志全局队列已关闭".to_string())
}

fn enqueue_inbound_log_persistence_blocking(
    request: InboundLogPersistenceRequest,
) -> Result<(), String> {
    if request._budget_permit.is_none() {
        return Err("终端日志请求缺少全局内存配额".to_string());
    }
    let admission = reserve_inbound_log_queue(&request.io, &request.session_id)?;
    #[cfg(test)]
    {
        admission
            .sender
            .try_send(request)
            .map_err(|error| match error {
                mpsc::error::TrySendError::Full(_) => "终端日志队列已满".to_string(),
                mpsc::error::TrySendError::Closed(_) => "终端日志 worker 已关闭".to_string(),
            })
    }
    #[cfg(not(test))]
    {
        admission
            .sender
            .blocking_send(request)
            .map_err(|_| "终端日志 worker 已关闭".to_string())
    }
}

async fn enqueue_inbound_log_persistence_async(
    request: InboundLogPersistenceRequest,
) -> Result<(), String> {
    if request._budget_permit.is_none() {
        return Err("终端日志请求缺少全局内存配额".to_string());
    }
    let admission = reserve_inbound_log_queue(&request.io, &request.session_id)?;
    admission
        .sender
        .send(request)
        .await
        .map_err(|_| "终端日志 worker 已关闭".to_string())
}

async fn run_inbound_log_queue(
    mut receiver: mpsc::Receiver<InboundLogPersistenceRequest>,
    state: Arc<InboundLogQueueState>,
    store: Weak<Mutex<SessionStore>>,
    path: PathBuf,
    key: (PathBuf, String),
) {
    let mut dirty = false;
    let mut last_persist = Instant::now();
    loop {
        let request = if dirty {
            match tokio::time::timeout(
                STREAM_PERSIST_INTERVAL.saturating_sub(last_persist.elapsed()),
                receiver.recv(),
            )
            .await
            {
                Ok(request) => request,
                Err(_) => {
                    dirty = !persist_inbound_log_checkpoint(&store, &path).await;
                    last_persist = Instant::now();
                    continue;
                }
            }
        } else {
            match tokio::time::timeout(INBOUND_LOG_QUEUE_IDLE_TIMEOUT, receiver.recv()).await {
                Ok(request) => request,
                Err(_) => {
                    // A sender is kept in the global registry while a session
                    // is active. Retire idle queues under that same lock so a
                    // concurrent enqueue either reaches this worker or creates
                    // a fresh one after it has been removed.
                    if retire_idle_inbound_log_queue(&key, &state, &receiver) {
                        break;
                    }
                    continue;
                }
            }
        };
        let Some(first) = request else { break };
        let mut batch_bytes = first.raw_bytes.len();
        let mut batch = vec![first];
        while batch.len() < INBOUND_LOG_BATCH_MAX_REQUESTS
            && batch_bytes < INBOUND_LOG_BATCH_MAX_BYTES
        {
            let Ok(next) = receiver.try_recv() else { break };
            batch_bytes = batch_bytes.saturating_add(next.raw_bytes.len());
            batch.push(next);
        }
        dirty |= batch.iter().any(|request| request.event.is_some());
        if tauri::async_runtime::spawn_blocking(move || {
            for request in batch {
                persist_inbound_log_request(request);
            }
        })
        .await
        .is_err()
        {
            eprintln!("PortMate: inbound log persistence worker failed");
        }
        // Checkpoint only after recording the batch. Readers keep publishing
        // live bytes while this worker waits for the Store or the disk.
        if dirty && last_persist.elapsed() >= STREAM_PERSIST_INTERVAL {
            dirty = !persist_inbound_log_checkpoint(&store, &path).await;
            last_persist = Instant::now();
        }
    }
    if dirty {
        persist_inbound_log_checkpoint(&store, &path).await;
    }
    state.finish();
}

fn retire_idle_inbound_log_queue(
    key: &(PathBuf, String),
    state: &Arc<InboundLogQueueState>,
    receiver: &mpsc::Receiver<InboundLogPersistenceRequest>,
) -> bool {
    let mut queues = INBOUND_LOG_QUEUES
        .get_or_init(|| Mutex::new(HashMap::new()))
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    let owns_registry_entry = queues
        .get(key)
        .is_some_and(|queue| Arc::ptr_eq(&queue.state, state));
    if owns_registry_entry {
        // Queue sends wait outside the registry lock. A reserved sender keeps
        // this worker alive until it either enqueues or is cancelled.
        if state.pending_senders.load(Ordering::SeqCst) > 0 || !receiver.is_empty() {
            return false;
        }
        queues.remove(key);
    }
    // A worker already detached by an update or replaced after a prior close
    // has no registry owner and can exit safely.
    true
}

async fn persist_inbound_log_checkpoint(store: &Weak<Mutex<SessionStore>>, path: &Path) -> bool {
    let Some(store) = store.upgrade() else {
        return true;
    };
    let path = path.to_path_buf();
    match tauri::async_runtime::spawn_blocking(move || persist_store_arc(&path, &store)).await {
        Ok(Ok(())) => true,
        Ok(Err(error)) => {
            eprintln!("PortMate: failed to persist runtime event stream: {error}");
            false
        }
        Err(error) => {
            eprintln!("PortMate: runtime checkpoint worker failed: {error}");
            false
        }
    }
}

pub(super) fn shutdown_inbound_log_queues(timeout: Duration) {
    let _ = finish_inbound_log_queues(None, timeout, true);
}

pub(super) fn flush_inbound_log_queues(store_path: &Path, timeout: Duration) -> Result<(), String> {
    finish_inbound_log_queues(Some(store_path), timeout, false)
}

fn finish_inbound_log_queues(
    store_path: Option<&Path>,
    timeout: Duration,
    stop_accepting: bool,
) -> Result<(), String> {
    let queues = INBOUND_LOG_QUEUES
        .get()
        .map(|queues| {
            let mut queues = queues
                .lock()
                .unwrap_or_else(std::sync::PoisonError::into_inner);
            if stop_accepting {
                INBOUND_LOG_ACCEPTING.store(false, Ordering::SeqCst);
            }
            queues
                .extract_if(|(path, _), _| store_path.is_none_or(|expected| path == expected))
                .collect::<HashMap<_, _>>()
        })
        .unwrap_or_else(|| {
            if stop_accepting {
                INBOUND_LOG_ACCEPTING.store(false, Ordering::SeqCst);
            }
            HashMap::new()
        });
    let deadline = Instant::now() + timeout;
    let mut completions = queues
        .into_iter()
        .map(|((path, _), queue)| {
            drop(queue.sender);
            (path, queue.state)
        })
        .collect::<Vec<_>>();
    let drains = INBOUND_LOG_DRAINS.get_or_init(|| Mutex::new(Vec::new()));
    completions.extend(
        drains
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .extract_if(.., |(path, _)| {
                store_path.is_none_or(|expected| path == expected)
            }),
    );
    let mut pending = Vec::new();
    for (path, completion) in completions {
        if !completion.wait_finished(deadline) {
            eprintln!("PortMate: inbound log queue did not flush before shutdown");
            pending.push((path, completion));
        }
    }
    if pending.is_empty() {
        return Ok(());
    }
    drains
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
        .extend(pending);
    Err("Inbound logs are still flushing; retry the update after disk activity completes".into())
}

fn persist_inbound_log_request(request: InboundLogPersistenceRequest) {
    let InboundLogPersistenceRequest {
        io,
        session_id,
        source_runtime_id,
        mut event,
        raw_bytes,
        _budget_permit,
    } = request;
    let mut event_recorded = false;
    if let Some(prepared_event) = event.as_ref().cloned() {
        if let Ok(mut store) = io.store.lock() {
            match store.record_prepared_event(prepared_event) {
                Ok(recorded) => {
                    event = Some(recorded);
                    event_recorded = true;
                }
                Err(error) => {
                    eprintln!(
                        "PortMate: live output continued but event recording failed for \
                         {session_id}: {error}"
                    );
                }
            }
        } else {
            eprintln!(
                "PortMate: session store lock poisoned; live output continued but persistence \
                 degraded for {session_id} until the app restarts"
            );
        }
    }
    if let Some(live_event) = event.as_ref() {
        if let Some(app_handle) = &io.app_handle {
            let _ = app_handle.emit("portmate-session-event", live_event.clone());
        }
    }
    let PendingEventLogs {
        profile,
        bytes_ref,
        errors,
    } = begin_event_log_shards(&io, &session_id, &raw_bytes);
    let Some(mut event) = event.take() else {
        return;
    };
    let previous_bytes_ref = event.bytes_ref.clone();
    let previous_annotations = event.annotations.clone();
    event.bytes_ref = bytes_ref;
    append_logging_errors(&mut event, &errors);
    if let Some(profile) = profile {
        append_event_text_and_jsonl_log_shards(&io.store_path, &profile, &mut event);
    }
    let trigger_text = event.text.clone().unwrap_or_default();
    if event.bytes_ref != previous_bytes_ref || event.annotations != previous_annotations {
        if event_recorded {
            if let Ok(mut store) = io.store.lock() {
                sync_stored_event(&mut store, &event);
            }
        };
        if let Some(app_handle) = &io.app_handle {
            let _ = app_handle.emit("portmate-session-event-updated", event.clone());
        }
    }

    let trigger_dispatch = if event_recorded {
        if let Ok(mut store) = io.store.lock() {
            let (trigger_dispatch, trigger_changed_store) =
                apply_trigger_actions_locked(&mut store, &session_id, &trigger_text);
            if trigger_changed_store {
                if let Err(error) =
                    persist_applied_store(&store, &io.store_path, "trigger action state")
                {
                    eprintln!("PortMate: failed to persist trigger actions: {error}");
                }
            }
            trigger_dispatch
        } else {
            eprintln!(
                "PortMate: session store lock poisoned; dropping trigger actions for {session_id}"
            );
            TriggerDispatch::default()
        }
    } else {
        TriggerDispatch::default()
    };
    if let Some(app_handle) = &io.app_handle {
        for effect in trigger_dispatch.effects {
            let _ = app_handle.emit("portmate-trigger-effect", effect);
        }
    }
    spawn_trigger_commands(
        io.clone(),
        session_id.clone(),
        source_runtime_id.clone(),
        trigger_dispatch.local_commands,
    );
    if let Some(source_runtime_id) = source_runtime_id {
        spawn_trigger_send_text_batch(
            io,
            session_id,
            source_runtime_id,
            trigger_dispatch.send_texts,
        );
    }
}

pub(super) fn begin_event_log_shards(
    io: &SessionIo,
    session_id: &str,
    raw_bytes: &[u8],
) -> PendingEventLogs {
    let profile = match logging_profile(io, session_id) {
        Ok(profile) => profile,
        Err(error) => {
            return PendingEventLogs {
                errors: vec![error],
                ..PendingEventLogs::default()
            };
        }
    };
    if !profile.logging.enabled {
        return PendingEventLogs {
            profile: Some(profile),
            ..PendingEventLogs::default()
        };
    }

    let mut result = PendingEventLogs::default();
    if profile.logging.raw && !raw_bytes.is_empty() {
        match append_log_bytes(&io.store_path, &profile, "raw", raw_bytes) {
            Ok(reference) => result.bytes_ref = Some(reference),
            Err(error) => {
                let error = format!("raw shard append failed: {error}");
                eprintln!("PortMate: {error}");
                result.errors.push(error);
            }
        }
    }
    result.profile = Some(profile);
    result
}

pub(super) fn text_log_field(value: &str) -> String {
    let mut escaped = String::with_capacity(value.len());
    for character in value.chars() {
        match character {
            '\\' => escaped.push_str("\\\\"),
            ']' => escaped.push_str("\\]"),
            character if character.is_control() => escaped.extend(character.escape_default()),
            character => escaped.push(character),
        }
    }
    escaped
}

pub(super) fn format_text_log_event(event: &SessionEvent, text: &str) -> String {
    if text.is_empty() {
        return String::new();
    }
    let direction = match event.direction {
        EventDirection::Inbound => "inbound",
        EventDirection::Outbound => "outbound",
        EventDirection::System => "system",
    };
    let stream = match event.stream {
        EventStream::Stdout => "stdout",
        EventStream::Stderr => "stderr",
        EventStream::Control => "control",
        EventStream::Audit => "audit",
    };
    let command_id = event
        .annotations
        .get("commandId")
        .map(String::as_str)
        .unwrap_or("-");
    let prefix = format!(
        "[{}] [{direction}/{stream}] [session={}] [pane={}] [command={}] ",
        event
            .ts
            .to_rfc3339_opts(chrono::SecondsFormat::Micros, true),
        text_log_field(&event.session_id),
        text_log_field(&event.pane_id),
        text_log_field(command_id),
    );
    let mut rendered = String::with_capacity(text.len().saturating_add(prefix.len()));
    for line in text.split_inclusive('\n') {
        rendered.push_str(&prefix);
        rendered.push_str(line);
        if !line.ends_with('\n') {
            rendered.push('\n');
        }
    }
    rendered
}

pub(super) fn serialize_jsonl_log_event(event: &SessionEvent) -> Result<Vec<u8>, String> {
    let mut serialized = serde_json::to_value(event)
        .map_err(|error| format!("JSONL serialization failed: {error}"))?;
    let fields = serialized
        .as_object_mut()
        .ok_or_else(|| "JSONL serialization did not produce an event object".to_string())?;
    fields.insert(
        "ts".to_string(),
        serde_json::Value::String(
            event
                .ts
                .to_rfc3339_opts(chrono::SecondsFormat::Micros, true),
        ),
    );
    let mut line = serde_json::to_vec(&serialized)
        .map_err(|error| format!("JSONL serialization failed: {error}"))?;
    line.push(b'\n');
    Ok(line)
}

fn append_text_log_shard_for_profile(
    store_path: &Path,
    profile: &SessionProfile,
    event: &SessionEvent,
) -> Result<(), String> {
    if !profile.logging.enabled || !profile.logging.text {
        return Ok(());
    }
    let Some(text) = event.text.as_deref() else {
        return Ok(());
    };
    if text.is_empty() {
        return Ok(());
    }
    let text = if profile.logging.redact_secrets {
        redact_secrets(text)
    } else {
        text.to_string()
    };
    let rendered = format_text_log_event(event, &text);
    append_log_bytes(store_path, profile, "txt", rendered.as_bytes())
        .map(|_| ())
        .map_err(|error| {
            let error = format!("text shard append failed: {error}");
            eprintln!("PortMate: {error}");
            error
        })
}

fn append_jsonl_log_shard_for_profile(
    store_path: &Path,
    profile: &SessionProfile,
    event: &SessionEvent,
) -> Result<(), String> {
    if !profile.logging.enabled || !profile.logging.jsonl {
        return Ok(());
    }
    let mut event = event.clone();
    if profile.logging.redact_secrets {
        event.text = event.text.map(|text| redact_secrets(&text));
    }
    let line = serialize_jsonl_log_event(&event)?;
    append_log_bytes(store_path, profile, "jsonl", &line)
        .map(|_| ())
        .map_err(|error| {
            let error = format!("JSONL shard append failed: {error}");
            eprintln!("PortMate: {error}");
            error
        })
}

pub(super) fn append_event_text_and_jsonl_log_shards(
    store_path: &Path,
    profile: &SessionProfile,
    event: &mut SessionEvent,
) -> bool {
    let mut failed = false;
    if let Err(error) = append_text_log_shard_for_profile(store_path, profile, event) {
        append_logging_error(event, error);
        failed = true;
    }
    if let Err(error) = append_jsonl_log_shard_for_profile(store_path, profile, event) {
        append_logging_error(event, error);
        failed = true;
    }
    failed
}

fn logging_profile(io: &SessionIo, session_id: &str) -> Result<SessionProfile, String> {
    io.store
        .lock()
        .map_err(|error| format!("session store lock poisoned while resolving logging: {error}"))?
        .profile(session_id)
        .ok_or_else(|| format!("unknown session while resolving logging: {session_id}"))
}

#[cfg(test)]
include!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../test/rust/portmate/support/session_events.rs"
));

#[cfg(test)]
#[path = "../../test/rust/portmate/unit/update_log_flush.rs"]
mod update_log_flush_tests;
