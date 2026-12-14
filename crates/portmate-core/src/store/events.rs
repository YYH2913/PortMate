use super::SessionStore;
use crate::models::{AuditRecord, EventDirection, EventStream, SessionEvent, SessionProfile};
use crate::redaction::redact_secrets;
use chrono::Utc;
use std::collections::BTreeMap;
use std::sync::mpsc::SyncSender;
use uuid::Uuid;

pub(super) const MAX_EVENTS_PER_SESSION: usize = 5000;
pub(super) const EVENT_TRIM_BATCH: usize = 512;
const MAX_EVENTS_TOTAL: usize = 50_000;
const EVENT_TOTAL_TRIM_BATCH: usize = 1_000;
const MAX_EVENT_MEMORY_BYTES: usize = 64 * 1024 * 1024;
const EVENT_MEMORY_TRIM_BATCH_BYTES: usize = 4 * 1024 * 1024;

impl SessionStore {
    pub fn set_system_event_notifier(&mut self, sender: SyncSender<()>) -> Result<(), String> {
        self.system_event_sink.set_notifier(sender)
    }

    pub fn clear_system_event_notifier(&mut self) {
        self.system_event_sink.clear_notifier();
    }

    pub fn drain_system_event_outbox(&mut self) -> Vec<(SessionEvent, Option<SessionProfile>)> {
        self.system_event_sink.drain()
    }

    pub fn discard_system_events_for_session(&mut self, session_id: &str) {
        self.system_event_sink.discard_session(session_id);
    }

    pub fn discard_queued_system_event(&mut self, event_id: &str) {
        self.system_event_sink.discard_event(event_id);
    }

    pub fn record_system_event(&mut self, session_id: &str, text: impl Into<String>) {
        let _ = self.record_system_event_tracked(session_id, text);
    }

    pub fn record_system_event_tracked(
        &mut self,
        session_id: &str,
        text: impl Into<String>,
    ) -> Option<String> {
        self.push_system_event(session_id, text.into())
    }

    pub fn record_stream_event(
        &mut self,
        session_id: &str,
        direction: EventDirection,
        stream: EventStream,
        text: impl Into<String>,
    ) -> Result<SessionEvent, String> {
        self.record_stream_event_with_bytes_ref(session_id, direction, stream, text, None)
    }

    pub fn record_stream_event_with_bytes_ref(
        &mut self,
        session_id: &str,
        direction: EventDirection,
        stream: EventStream,
        text: impl Into<String>,
        bytes_ref: Option<String>,
    ) -> Result<SessionEvent, String> {
        self.record_event(
            session_id,
            direction,
            stream,
            Some(text.into()),
            bytes_ref,
            BTreeMap::new(),
        )
    }

    pub fn record_event(
        &mut self,
        session_id: &str,
        direction: EventDirection,
        stream: EventStream,
        text: Option<String>,
        bytes_ref: Option<String>,
        annotations: BTreeMap<String, String>,
    ) -> Result<SessionEvent, String> {
        let now = Utc::now();
        self.record_prepared_event(SessionEvent {
            id: Uuid::new_v4().to_string(),
            session_id: session_id.to_string(),
            pane_id: format!("{session_id}:main"),
            ts: now,
            direction,
            stream,
            bytes_ref,
            text,
            annotations,
        })
    }

    /// Commits an event whose identity was allocated before acquiring the
    /// Store lock, allowing live transport bytes to be published immediately.
    pub fn record_prepared_event(&mut self, event: SessionEvent) -> Result<SessionEvent, String> {
        let session_id = event.session_id.clone();
        if !self.profiles.iter().any(|profile| profile.id == session_id) {
            return Err(format!("unknown session: {session_id}"));
        }
        if event.id.is_empty()
            || event.id.len() > 128
            || event.id.chars().any(char::is_control)
            || event.pane_id != format!("{session_id}:main")
        {
            return Err("invalid prepared session event identity".to_string());
        }
        if let Some(runtime) = self
            .runtimes
            .iter_mut()
            .find(|runtime| runtime.session_id == session_id)
        {
            runtime.last_activity = runtime.last_activity.max(event.ts);
        }
        if event.direction == EventDirection::Inbound
            && matches!(event.stream, EventStream::Stdout | EventStream::Stderr)
        {
            if let Some(text) = &event.text {
                self.process_terminal_output(&session_id, text, event.ts);
            }
        }
        self.insert_event_by_timestamp(event.clone());
        self.trim_events_if_needed(&session_id);
        Ok(event)
    }

