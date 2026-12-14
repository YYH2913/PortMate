use super::events::MAX_EVENTS_PER_SESSION;
use super::SessionStore;
use crate::models::{
    AuditRecord, CommandHistoryEntry, SysmonSnapshot, TimelineMark, TransferStatus, TransferTask,
};
use std::cmp::Reverse;
use std::collections::{HashMap, HashSet};

pub(super) const MAX_AUDIT_RECORDS_PER_SCOPE: usize = 5000;
const MAX_AUDIT_RECORDS_TOTAL: usize = 50_000;
const AUDIT_HISTORY_TRIM_TARGET: usize = MAX_AUDIT_RECORDS_TOTAL * 4 / 5;
pub(super) const MAX_TIMELINE_MARKS_PER_SESSION: usize = 2000;
pub(super) const MAX_SYSMON_SNAPSHOTS_PER_SESSION: usize = 1024;
const MAX_SYSMON_SNAPSHOTS_TOTAL: usize = 20_000;
const SYSMON_SNAPSHOTS_TRIM_TARGET: usize = 15_000;
const MAX_TIMELINE_MARKS_TOTAL: usize = 100_000;
const TIMELINE_MARKS_TRIM_TARGET: usize = 75_000;
pub(super) const MAX_TERMINAL_TRANSFERS_PER_SESSION: usize = 1000;
const MAX_TERMINAL_TRANSFERS_TOTAL: usize = 20_000;
const TRANSFER_HISTORY_TRIM_TARGET: usize = MAX_TERMINAL_TRANSFERS_TOTAL * 3 / 4;
pub(super) const AUX_HISTORY_TRIM_BATCH: usize = 128;
pub const MAX_COMMAND_HISTORY_ENTRIES: usize = 10_000;
pub const MAX_COMMAND_HISTORY_RETENTION_DAYS: u32 = 3_650;
pub const MAX_COMMAND_HISTORY_COMMAND_CHARACTERS: usize = 8_192;
pub const MAX_COMMAND_HISTORY_STORAGE_BYTES: usize = 2 * 1024 * 1024;
pub const MAX_COMMAND_HISTORY_SESSION_ID_CHARACTERS: usize = 256;
const MAX_COMMAND_HISTORY_INPUT_ENTRIES: usize = MAX_COMMAND_HISTORY_ENTRIES * 2;
const COMMAND_HISTORY_EMPTY_SNAPSHOT_BYTES: usize = b"{\"version\":3,\"entries\":[]}".len();
const MAX_JAVASCRIPT_SAFE_INTEGER: u64 = 9_007_199_254_740_991;

impl SessionStore {
    pub fn normalized_command_history(
        entries: &[CommandHistoryEntry],
        limit: usize,
        retention_days: u32,
        now_ms: i64,
    ) -> Result<Vec<CommandHistoryEntry>, String> {
        if !(1..=MAX_COMMAND_HISTORY_ENTRIES).contains(&limit) {
            return Err(format!(
                "command history limit must be between 1 and {MAX_COMMAND_HISTORY_ENTRIES}"
            ));
        }
        if retention_days > MAX_COMMAND_HISTORY_RETENTION_DAYS {
            return Err(format!(
                "command history retention must be between 0 and {MAX_COMMAND_HISTORY_RETENTION_DAYS} days"
            ));
        }
        let retention_ms = i64::from(retention_days).saturating_mul(24 * 60 * 60 * 1_000);
        let cutoff = if retention_days == 0 {
            i64::MIN
        } else {
            now_ms.saturating_sub(retention_ms)
        };
        let mut seen = HashSet::new();
        let mut normalized = Vec::new();
        let mut bytes = COMMAND_HISTORY_EMPTY_SNAPSHOT_BYTES;
        for entry in entries.iter().take(MAX_COMMAND_HISTORY_INPUT_ENTRIES) {
            let session_id = entry
                .session_id
                .as_deref()
                .and_then(normalize_history_session_id);
            let identity = (entry.command.clone(), session_id.clone());
            if entry.command.trim().is_empty()
                || entry.command.contains('\0')
                || entry.command.chars().count() > MAX_COMMAND_HISTORY_COMMAND_CHARACTERS
                || seen.contains(&identity)
            {
                continue;
            }
            let recorded_at = entry.recorded_at.clamp(0, now_ms.max(0));
            if recorded_at < cutoff {
                continue;
            }
            let candidate = CommandHistoryEntry {
                command: entry.command.clone(),
                recorded_at,
                session_id,
            };
            let entry_bytes = serde_json::to_vec(&candidate)
                .map_err(|error| format!("failed to size command history entry: {error}"))?
                .len()
                .saturating_add(usize::from(!normalized.is_empty()));
            if bytes.saturating_add(entry_bytes) > MAX_COMMAND_HISTORY_STORAGE_BYTES {
                continue;
            }
            bytes += entry_bytes;
            seen.insert(identity);
            normalized.push(candidate);
            if normalized.len() >= limit {
                break;
            }
        }
        Ok(normalized)
    }

