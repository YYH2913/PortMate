import { describe, expect, it } from "vitest";
import {
  createSessionLogCacheBudget,
  MAX_SESSION_LOG_EVENTS,
  removeSessionLogCacheEntry,
  updateSessionLogCache,
} from "../../src/session-log-cache";
import type { SessionEvent } from "../../src/types";

function event(id: string, text = "line"): SessionEvent {
  return {
    id,
    sessionId: "session",
    paneId: "session:main",
    ts: "2026-12-13T00:00:00.000Z",
    direction: "inbound",
    stream: "stdout",
    text,
    annotations: {},
  };
}

describe("session log cache budget", () => {
  it("tracks only changed sessions and keeps counts stable on repeated state application", () => {
    const budget = createSessionLogCacheBudget();
    const first = updateSessionLogCache("one", [event("1")], new Set(["one"]), budget);
    const second = updateSessionLogCache("two", [event("2")], new Set(["one", "two"]), budget);
    expect(budget.totalEvents).toBe(2);

    const updated = updateSessionLogCache("one", [event("1", "updated")], new Set(["one", "two"]), budget);
    const repeated = updateSessionLogCache("one", [event("1", "updated")], new Set(["one", "two"]), budget);
    expect(updated.logs.one[0].text).toBe("updated");
    expect(repeated.logs.one[0].text).toBe("updated");
    expect(budget.totalEvents).toBe(2);
    expect(budget.sessionEvents.get("one")).toBe(1);
  });

  it("caps each session and removes deleted sessions from all budget counters", () => {
    const budget = createSessionLogCacheBudget();
    const events = Array.from({ length: MAX_SESSION_LOG_EVENTS + 4 }, (_, index) => event(String(index)));
    const result = updateSessionLogCache("one", events, new Set(["one"]), budget);
    expect(result.logs.one).toHaveLength(MAX_SESSION_LOG_EVENTS);
    expect(budget.totalEvents).toBe(MAX_SESSION_LOG_EVENTS);
    const removed = removeSessionLogCacheEntry("one", budget);
    expect(removed.one).toBeUndefined();
    expect(budget.totalEvents).toBe(0);
    expect(budget.totalBytes).toBe(0);
    expect(budget.recency.size).toBe(0);
  });

  it("evicts the coldest session when a total cache limit is reached", () => {
    const budget = createSessionLogCacheBudget({ maxEvents: 2 });
    for (let index = 0; index < 3; index += 1) {
      updateSessionLogCache(`cold-${index}`, [event(String(index))], new Set(), budget);
    }
    expect(budget.logs["cold-0"]).toBeUndefined();
    expect(budget.logs["cold-1"]).toHaveLength(1);
    expect(budget.logs["cold-2"]).toHaveLength(1);
    expect(budget.totalEvents).toBe(2);
  });
});
