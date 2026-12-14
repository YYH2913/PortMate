import { useSyncExternalStore } from "react";
import type { McpHttpRuntimeStatus } from "./types";

type RuntimeProbe = { epoch: number; sequence: number };
type RuntimeMutation = { epoch: number; id: number };

let runtime: McpHttpRuntimeStatus | null = null;
let epoch = 0;
let probeSequence = 0;
let mutationSequence = 0;
const activeMutations = new Set<number>();
const listeners = new Set<() => void>();
const MCP_HTTP_RUNTIME_CHANNEL = "portmate:mcp-http-runtime";
let runtimeChannel: BroadcastChannel | null = null;

function ensureRuntimeChannel() {
  if (runtimeChannel || typeof window === "undefined" || typeof BroadcastChannel === "undefined") return;
  runtimeChannel = new BroadcastChannel(MCP_HTTP_RUNTIME_CHANNEL);
  runtimeChannel.addEventListener("message", (event: MessageEvent<unknown>) => {
    const status = parseRuntimeStatus(event.data);
    if (status) applyPeerRuntimeStatus(status);
  });
}

function parseRuntimeStatus(value: unknown): McpHttpRuntimeStatus | null {
  if (!value || typeof value !== "object") return null;
  const status = value as Partial<McpHttpRuntimeStatus>;
  return ["stopped", "starting", "running", "failed"].includes(status.phase ?? "")
    ? status as McpHttpRuntimeStatus
    : null;
}

export function subscribeMcpHttpRuntimeStatus(listener: () => void) {
  ensureRuntimeChannel();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getMcpHttpRuntimeSnapshot() {
  return runtime;
}

function updateRuntime(next: McpHttpRuntimeStatus) {
  if (runtime?.phase === next.phase
    && runtime.endpoint === next.endpoint
    && runtime.pid === next.pid
    && runtime.startedAt === next.startedAt
    && runtime.message === next.message) return;
  runtime = next;
  for (const listener of listeners) listener();
}

export function useMcpHttpRuntimeStatus() {
  return useSyncExternalStore(subscribeMcpHttpRuntimeStatus, getMcpHttpRuntimeSnapshot, getMcpHttpRuntimeSnapshot);
}

export function beginMcpHttpRuntimeProbe(): RuntimeProbe | null {
  if (activeMutations.size) return null;
  return { epoch, sequence: ++probeSequence };
}

export function publishMcpHttpRuntimeProbe(
  probe: RuntimeProbe,
  status: McpHttpRuntimeStatus,
): boolean {
  if (probe.epoch !== epoch || probe.sequence !== probeSequence || activeMutations.size) return false;
  updateRuntime(status);
  return true;
}

export function beginMcpHttpRuntimeMutation(): RuntimeMutation | null {
  if (activeMutations.size) return null;
  epoch += 1;
  probeSequence += 1;
  const mutation = { epoch, id: ++mutationSequence };
  activeMutations.add(mutation.id);
  return mutation;
}

export function publishMcpHttpRuntimeMutation(
  mutation: RuntimeMutation,
  status: McpHttpRuntimeStatus,
): boolean {
  if (mutation.epoch !== epoch || !activeMutations.has(mutation.id)) return false;
  updateRuntime(status);
  ensureRuntimeChannel();
  runtimeChannel?.postMessage(status);
  return true;
}

/** Applies a completed runtime mutation announced by another application window. */
export function applyPeerRuntimeStatus(status: McpHttpRuntimeStatus) {
  epoch += 1;
  probeSequence += 1;
  updateRuntime(status);
}

export function finishMcpHttpRuntimeMutation(mutation: RuntimeMutation) {
  activeMutations.delete(mutation.id);
}