    pub fn replace_command_history(
        &mut self,
        entries: &[CommandHistoryEntry],
        limit: usize,
        retention_days: u32,
        now_ms: i64,
    ) -> Result<Vec<CommandHistoryEntry>, String> {
        let normalized = Self::normalized_command_history(entries, limit, retention_days, now_ms)?;
        let changed = self.command_history != normalized || !self.command_history_migrated;
        if changed && self.command_history_revision >= MAX_JAVASCRIPT_SAFE_INTEGER {
            return Err(
                "command history revision is exhausted; restart with a repaired Store".to_string(),
            );
        }
        self.command_history.clone_from(&normalized);
        self.command_history_migrated = true;
        if changed {
            self.command_history_revision += 1;
        }
        Ok(normalized)
    }

    pub fn merge_command_history(
        &mut self,
        entries: &[CommandHistoryEntry],
        limit: usize,
        retention_days: u32,
        now_ms: i64,
    ) -> Result<Vec<CommandHistoryEntry>, String> {
        let mut merged =
            Vec::with_capacity(entries.len().saturating_add(self.command_history.len()));
        merged.extend_from_slice(entries);
        merged.extend(self.command_history.iter().cloned());
        merged.sort_by_key(|entry| Reverse(entry.recorded_at));
        self.replace_command_history(&merged, limit, retention_days, now_ms)
    }

    pub fn record_command_history(
        &mut self,
        command: String,
        session_id: Option<String>,
        limit: usize,
        retention_days: u32,
        now_ms: i64,
    ) -> Result<Vec<CommandHistoryEntry>, String> {
        let candidate = Self::normalized_command_history(
            &[CommandHistoryEntry {
                command: command.clone(),
                recorded_at: now_ms,
                session_id: session_id.clone(),
            }],
            1,
            0,
            now_ms,
        )?;
        if candidate.is_empty() {
            return Err(
                "command history entry is empty, invalid, or exceeds its character limit"
                    .to_string(),
            );
        }
        let recorded_command = command.clone();
        let recorded_session_id = candidate[0].session_id.clone();
        let mut entries = Vec::with_capacity(self.command_history.len().saturating_add(1));
        entries.push(CommandHistoryEntry {
            command,
            recorded_at: now_ms,
            session_id: recorded_session_id.clone(),
        });
        entries.extend(
            self.command_history
                .iter()
                .filter(|entry| {
                    entry.command != recorded_command || entry.session_id != recorded_session_id
                })
                .cloned(),
        );
        self.replace_command_history(&entries, limit, retention_days, now_ms)
    }

    pub fn transfer_by_id(&self, id: &str) -> Option<TransferTask> {
        self.transfers
            .iter()
            .find(|transfer| transfer.id == id)
            .cloned()
    }

    pub fn record_transfer(&mut self, transfer: TransferTask) {
        let session_id = transfer.session_id.clone();
        self.transfers.push(transfer);
        self.trim_transfer_history(&session_id);
    }

    pub fn record_transfer_batch(&mut self, transfers: Vec<TransferTask>) {
        if transfers.is_empty() {
            return;
        }
        self.transfers.extend(transfers);
        self.trim_all_transfer_history();
    }

    pub fn trim_transfer_history(&mut self, session_id: &str) {
        let mut terminal = self
            .transfers
            .iter()
            .enumerate()
            .filter(|(_, transfer)| {
                transfer.session_id == session_id && is_terminal_transfer(transfer)
            })
            .map(|(index, transfer)| (index, transfer.finished_at))
            .collect::<Vec<_>>();
        if terminal.len() > MAX_TERMINAL_TRANSFERS_PER_SESSION {
            let to_drop = terminal.len() - MAX_TERMINAL_TRANSFERS_PER_SESSION;
            terminal.sort_by(|left, right| left.1.cmp(&right.1).then_with(|| left.0.cmp(&right.0)));
            let remove = terminal
                .into_iter()
                .take(to_drop)
                .map(|(index, _)| index)
                .collect::<HashSet<_>>();
            self.retain_transfers_except(&remove);
        }
        self.trim_global_transfer_history();
    }

