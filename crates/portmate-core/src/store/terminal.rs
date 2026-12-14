use super::SessionStore;
use std::sync::{Arc, Mutex};
use std::time::Instant;

const MAX_TERMINAL_SCREEN_SESSIONS: usize = 16;
const MAX_TERMINAL_SCREEN_CELLS_PER_SESSION: u32 = 100_000;

#[derive(Clone)]
pub(super) struct TerminalScreen {
    parser: Arc<Mutex<vt100::Parser>>,
    reset_at: chrono::DateTime<chrono::Utc>,
    last_used: Instant,
}

impl std::fmt::Debug for TerminalScreen {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("TerminalScreen")
    }
}

fn bounded_screen_size(rows: u16, cols: u16) -> (u16, u16) {
    let cols = cols.clamp(1, 1024);
    let rows = rows
        .clamp(1, 512)
        .min((MAX_TERMINAL_SCREEN_CELLS_PER_SESSION / u32::from(cols)).max(1) as u16);
    (rows, cols)
}

impl SessionStore {
    fn cache_terminal_screen(&mut self, session_id: &str, reset_at: chrono::DateTime<chrono::Utc>) {
        let Some(profile) = self.profile(session_id) else {
            return;
        };
        if !self.terminal_screens.contains_key(session_id)
            && self.terminal_screens.len() >= MAX_TERMINAL_SCREEN_SESSIONS
        {
            if let Some(oldest) = self
                .terminal_screens
                .iter()
                .min_by_key(|(_, screen)| screen.last_used)
                .map(|(session_id, _)| session_id.clone())
            {
                self.terminal_screens.remove(&oldest);
            }
        }
        let (rows, cols) = bounded_screen_size(profile.terminal.rows, profile.terminal.cols);
        let mut parser = vt100::Parser::new(rows, cols, 0);
        for event in self.events.iter().filter(|event| {
            event.session_id == session_id
                && event.direction == crate::models::EventDirection::Inbound
                && matches!(
                    event.stream,
                    crate::models::EventStream::Stdout | crate::models::EventStream::Stderr
                )
                && event.ts >= reset_at
        }) {
            if let Some(text) = event.text.as_deref() {
                parser.process(text.as_bytes());
            }
        }
        self.terminal_screens.insert(
            session_id.to_string(),
            TerminalScreen {
                parser: Arc::new(Mutex::new(parser)),
                reset_at,
                last_used: Instant::now(),
            },
        );
    }

    pub fn reset_terminal_screen(&mut self, session_id: &str) {
        let reset_at = chrono::Utc::now();
        self.terminal_screen_reset_at
            .insert(session_id.to_string(), reset_at);
        self.cache_terminal_screen(session_id, reset_at);
    }

    pub fn resize_terminal_screen(&mut self, session_id: &str, rows: u16, cols: u16) {
        if let Some(screen) = self.terminal_screens.get_mut(session_id) {
            screen.last_used = Instant::now();
            let (rows, cols) = bounded_screen_size(rows, cols);
            if let Ok(mut parser) = screen.parser.lock() {
                parser.screen_mut().set_size(rows, cols);
            }
        }
    }

    pub(super) fn process_terminal_output(
        &mut self,
        session_id: &str,
        text: &str,
        ts: chrono::DateTime<chrono::Utc>,
    ) {
        if !self.terminal_screens.contains_key(session_id) {
            let reset_at = *self
                .terminal_screen_reset_at
                .entry(session_id.to_string())
                .or_insert(ts);
            self.cache_terminal_screen(session_id, reset_at);
        }
        if let Some(screen) = self.terminal_screens.get_mut(session_id) {
            // Persisting old queued logs after reconnect must not paint the new PTY.
            if ts < screen.reset_at {
                return;
            }
            screen.last_used = Instant::now();
            if let Ok(mut parser) = screen.parser.lock() {
                parser.process(text.as_bytes());
            }
        }
    }

    pub(super) fn terminal_screen(&self, session_id: &str) -> Option<String> {
        if let Some(contents) = self.terminal_screens.get(session_id).and_then(|screen| {
            screen
                .parser
                .lock()
                .ok()
                .map(|parser| parser.screen().contents())
        }) {
            return Some(contents);
        }
        let profile = self.profile(session_id)?;
        let (rows, cols) = bounded_screen_size(profile.terminal.rows, profile.terminal.cols);
        let mut parser = vt100::Parser::new(rows, cols, 0);
        let reset_at = self.terminal_screen_reset_at.get(session_id);
        let mut has_terminal_output = false;
        for event in self.events.iter().filter(|event| {
            event.session_id == session_id
                && event.direction == crate::models::EventDirection::Inbound
                && matches!(
                    event.stream,
                    crate::models::EventStream::Stdout | crate::models::EventStream::Stderr
                )
                && reset_at.is_none_or(|reset_at| event.ts >= *reset_at)
        }) {
            if let Some(text) = event.text.as_deref() {
                has_terminal_output = true;
                parser.process(text.as_bytes());
            }
        }
        if !has_terminal_output && reset_at.is_none() {
            return None;
        }
        Some(parser.screen().contents())
    }
}