    pub(super) fn push_system_event(&mut self, session_id: &str, text: String) -> Option<String> {
        let profile = self.profile(session_id)?;
        let mut event = SessionEvent {
            id: Uuid::new_v4().to_string(),
            session_id: session_id.to_string(),
            pane_id: format!("{session_id}:main"),
            ts: Utc::now(),
            direction: EventDirection::System,
            stream: EventStream::Control,
            bytes_ref: None,
            text: Some(text),
            annotations: BTreeMap::new(),
        };
        let event_id = event.id.clone();
        if let Err(error) = self.system_event_sink.enqueue(event.clone(), Some(profile)) {
            event.annotations.insert("loggingError".to_string(), error);
        }
        self.insert_event_by_timestamp(event);
        self.trim_events_if_needed(session_id);
        Some(event_id)
    }

    fn trim_events_if_needed(&mut self, session_id: &str) {
        // Callers always insert exactly one event for `session_id` before calling this.
        // A cold cache entry is seeded with a fresh scan (already reflecting that push);
        // a warm entry just needs +1 for the push that happened since the last check.
        let already_cached = self.event_counts.contains_key(session_id);
        let events = &self.events;
        let count_ref = self
            .event_counts
            .entry(session_id.to_string())
            .or_insert_with(|| {
                events
                    .iter()
                    .filter(|event| event.session_id == session_id)
                    .count()
            });
        if already_cached {
            *count_ref += 1;
        }
        let session_count = *count_ref;

        if session_count > MAX_EVENTS_PER_SESSION + EVENT_TRIM_BATCH {
            let mut to_drop = session_count - MAX_EVENTS_PER_SESSION;
            let mut dropped_bytes = 0_usize;
            self.events.retain(|event| {
                if to_drop > 0 && event.session_id == session_id {
                    to_drop -= 1;
                    dropped_bytes =
                        dropped_bytes.saturating_add(estimated_event_memory_bytes(event));
                    false
                } else {
                    true
                }
            });
            if let Some(bytes) = self.event_memory_bytes.as_mut() {
                *bytes = bytes.saturating_sub(dropped_bytes);
            }
            self.event_counts
                .insert(session_id.to_string(), MAX_EVENTS_PER_SESSION);
        }
        self.trim_global_event_history_if_needed();
    }

    fn insert_event_by_timestamp(&mut self, event: SessionEvent) {
        if self.event_memory_bytes.is_none() {
            self.rebuild_event_memory_accounting();
        }
        let event_bytes = estimated_event_memory_bytes(&event);
        let timestamp = event.ts;
        let index = self
            .events
            .partition_point(|recorded| recorded.ts <= timestamp);
        self.events.insert(index, event);
        if let Some(total) = self.event_memory_bytes.as_mut() {
            *total = total.saturating_add(event_bytes);
        }
    }

    pub(super) fn rebuild_event_memory_accounting(&mut self) {
        self.event_memory_bytes = Some(self.events.iter().fold(0_usize, |total, event| {
            total.saturating_add(estimated_event_memory_bytes(event))
        }));
    }

    pub(super) fn trim_global_event_history_if_needed(&mut self) {
        let Some(total_bytes) = self.event_memory_bytes else {
            return;
        };
        if self.events.len() <= MAX_EVENTS_TOTAL + EVENT_TOTAL_TRIM_BATCH
            && total_bytes <= MAX_EVENT_MEMORY_BYTES + EVENT_MEMORY_TRIM_BATCH_BYTES
        {
            return;
        }
        let target_events = MAX_EVENTS_TOTAL * 4 / 5;
        let target_bytes = MAX_EVENT_MEMORY_BYTES * 3 / 4;
        let mut retained_events = self.events.len();
        let mut retained_bytes = total_bytes;
        let mut remove_count = 0;
        for event in &self.events {
            if retained_events <= target_events && retained_bytes <= target_bytes {
                break;
            }
            retained_events = retained_events.saturating_sub(1);
            retained_bytes = retained_bytes.saturating_sub(estimated_event_memory_bytes(event));
            remove_count += 1;
        }
        if remove_count == 0 {
            return;
        }
        self.events.drain(..remove_count);
        self.event_memory_bytes = Some(retained_bytes);
        self.rebuild_event_counts();
    }

    pub(super) fn rebuild_event_counts(&mut self) {
        self.event_counts.clear();
        for event in &self.events {
            *self
                .event_counts
                .entry(event.session_id.clone())
                .or_default() += 1;
        }
    }