    fn trim_all_transfer_history(&mut self) {
        // Startup normalization used to call trim_transfer_history once for
        // every session. Each call rescanned the entire transfer vector, making
        // loading a large but valid history quadratic in transfers × sessions.
        let mut by_session = HashMap::<&str, Vec<(usize, Option<i64>)>>::new();
        for (index, transfer) in self.transfers.iter().enumerate() {
            if is_terminal_transfer(transfer) {
                by_session.entry(&transfer.session_id).or_default().push((
                    index,
                    transfer
                        .finished_at
                        .as_ref()
                        .map(|at| at.timestamp_millis()),
                ));
            }
        }

        let mut remove = HashSet::new();
        for mut terminal in by_session.into_values() {
            if terminal.len() > MAX_TERMINAL_TRANSFERS_PER_SESSION {
                let to_drop = terminal.len() - MAX_TERMINAL_TRANSFERS_PER_SESSION;
                terminal
                    .sort_by(|left, right| left.1.cmp(&right.1).then_with(|| left.0.cmp(&right.0)));
                remove.extend(terminal.into_iter().take(to_drop).map(|(index, _)| index));
            }
        }
        self.retain_transfers_except(&remove);
        self.trim_global_transfer_history();
    }

    fn trim_global_transfer_history(&mut self) {
        let mut terminal = self
            .transfers
            .iter()
            .enumerate()
            .filter(|(_, transfer)| is_terminal_transfer(transfer))
            .map(|(index, transfer)| (index, transfer.finished_at))
            .collect::<Vec<_>>();
        if terminal.len() <= MAX_TERMINAL_TRANSFERS_TOTAL {
            return;
        }

        // Trim to a lower water mark so continuous transfer completions do not
        // sort the full history for every task after the limit is first reached.
        let to_drop = terminal.len() - TRANSFER_HISTORY_TRIM_TARGET;
        terminal.sort_by(|left, right| left.1.cmp(&right.1).then_with(|| left.0.cmp(&right.0)));
        let remove = terminal
            .into_iter()
            .take(to_drop)
            .map(|(index, _)| index)
            .collect::<HashSet<_>>();
        self.retain_transfers_except(&remove);
    }

    fn retain_transfers_except(&mut self, remove: &HashSet<usize>) {
        if remove.is_empty() {
            return;
        }
        let mut index = 0_usize;
        self.transfers.retain(|_| {
            let keep = !remove.contains(&index);
            index += 1;
            keep
        });
    }

    pub fn record_audit(&mut self, record: AuditRecord) {
        if self.audit_counted_records != self.audit.len() {
            self.rebuild_audit_scope_counts();
        }
        let scope = record.session_id.clone();
        self.audit.push(record);
        let scope_count = self.audit_scope_counts.entry(scope.clone()).or_default();
        *scope_count += 1;
        let scope_count = *scope_count;
        self.audit_counted_records = self.audit.len();

        if scope_count > MAX_AUDIT_RECORDS_PER_SCOPE + AUX_HISTORY_TRIM_BATCH {
            let mut to_drop = scope_count - MAX_AUDIT_RECORDS_PER_SCOPE;
            self.audit.retain(|record| {
                if to_drop > 0 && record.session_id == scope {
                    to_drop -= 1;
                    false
                } else {
                    true
                }
            });
            self.audit_scope_counts
                .insert(scope, MAX_AUDIT_RECORDS_PER_SCOPE);
            self.audit_counted_records = self.audit.len();
        }
        self.trim_global_audit_history();
    }

    pub fn record_timeline_mark(&mut self, mark: TimelineMark) {
        let session_id = mark.session_id.clone();
        self.timeline.push(mark);
        trim_oldest_matching(
            &mut self.timeline,
            MAX_TIMELINE_MARKS_PER_SESSION,
            AUX_HISTORY_TRIM_BATCH,
            |mark| mark.session_id == session_id,
        );
        trim_oldest_total(
            &mut self.timeline,
            MAX_TIMELINE_MARKS_TOTAL,
            TIMELINE_MARKS_TRIM_TARGET,
            |mark| mark.ts.timestamp_millis(),
        );
    }

