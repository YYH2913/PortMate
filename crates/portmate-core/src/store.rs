use crate::host_keys::HostKeyStore;
use crate::models::*;
use crate::store_system_events::SystemEventSinkRuntime;

use serde::{Deserialize, Serialize};

use std::collections::HashMap;

mod events;
mod exports;
mod histories;
mod security;
mod sessions;
mod terminal;

pub use histories::{
    MAX_COMMAND_HISTORY_COMMAND_CHARACTERS, MAX_COMMAND_HISTORY_ENTRIES,
    MAX_COMMAND_HISTORY_RETENTION_DAYS, MAX_COMMAND_HISTORY_STORAGE_BYTES,
};
pub use sessions::{
    normalize_session_disconnect_reason, MAX_SESSION_DISCONNECT_REASON_CHARACTERS,
    MAX_SESSION_PROFILES,
};

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionStore {
    pub profiles: Vec<SessionProfile>,
    pub runtimes: Vec<SessionRuntime>,
    pub events: Vec<SessionEvent>,
    pub transfers: Vec<TransferTask>,
    #[serde(default)]
    pub command_history: Vec<CommandHistoryEntry>,
    #[serde(default)]
    pub command_history_migrated: bool,
    #[serde(default)]
    pub command_history_revision: u64,
    #[serde(default)]
    pub command_history_policy: CommandHistoryPolicy,
    #[serde(default)]
    pub one_keys: Vec<OneKeyCredential>,
    #[serde(default, rename = "hostScripts")]
    pub custom_scripts: Vec<CustomScript>,
    pub host_keys: HostKeyStore,
    pub grants: Vec<McpGrant>,
    #[serde(default)]
    pub mcp_http_settings: McpHttpSettings,
    pub audit: Vec<AuditRecord>,
    pub timeline: Vec<TimelineMark>,
    pub sysmon: Vec<SysmonSnapshot>,
    /// Perf cache for `trim_events_if_needed`, not semantic state: lazily seeded per
    /// session (one full scan of `events`) and kept in sync incrementally afterward,
    /// so bounding a chatty session's log no longer rescans every session's events.
    #[serde(skip)]
    event_counts: HashMap<String, usize>,
    /// Approximate in-memory size of event history; lazily rebuilt after load.
    #[serde(skip)]
    event_memory_bytes: Option<usize>,
    #[serde(skip)]
    audit_scope_counts: HashMap<Option<String>, usize>,
    #[serde(skip)]
    audit_counted_records: usize,
    #[serde(skip)]
    terminal_screens: HashMap<String, terminal::TerminalScreen>,
    #[serde(default)]
    terminal_screen_reset_at: HashMap<String, chrono::DateTime<chrono::Utc>>,
    /// Runtime-only bounded outbox for the desktop system-event sink. Cloned
    /// stores share it because several Tauri mutations use a
    /// clone-then-persist-then-swap transaction pattern.
    #[serde(skip)]
    system_event_sink: SystemEventSinkRuntime,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CommandHistoryPolicy {
    pub enabled: bool,
    pub limit: usize,
    pub retention_days: u32,
}

impl Default for CommandHistoryPolicy {
    fn default() -> Self {
        // Until the desktop synchronizes its preferences, do not collect MCP input.
        Self {
            enabled: false,
            limit: 10_000,
            retention_days: 30,
        }
    }
}

#[cfg(test)]
#[path = "../../../test/rust/portmate-core/suite/store/mod.rs"]
mod tests;

#[cfg(test)]
include!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../test/rust/portmate-core/support/store.rs"
));
