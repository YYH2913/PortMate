import { describe, expect, it } from "vitest";
import {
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