    pub fn record_sysmon_snapshot(&mut self, snapshot: SysmonSnapshot) {
        let session_id = snapshot.session_id.clone();
        self.sysmon.push(snapshot);
        trim_oldest_matching(
            &mut self.sysmon,
            MAX_SYSMON_SNAPSHOTS_PER_SESSION,
            AUX_HISTORY_TRIM_BATCH,
            |snapshot| snapshot.session_id == session_id,
        );
        trim_oldest_total(
            &mut self.sysmon,
            MAX_SYSMON_SNAPSHOTS_TOTAL,
            SYSMON_SNAPSHOTS_TRIM_TARGET,
            |snapshot| snapshot.ts.timestamp_millis(),
        );
    }

    pub fn normalize_bounded_histories(&mut self) {
        self.command_history_revision = self
            .command_history_revision
            .min(MAX_JAVASCRIPT_SAFE_INTEGER.saturating_sub(1));
        if let Ok(normalized) = Self::normalized_command_history(
            &self.command_history,
            MAX_COMMAND_HISTORY_ENTRIES,
            0,
            chrono::Utc::now().timestamp_millis(),
        ) {
            self.command_history = normalized;
        }
        let mut remaining_event_counts = HashMap::<String, usize>::new();
        for event in &self.events {
            *remaining_event_counts
                .entry(event.session_id.clone())
                .or_default() += 1;
        }
        self.events.retain(|event| {
            let remaining = remaining_event_counts
                .get_mut(&event.session_id)
                .expect("event session count was seeded");
            let keep = *remaining <= MAX_EVENTS_PER_SESSION;
            *remaining -= 1;
            keep
        });
        self.rebuild_event_counts();
        self.rebuild_event_memory_accounting();
        self.trim_global_event_history_if_needed();

        // These persisted histories can contain thousands of scopes. Trimming
        // each scope by rescanning the whole vector turns startup into O(N × S).
        // Count scopes once and discard each scope's oldest excess entries in a
        // single stable pass instead.
        trim_oldest_per_scope(&mut self.audit, MAX_AUDIT_RECORDS_PER_SCOPE, |record| {
            record.session_id.as_deref()
        });
        self.trim_global_audit_history();
        self.rebuild_audit_scope_counts();
        trim_oldest_per_scope(&mut self.timeline, MAX_TIMELINE_MARKS_PER_SESSION, |mark| {
            Some(mark.session_id.as_str())
        });
        trim_oldest_total(
            &mut self.timeline,
            MAX_TIMELINE_MARKS_TOTAL,
            TIMELINE_MARKS_TRIM_TARGET,
            |mark| mark.ts.timestamp_millis(),
        );
        trim_oldest_per_scope(
            &mut self.sysmon,
            MAX_SYSMON_SNAPSHOTS_PER_SESSION,
            |snapshot| Some(snapshot.session_id.as_str()),
        );
        trim_oldest_total(
            &mut self.sysmon,
            MAX_SYSMON_SNAPSHOTS_TOTAL,
            SYSMON_SNAPSHOTS_TRIM_TARGET,
            |snapshot| snapshot.ts.timestamp_millis(),
        );
        let profile_ids = self
            .profiles
            .iter()
            .map(|profile| profile.id.clone())
            .collect::<HashSet<_>>();
        self.terminal_screen_reset_at
            .retain(|session_id, _| profile_ids.contains(session_id));

        self.trim_all_transfer_history();
    }

    fn rebuild_audit_scope_counts(&mut self) {
        self.audit_scope_counts.clear();
        for record in &self.audit {
            *self
                .audit_scope_counts
                .entry(record.session_id.clone())
                .or_default() += 1;
        }
        self.audit_counted_records = self.audit.len();
    }

