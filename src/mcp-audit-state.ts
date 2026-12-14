import type { AuditRecord, McpScope } from "./types";

export const MCP_AUDIT_GLOBAL_SESSION = "__global__";
export const MCP_AUDIT_ROW_HEIGHT = 76;
const MCP_AUDIT_OVERSCAN = 8;

export type McpAuditFilters = {
  query: string;
  decision: string;
  sessionId: string;
  scope: "" | McpScope;
};

export function filterMcpAudit(records: AuditRecord[], filters: McpAuditFilters): AuditRecord[] {
  return sortMcpAudit(filterSortedMcpAudit(records, filters));
}

export function sortMcpAudit(records: AuditRecord[]): AuditRecord[] {
  if (records.length < 2) return records;

  // Store audit entries are appended in time order. Recognize either canonical
  // direction with a linear scan so the common path can reverse once instead
  // of allocating a timestamp wrapper for every record and sorting O(n log n).
  let newestFirst = true;
  let oldestFirst = true;
  for (let index = 1; index < records.length; index += 1) {
    const previous = records[index - 1];
    const current = records[index];
    const forward = compareMcpAuditNewestFirst(previous, current);
    const reverse = compareMcpAuditNewestFirst(current, previous);
    if (forward > 0) newestFirst = false;
    if (reverse > 0) oldestFirst = false;
    if (!newestFirst && !oldestFirst) break;
  }
  if (newestFirst) return records;
  if (oldestFirst) return [...records].reverse();

  return records
    .map((record) => ({ record, timestamp: Date.parse(record.ts) }))
    .sort((left, right) => {
      const timestamp = right.timestamp - left.timestamp;
      return Number.isNaN(timestamp) || timestamp === 0
        ? left.record.id.localeCompare(right.record.id)
        : timestamp;
    })
    .map(({ record }) => record);
}

function compareMcpAuditNewestFirst(left: AuditRecord, right: AuditRecord): number {
  const timestamp = Date.parse(right.ts) - Date.parse(left.ts);
  return Number.isNaN(timestamp) || timestamp === 0
    ? left.id.localeCompare(right.id)
    : timestamp;
}

export function filterSortedMcpAudit(records: AuditRecord[], filters: McpAuditFilters): AuditRecord[] {
  const query = filters.query.trim().toLocaleLowerCase();
  const matches: AuditRecord[] = [];
  for (const record of records) {
    if (filters.decision && record.decision !== filters.decision) continue;
    if (filters.sessionId === MCP_AUDIT_GLOBAL_SESSION && record.sessionId) continue;
    if (filters.sessionId && filters.sessionId !== MCP_AUDIT_GLOBAL_SESSION && record.sessionId !== filters.sessionId) continue;
    if (filters.scope && record.details.scope !== filters.scope) continue;
    if (query) {
      const searchableParts = [
        record.id,
        record.ts,
        record.actor,
        record.action,
        record.sessionId ?? "",
        record.decision,
      ];
      for (const [key, value] of Object.entries(record.details)) searchableParts.push(key, value);
      if (!searchableParts.join(" ").toLocaleLowerCase().includes(query)) continue;
    }
    matches.push(record);
  }
  return matches;
}

export function mcpAuditDecisionOptions(records: AuditRecord[]): string[] {
  return [...new Set(records.map((record) => record.decision).filter(Boolean))].sort();
}

export function mcpAuditVisibleRange(
  recordCount: number,
  scrollTop: number,
  viewportHeight: number,
) {
  const firstVisible = Math.min(
    recordCount,
    Math.max(0, Math.floor(Math.max(0, scrollTop) / MCP_AUDIT_ROW_HEIGHT)),
  );
  const visibleRows = Math.ceil(Math.max(0, viewportHeight) / MCP_AUDIT_ROW_HEIGHT);
  const start = Math.max(0, firstVisible - MCP_AUDIT_OVERSCAN);
  const end = Math.min(recordCount, firstVisible + visibleRows + MCP_AUDIT_OVERSCAN);
  return {
    start,
    end,
    top: start * MCP_AUDIT_ROW_HEIGHT,
    bottom: Math.max(0, recordCount - end) * MCP_AUDIT_ROW_HEIGHT,
  };
}
