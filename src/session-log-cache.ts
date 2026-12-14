import type { SessionEvent } from "./types";

export const MAX_SESSION_LOG_CACHE_EVENTS = 12_000;
export const MAX_SESSION_LOG_CACHE_BYTES = 64 * 1024 * 1024;
export const MAX_SESSION_LOG_EVENTS = 600;
const MIN_PINNED_SESSION_LOG_EVENTS = 160;

type SessionLogCache = Record<string, SessionEvent[]>;

export type SessionLogCacheBudget = {
  logs: Record<string, SessionEvent[]>;
  maxEvents: number;
  maxBytes: number;
  recency: Map<string, true>;
  sessionEvents: Map<string, number>;
  sessionBytes: Map<string, number>;
  totalEvents: number;
  totalBytes: number;
};

type SessionLogCacheUpdate = {
  logs: SessionLogCache;
  removedSessionIds: string[];
  trimmedSessionIds: string[];
};

export function createSessionLogCacheBudget(limits: { maxEvents?: number; maxBytes?: number } = {}): SessionLogCacheBudget {
  return {
    logs: {},
    maxEvents: limits.maxEvents ?? MAX_SESSION_LOG_CACHE_EVENTS,
    maxBytes: limits.maxBytes ?? MAX_SESSION_LOG_CACHE_BYTES,
    recency: new Map(),
    sessionEvents: new Map(),
    sessionBytes: new Map(),
    totalEvents: 0,
    totalBytes: 0,
  };
}

/** Keep hydrated UI logs bounded while retaining recent output for visible panes. */
export function updateSessionLogCache(
  sessionId: string,
  events: readonly SessionEvent[],
  pinnedSessionIds: ReadonlySet<string>,
  budget: SessionLogCacheBudget,
): SessionLogCacheUpdate {
  const next: SessionLogCache = { ...budget.logs };
  const removedSessionIds: string[] = [];
  const trimmedSessionIds: string[] = [];
  const normalizedEvents = events.slice(-MAX_SESSION_LOG_EVENTS);

  ensureSessionAccounted(budget.logs, sessionId, budget);
  replaceSessionEvents(next, sessionId, normalizedEvents, budget);
  budget.recency.delete(sessionId);
  budget.recency.set(sessionId, true);

  const pinned = new Set(pinnedSessionIds);
  pinned.add(sessionId);
  const overBudget = () => budget.totalEvents > budget.maxEvents
    || budget.totalBytes > budget.maxBytes;
  const removeSession = (id: string) => {
    if (!Object.prototype.hasOwnProperty.call(next, id)) return;
    delete next[id];
    forgetSessionBudget(id, budget);
    removedSessionIds.push(id);
  };

  if (overBudget()) {
    for (const id of budget.recency.keys()) {
      if (!overBudget()) break;
      if (!pinned.has(id)) removeSession(id);
    }
  }

  // Visible panes are more useful than cold search-cache entries. If visible
  // histories alone exceed the budget, keep their latest startup-sized tails.
  if (overBudget()) {
    for (const id of budget.recency.keys()) {
      if (!overBudget()) break;
      if (!pinned.has(id) || id === sessionId) continue;
      const existing = next[id];
      if (!existing || existing.length <= MIN_PINNED_SESSION_LOG_EVENTS) continue;
      const trimmed = existing.slice(-MIN_PINNED_SESSION_LOG_EVENTS);
      replaceSessionEvents(next, id, trimmed, budget);
      trimmedSessionIds.push(id);
    }
  }

  // A single exceptionally large session can still exceed the byte budget.
  // Drop its oldest cached events while preserving the live terminal itself.
  if (overBudget()) {
    for (const id of budget.recency.keys()) {
      if (!overBudget()) break;
      if (!pinned.has(id)) continue;
      const existing = next[id];
      if (!existing) continue;
      let first = 0;
      while (first < existing.length && overBudget()) {
        budget.totalEvents -= 1;
        budget.totalBytes -= estimateSessionEventBytes(existing[first]);
        first += 1;
      }
      if (first) {
        const trimmed = existing.slice(first);
        budget.sessionEvents.set(id, trimmed.length);
        budget.sessionBytes.set(id, sessionLogBytes(trimmed));
        next[id] = trimmed;
        trimmedSessionIds.push(id);
      }
    }
  }

  budget.logs = next;
  return { logs: next, removedSessionIds, trimmedSessionIds };
}

export function removeSessionLogCacheEntry(
  sessionId: string,
  budget: SessionLogCacheBudget,
): SessionLogCache {
  const current = budget.logs;
  if (!Object.prototype.hasOwnProperty.call(current, sessionId)) return current;
  const next = { ...current };
  delete next[sessionId];
  forgetSessionBudget(sessionId, budget);
  budget.logs = next;
  return next;
}

function ensureSessionAccounted(
  current: SessionLogCache,
  sessionId: string,
  budget: SessionLogCacheBudget,
) {
  if (budget.sessionEvents.has(sessionId)) return;
  const existing = current[sessionId];
  if (!existing) return;
  budget.sessionEvents.set(sessionId, existing.length);
  const bytes = sessionLogBytes(existing);
  budget.sessionBytes.set(sessionId, bytes);
  budget.totalEvents += existing.length;
  budget.totalBytes += bytes;
  if (!budget.recency.has(sessionId)) budget.recency.set(sessionId, true);
}

function replaceSessionEvents(
  next: SessionLogCache,
  sessionId: string,
  events: SessionEvent[],
  budget: SessionLogCacheBudget,
) {
  const previousEvents = budget.sessionEvents.get(sessionId) ?? 0;
  const previousBytes = budget.sessionBytes.get(sessionId) ?? 0;
  const bytes = sessionLogBytes(events);
  budget.totalEvents += events.length - previousEvents;
  budget.totalBytes += bytes - previousBytes;
  budget.sessionEvents.set(sessionId, events.length);
  budget.sessionBytes.set(sessionId, bytes);
  next[sessionId] = events;
}

function forgetSessionBudget(sessionId: string, budget: SessionLogCacheBudget) {
  budget.totalEvents -= budget.sessionEvents.get(sessionId) ?? 0;
  budget.totalBytes -= budget.sessionBytes.get(sessionId) ?? 0;
  budget.sessionEvents.delete(sessionId);
  budget.sessionBytes.delete(sessionId);
  budget.recency.delete(sessionId);
}

function sessionLogBytes(events: readonly SessionEvent[]): number {
  let bytes = 0;
  for (const event of events) bytes += estimateSessionEventBytes(event);
  return bytes;
}

function estimateSessionEventBytes(event: SessionEvent): number {
  let characters = event.id.length + event.sessionId.length + event.paneId.length + event.ts.length;
  characters += (event.text?.length ?? 0) + (event.bytesRef?.length ?? 0);
  for (const [key, value] of Object.entries(event.annotations)) characters += key.length + value.length;
  // UTF-16 text plus an allowance for object, array, map and property overhead.
  return characters * 2 + 256;
}
