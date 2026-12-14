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

export function subscribeMcpHttpRuntimeStatus(listener: () => void) {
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
  return true;
}

export function finishMcpHttpRuntimeMutation(mutation: RuntimeMutation) {
  activeMutations.delete(mutation.id);
}