    pub fn screen(&self, session_id: &str) -> Option<String> {
        self.terminal_screen(session_id)
    }

    pub fn tail_log(&self, session_id: &str, limit: usize) -> Vec<SessionEvent> {
        let mut events = self
            .events
            .iter()
            .rev()
            .filter(|event| event.session_id == session_id)
            .take(limit)
            .cloned()
            .collect::<Vec<_>>();
        events.reverse();
        events
    }

    pub fn search_logs(
        &self,
        query: &str,
        session_id: Option<&str>,
        limit: usize,
    ) -> Vec<SessionEvent> {
        self.search_logs_matching_sessions(query, limit, |id| {
            session_id.is_none_or(|wanted| wanted == id)
        })
    }

    pub(crate) fn search_logs_matching_sessions(
        &self,
        query: &str,
        limit: usize,
        mut session_allowed: impl FnMut(&str) -> bool,
    ) -> Vec<SessionEvent> {
        let needle = query.to_lowercase();
        let mut events = self
            .events
            .iter()
            .rev()
            .filter(|event| session_allowed(&event.session_id))
            .filter(|event| {
                event
                    .text
                    .as_deref()
                    .unwrap_or_default()
                    .to_lowercase()
                    .contains(&needle)
            })
            .take(limit)
            .cloned()
            .collect::<Vec<_>>();
        events.reverse();
        events
    }

    pub fn send_text(
        &mut self,
        actor: &str,
        session_id: &str,
        text: &str,
    ) -> Result<SessionEvent, String> {
        self.send_text_with_bytes_ref(actor, session_id, text, None)
    }

    pub fn send_text_with_bytes_ref(
        &mut self,
        actor: &str,
        session_id: &str,
        text: &str,
        bytes_ref: Option<String>,
    ) -> Result<SessionEvent, String> {
        self.send_text_with_bytes_ref_and_audit_action(
            actor,
            session_id,
            text,
            bytes_ref,
            Some("send_text"),
            text.len(),
        )
    }

    pub fn send_text_with_bytes_ref_and_audit_action(
        &mut self,
        actor: &str,
        session_id: &str,
        text: &str,
        bytes_ref: Option<String>,
        audit_action: Option<&str>,
        audit_bytes: usize,
    ) -> Result<SessionEvent, String> {
        if !self.profiles.iter().any(|profile| profile.id == session_id) {
            return Err(format!("unknown session: {session_id}"));
        }
        let now = Utc::now();
        if let Some(runtime) = self
            .runtimes
            .iter_mut()
            .find(|runtime| runtime.session_id == session_id)
        {
            runtime.last_activity = now;
        }
        let redacted = redact_secrets(text);
        let event = SessionEvent {
            id: Uuid::new_v4().to_string(),
            session_id: session_id.to_string(),
            pane_id: format!("{session_id}:main"),
            ts: now,
            direction: EventDirection::Outbound,
            stream: EventStream::Stdout,
            bytes_ref,
            text: Some(redacted),
            annotations: BTreeMap::from([("actor".to_string(), actor.to_string())]),
        };
        self.insert_event_by_timestamp(event.clone());
        self.trim_events_if_needed(session_id);
        if let Some(action) = audit_action {
            self.record_audit(AuditRecord {
                id: Uuid::new_v4().to_string(),
                ts: now,
                actor: actor.to_string(),
                action: action.to_string(),
                session_id: Some(session_id.to_string()),
                decision: "recorded".to_string(),
                details: BTreeMap::from([("bytes".to_string(), audit_bytes.to_string())]),
            });
        }
        Ok(event)
    }
}

fn estimated_event_memory_bytes(event: &SessionEvent) -> usize {
    let mut string_bytes = event
        .id
        .len()
        .saturating_add(event.session_id.len())
        .saturating_add(event.pane_id.len())
        .saturating_add(32);
    string_bytes = string_bytes
        .saturating_add(event.text.as_ref().map_or(0, String::len))
        .saturating_add(event.bytes_ref.as_ref().map_or(0, String::len));
    for (key, value) in &event.annotations {
        string_bytes = string_bytes
            .saturating_add(key.len())
            .saturating_add(value.len());
    }
    // Double the UTF-8 payload estimate for String capacity and include the
    // SessionEvent, annotation map and vector-slot overhead.
    string_bytes.saturating_mul(2).saturating_add(256)
}
