import { t, useLocale } from "./i18n";
import { useEffect, useRef } from "react";
import { AlertCircle, Ban, CheckCircle2, Clock3, Copy, LoaderCircle, X } from "lucide-react";
import { formatBytes, formatDuration, formatEventClock } from "./display-formatters";
import { transferDiagnosticText, transferDisplayMessage, transferStatusLabel } from "./transfer-presentation";
import { completedTransferDismissDeadline } from "./transfer-visibility";
import type { TransferTask } from "./types";

export default function TransferList({
  transfers,
  dismissedTransferIds,
  busyTransferIds = EMPTY_BUSY_TRANSFER_IDS,
  operationsLocked = false,
  onRetry,
  onCancel,
  onDismiss,
}: {
  transfers: readonly TransferTask[];
  dismissedTransferIds: ReadonlySet<string>;
  busyTransferIds?: ReadonlySet<string>;
  operationsLocked?: boolean;
  onRetry: (task: TransferTask) => void;
  onCancel: (task: TransferTask) => void;
  onDismiss: (transferId: string) => void;
}) {
  useLocale();
  const dismissDeadlines = useRef(new Map<string, number>());

  useEffect(() => {
    const now = Date.now();
    const completedIds = new Set<string>();
    for (const task of transfers) {
      if (task.status !== "completed" || dismissedTransferIds.has(task.id)) continue;
      completedIds.add(task.id);
      const previous = dismissDeadlines.current.get(task.id);
      const deadline = completedTransferDismissDeadline(task.finishedAt, now, previous);
      if (deadline !== previous) dismissDeadlines.current.set(task.id, deadline);
    }
    for (const id of dismissDeadlines.current.keys()) {
      if (dismissedTransferIds.has(id) || !completedIds.has(id)) {
        dismissDeadlines.current.delete(id);
      }
    }

    let nextDeadline = Number.POSITIVE_INFINITY;
    for (const deadline of dismissDeadlines.current.values()) {
      nextDeadline = Math.min(nextDeadline, deadline);
    }
    if (!Number.isFinite(nextDeadline)) return;

    const timer = window.setTimeout(() => {
      const expiredIds: string[] = [];
      const currentTime = Date.now();
      for (const [id, deadline] of dismissDeadlines.current) {
        if (deadline <= currentTime) {
          dismissDeadlines.current.delete(id);
          expiredIds.push(id);
        }
      }
      expiredIds.forEach(onDismiss);
    }, Math.max(0, nextDeadline - Date.now()));
    return () => window.clearTimeout(timer);
  }, [dismissedTransferIds, onDismiss, transfers]);

  const visibleTransfers = transfers.filter((task) => !dismissedTransferIds.has(task.id));
  if (!visibleTransfers.length) return <div className="empty-pane top">{t("no-transfer-tasks")}</div>;
  return (
    <div className="transfer-list">
      {visibleTransfers.slice().reverse().map((task) => {
        const operationBusy = busyTransferIds.has(task.id);
        const message = transferDisplayMessage(task);
        const StatusIcon = task.status === "queued" ? Clock3
          : task.status === "running" ? LoaderCircle
            : task.status === "completed" ? CheckCircle2
              : task.status === "cancelled" ? Ban
                : AlertCircle;
        return (
          <div key={task.id} className={`transfer-row status-${task.status}`}>
            <div className="transfer-row-head">
              <strong>{task.protocol}</strong>
              <span className="transfer-status"><StatusIcon size={14} /><span>{transferStatusLabel(task.status)}</span></span>
              <div className="transfer-row-actions">
                {task.status === "queued" || task.status === "running" ? (
                  <button type="button" disabled={operationsLocked || operationBusy} onClick={() => onCancel(task)}>{t("cancel")}</button>
                ) : null}
                {task.status === "failed" || task.status === "cancelled" ? (
                  <button type="button" disabled={operationsLocked || operationBusy} onClick={() => onRetry(task)}>{t("retry")}</button>
                ) : null}
                {task.status === "failed" ? (
                  <button
                    className="transfer-icon-button"
                    type="button"
                    title={t("copy-failure-diagnostics")}
                    aria-label={t("copy-failure-diagnostics")}
                    onClick={() => void navigator.clipboard?.writeText(transferDiagnosticText(task)).catch(() => {})}
                  >
                    <Copy size={14} />
                  </button>
                ) : null}
                {task.status === "completed" || task.status === "failed" || task.status === "cancelled" ? (
                  <button
                    className="transfer-icon-button"
                    type="button"
                    title={task.status === "completed" ? t("dismiss-completed-transfer") : t("hide-transfer-record")}
                    aria-label={task.status === "completed" ? t("dismiss-completed-transfer") : t("hide-transfer-record")}
                    onClick={() => onDismiss(task.id)}
                  >
                    <X size={14} />
                  </button>
                ) : null}
              </div>
            </div>
            <small title={`${task.source} → ${task.destination}`}>{task.source} → {task.destination}</small>
            <small>
              {formatBytes(task.bytesDone)} / {task.bytesTotal ? formatBytes(task.bytesTotal) : t("unknown")}
              {task.averageBytesPerSecond ? ` · ${formatBytes(task.averageBytesPerSecond)}/s` : ""}
              {task.startedAt && task.finishedAt ? ` · ${formatDuration(task.startedAt, task.finishedAt)}` : ""}
              {task.status === "failed" && task.finishedAt ? ` · ${formatEventClock(task.finishedAt)}` : ""}
            </small>
            {message ? <div className="transfer-message" role={task.status === "failed" ? "alert" : undefined} title={message}><AlertCircle size={14} /><span>{message}</span></div> : null}
            <div className="transfer-progress">
              <span style={{ width: `${task.bytesTotal ? Math.min(100, (task.bytesDone / task.bytesTotal) * 100) : task.status === "completed" ? 100 : 0}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

const EMPTY_BUSY_TRANSFER_IDS: ReadonlySet<string> = new Set();
