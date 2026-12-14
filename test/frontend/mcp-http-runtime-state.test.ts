import { describe, expect, it } from "vitest";
import {
  applyPeerRuntimeStatus,
  beginMcpHttpRuntimeMutation,
  beginMcpHttpRuntimeProbe,
  finishMcpHttpRuntimeMutation,
  getMcpHttpRuntimeSnapshot,
  publishMcpHttpRuntimeMutation,
  publishMcpHttpRuntimeProbe,
  subscribeMcpHttpRuntimeStatus,
} from "../../src/mcp-http-runtime-state";

describe("shared MCP HTTP runtime status", () => {
  it("keeps quick-start and management status coherent across polls and mutations", () => {
    const phases: string[] = [];
    const unsubscribe = subscribeMcpHttpRuntimeStatus(() => {
      const status = getMcpHttpRuntimeSnapshot();
      if (status) phases.push(status.phase);
    });

    const staleProbe = beginMcpHttpRuntimeProbe()!;
    const currentProbe = beginMcpHttpRuntimeProbe()!;
    expect(publishMcpHttpRuntimeProbe(staleProbe, { phase: "stopped" })).toBe(false);
    expect(publishMcpHttpRuntimeProbe(currentProbe, { phase: "running", pid: 42 })).toBe(true);

    const pendingProbe = beginMcpHttpRuntimeProbe()!;
    const mutation = beginMcpHttpRuntimeMutation()!;
    expect(beginMcpHttpRuntimeMutation()).toBeNull();
    expect(publishMcpHttpRuntimeProbe(pendingProbe, { phase: "running", pid: 42 })).toBe(false);
    expect(beginMcpHttpRuntimeProbe()).toBeNull();
    expect(publishMcpHttpRuntimeMutation(mutation, { phase: "stopped" })).toBe(true);
    finishMcpHttpRuntimeMutation(mutation);

    expect(getMcpHttpRuntimeSnapshot()?.phase).toBe("stopped");
    expect(phases).toEqual(["running", "stopped"]);
    expect(beginMcpHttpRuntimeProbe()).not.toBeNull();
    unsubscribe();
  });
});


describe("cross-window MCP HTTP runtime status", () => {
  it("does not let a stale local mutation overwrite a newer peer state", () => {
    const mutation = beginMcpHttpRuntimeMutation()!;
    const running = { phase: "running" as const, endpoint: "http://127.0.0.1:8787/mcp", pid: 42 };
    applyPeerRuntimeStatus(running);

    expect(publishMcpHttpRuntimeMutation(mutation, { phase: "failed" })).toBe(false);
    expect(getMcpHttpRuntimeSnapshot()).toMatchObject(running);
    finishMcpHttpRuntimeMutation(mutation);
  });

  it("applies a peer mutation and rejects a status probe started before it", () => {
    const staleProbe = beginMcpHttpRuntimeProbe()!;
    applyPeerRuntimeStatus({ phase: "running", endpoint: "http://127.0.0.1:8787/mcp", pid: 42 });

    expect(getMcpHttpRuntimeSnapshot()).toMatchObject({ phase: "running", pid: 42 });
    expect(publishMcpHttpRuntimeProbe(staleProbe, { phase: "stopped" })).toBe(false);
  });
});