    fn trim_global_audit_history(&mut self) {
        if self.audit.len() <= MAX_AUDIT_RECORDS_TOTAL {
            return;
        }
        let to_drop = self.audit.len() - AUDIT_HISTORY_TRIM_TARGET;
        let mut oldest = self
            .audit
            .iter()
            .enumerate()
            .map(|(index, record)| (record.ts.timestamp_millis(), index))
            .collect::<Vec<_>>();
        oldest.sort_unstable();
        let remove = oldest
            .into_iter()
            .take(to_drop)
            .map(|(_, index)| index)
            .collect::<HashSet<_>>();
        let mut index = 0_usize;
        self.audit.retain(|_| {
            let keep = !remove.contains(&index);
            index += 1;
            keep
        });
        self.rebuild_audit_scope_counts();
    }

    pub fn sysmon_for(&self, session_id: &str) -> Option<SysmonSnapshot> {
        self.sysmon
            .iter()
            .rev()
            .find(|snapshot| snapshot.session_id == session_id)
            .cloned()
    }

    pub fn sysmon_history_for(&self, session_id: &str, limit: usize) -> Vec<SysmonSnapshot> {
        if limit == 0 {
            return Vec::new();
        }
        let mut snapshots = self
            .sysmon
            .iter()
            .rev()
            .filter(|snapshot| snapshot.session_id == session_id)
            .take(limit)
            .cloned()
            .collect::<Vec<_>>();
        snapshots.reverse();
        snapshots
    }

    pub fn timeline_for(&self, session_id: &str) -> Vec<TimelineMark> {
        self.timeline
            .iter()
            .filter(|mark| mark.session_id == session_id)
            .cloned()
            .collect()
    }
}

fn is_terminal_transfer(transfer: &TransferTask) -> bool {
    matches!(
        transfer.status,
        TransferStatus::Completed | TransferStatus::Failed | TransferStatus::Cancelled
    )
}

fn normalize_history_session_id(value: &str) -> Option<String> {
    let value = value.trim();
    (!value.is_empty()
        && value.chars().count() <= MAX_COMMAND_HISTORY_SESSION_ID_CHARACTERS
        && !value.chars().any(char::is_control))
    .then(|| value.to_string())
}

fn trim_oldest_per_scope<T>(
    items: &mut Vec<T>,
    max: usize,
    scope_id: impl for<'a> Fn(&'a T) -> Option<&'a str>,
) {
    let mut scope_counts = HashMap::<String, usize>::new();
    let mut global_count = 0_usize;
    for item in items.iter() {
        if let Some(scope) = scope_id(item) {
            *scope_counts.entry(scope.to_string()).or_default() += 1;
        } else {
            global_count += 1;
        }
    }

    let mut scope_to_drop = scope_counts
        .into_iter()
        .filter_map(|(scope, count)| {
            let excess = count.saturating_sub(max);
            (excess > 0).then_some((scope, excess))
        })
        .collect::<HashMap<_, _>>();
    let mut global_to_drop = global_count.saturating_sub(max);
    if global_to_drop == 0 && scope_to_drop.is_empty() {
        return;
    }

    items.retain(|item| match scope_id(item) {
        Some(scope) => match scope_to_drop.get_mut(scope) {
            Some(remaining) if *remaining > 0 => {
                *remaining -= 1;
                false
            }
            _ => true,
        },
        None if global_to_drop > 0 => {
            global_to_drop -= 1;
            false
        }
        None => true,
    });
}

fn trim_oldest_total<T>(
    items: &mut Vec<T>,
    max: usize,
    target: usize,
    timestamp: impl for<'a> Fn(&'a T) -> i64,
) {
    if items.len() <= max {
        return;
    }
    let to_drop = items.len().saturating_sub(target.min(max));
    let mut oldest = items
        .iter()
        .enumerate()
        .map(|(index, item)| (timestamp(item), index))
        .collect::<Vec<_>>();
    oldest.sort_unstable();
    let remove = oldest
        .into_iter()
        .take(to_drop)
        .map(|(_, index)| index)
        .collect::<HashSet<_>>();
    let mut index = 0_usize;
    items.retain(|_| {
        let keep = !remove.contains(&index);
        index += 1;
        keep
    });
}

fn trim_oldest_matching<T>(
    items: &mut Vec<T>,
    max: usize,
    slack: usize,
    mut matches: impl FnMut(&T) -> bool,
) {
    let count = items.iter().filter(|item| matches(item)).count();
    if count <= max.saturating_add(slack) {
        return;
    }
    let mut to_drop = count - max;
    items.retain(|item| {
        if to_drop > 0 && matches(item) {
            to_drop -= 1;
            false
        } else {
            true
        }
    });
}
