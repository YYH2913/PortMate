use anyhow::{Context, Result};
use portmate_core::SessionStore;
use rusqlite::{
    params, Connection as SqliteConnection, OpenFlags as SqliteOpenFlags, OptionalExtension,
};
use std::fs;
use std::path::Path;

pub(crate) const STORE_KEY: &str = "session-store";

#[cfg(test)]
pub(crate) fn load_store_from_path(path: &Path) -> Result<SessionStore> {
    load_store_from_path_with_revision(path).map(|(store, _)| store)
}

pub(crate) fn load_store_from_path_with_revision(
    path: &Path,
) -> Result<(SessionStore, Option<String>)> {
    let (store, revision) = if path.extension().and_then(|value| value.to_str()) == Some("sqlite3")
    {
        let connection =
            SqliteConnection::open_with_flags(path, SqliteOpenFlags::SQLITE_OPEN_READ_ONLY)
                .with_context(|| {
                    format!("failed to open MCP Store `{}` read-only", path.display())
                })?;
        let has_metadata = connection
            .query_row(
                "select exists(select 1 from sqlite_master where type = 'table' and name = 'metadata')",
                [],
                |row| row.get::<_, bool>(0),
            )
            .with_context(|| format!("failed to inspect MCP Store `{}`", path.display()))?;
        let (raw, revision) = if has_metadata {
            connection
                .query_row(
                    "select kv.value, metadata.value
                     from kv left join metadata on metadata.key = 'storeRevision'
                     where kv.key = ?1",
                    params![STORE_KEY],
                    |row| Ok((row.get::<_, String>(0)?, row.get::<_, Option<String>>(1)?)),
                )
                .with_context(|| {
                    format!(
                        "failed to read `{STORE_KEY}` from MCP Store `{}`",
                        path.display()
                    )
                })?
        } else {
            let raw = connection
                .query_row(
                    "select value from kv where key = ?1",
                    params![STORE_KEY],
                    |row| row.get::<_, String>(0),
                )
                .with_context(|| {
                    format!(
                        "failed to read `{STORE_KEY}` from MCP Store `{}`",
                        path.display()
                    )
                })?;
            (raw, None)
        };
        (
            serde_json::from_str::<SessionStore>(&raw).with_context(|| {
                format!(
                    "MCP Store `{}` contains an invalid `{STORE_KEY}` snapshot",
                    path.display()
                )
            })?,
            revision,
        )
    } else {
        let raw = fs::read_to_string(path)
            .with_context(|| format!("failed to read MCP Store `{}`", path.display()))?;
        (
            serde_json::from_str::<SessionStore>(&raw)
                .with_context(|| format!("MCP Store `{}` contains invalid JSON", path.display()))?,
            None,
        )
    };
    Ok((prepare_loaded_store(store)?, revision))
}

pub(crate) fn load_store_revision(path: &Path) -> Result<Option<String>> {
    if path.extension().and_then(|value| value.to_str()) != Some("sqlite3") {
        return Ok(None);
    }
    let connection =
        SqliteConnection::open_with_flags(path, SqliteOpenFlags::SQLITE_OPEN_READ_ONLY)
            .with_context(|| format!("failed to open MCP Store `{}` read-only", path.display()))?;
    let has_metadata = connection
        .query_row(
            "select exists(select 1 from sqlite_master where type = 'table' and name = 'metadata')",
            [],
            |row| row.get::<_, bool>(0),
        )
        .with_context(|| format!("failed to inspect MCP Store `{}`", path.display()))?;
    if !has_metadata {
        return Ok(None);
    }
    connection
        .query_row(
            "select value from metadata where key = 'storeRevision'",
            [],
            |row| row.get::<_, String>(0),
        )
        .optional()
        .with_context(|| format!("failed to read MCP Store revision `{}`", path.display()))
}

pub(crate) fn prepare_loaded_store(mut store: SessionStore) -> Result<SessionStore> {
    store.validate_profile_count().map_err(anyhow::Error::msg)?;
    store.custom_scripts =
        portmate_core::normalize_loaded_custom_scripts(std::mem::take(&mut store.custom_scripts));
    portmate_core::redact_custom_script_event_bodies(&mut store.events);
    store.normalize_bounded_histories();
    Ok(store)
}

#[cfg(test)]
include!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../test/rust/portmate-mcp/support/store_loader.rs"
));
