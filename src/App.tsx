import { t, useLocale, localizeDiagnostic } from "./i18n";
import { setUiAppearance, useUiAppearance } from "./ui-theme";
import UiAppearancePicker from "./UiAppearancePicker";
import PortMateIcon from "./PortMateIcon";
import { requestAppConfirm, requestAppPrompt } from "./app-dialog";
import { useWorkspacePointerDrag, workspacePointerAfter, workspacePointerDropZone } from "./use-workspace-pointer-drag";
import type { WorkspaceDockDropAnchor } from "./use-workspace-pointer-drag";
import { workspaceDockInsertionIndex } from "./workspace-panel-state";
import { lazy, memo, startTransition, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, DragEvent as ReactDragEvent, FormEvent, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, SetStateAction } from "react";
import { emitTo, listen } from "@tauri-apps/api/event";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import {
  Activity,
  ArrowDownToLine,
  ArrowRightLeft,
  Bell,
  Check,
  ChevronDown,
  Clock3,
  Code2,
  Columns2,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileDown,
  FileInput,
  FileText,
  Files,
  Folder,
  Globe,
  Info,
  KeyRound,
  Keyboard,
  LayoutGrid,
  Lock,
  LoaderCircle,
  Maximize2,
  Minimize2,
  Network,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Palette,
  Pencil,
  Play,
  Plus,
  Power,
  Radio,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Search,
  SendHorizontal,
  Settings,
  Shield,
  SlidersHorizontal,
  Square,
  Terminal,
  TextCursorInput,
  Unlock,
  X,
  Zap,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { callBackend, emptyAudit, emptyGrants, emptyHostKeys, emptyLogs, emptySessions, emptyTransfers, invokeBackend, isBackendAvailable } from "./api";
import { waitForChildWindowReady } from "./child-window-launch";
import { formatPortableVaultError } from "./portable-vault-error";
import {
  COMMAND_HISTORY_STORAGE_KEY,
  commandHistoryBySessionLookup,
  commandHistoryEntriesEqual,
  commandHistorySnapshot,
  MAX_COMMAND_HISTORY_LIMIT,
  MAX_COMMAND_HISTORY_RETENTION_DAYS,
  normalizeCommandHistory,
  normalizeCommandHistoryCommand,
  normalizeCommandHistorySessionId,
  normalizePendingCommandHistory,
  queuePendingCommandHistory,
  recordCommandHistory,
} from "./command-history-state";
import type { CommandHistoryEntry, PendingCommandHistoryEntry } from "./command-history-state";
import { recordCommandSubmission } from "./command-submission";
import type { CommandSubmitHandler, CommandSubmissionSource } from "./command-submission";
import { emptyTerminalCommandLineTracker, trackTerminalCommandInput } from "./terminal-command-line-tracker";
import type { TerminalCommandLineTrackerState } from "./terminal-command-line-tracker";
import { mergeTransferBatch, mergeTransfers } from "./transfer-state";
import { addDismissedTransferId } from "./transfer-visibility";
import { hostKeyProfileSnapshotMatches } from "./host-key-profile-state";
import { KeyedRequestGate } from "./keyed-request-gate";
import { MCP_APPROVAL_EVENT, mergeMcpApprovals } from "./mcp-approval-state";
import McpBridgeQuickStart from "./McpBridgeQuickStart";
import { localTerminalTag, matchesLocalTerminal, shellElevationConsentMatches, shellElevationRequested } from "./shell-elevation";
import ShellElevationIndicator from "./ShellElevationIndicator";
import { menuGroupLayout, menuGroups, menuItemDisabled, menuItemIsDanger, menuItemShortcut, menuSectionsForGroup } from "./menu-capabilities";
import type { MenuCapabilityContext, MenuItem } from "./menu-capabilities";
import {
  hasActiveInteractionLayer,
  INTERACTION_LAYER_DISMISS_EVENT,
} from "./modal-interaction-boundary";
import { buildDetachedPanePath, DETACHED_PANE_EVENT, DETACHED_PANE_RESULT_EVENT, DETACHED_PANE_RESULT_MESSAGE_TYPE, normalizeDetachedPaneCommand, normalizeDetachedPaneMessage, SESSION_PROFILE_DELETED_EVENT, SESSION_PROFILE_UPDATED_EVENT } from "./detached-pane-state";
import type { DetachedPaneCommand, DetachedPaneRequest, DetachedPaneResult } from "./detached-pane-state";
import { detachedPaneWindowGeometryKey, placeAndTrackChildWindow } from "./window-geometry";
import { buildWorkspaceWindowPath } from "./workspace-window-route";
import { formatBytes } from "./display-formatters";
import { normalizeProxyConfig } from "./proxy-settings";
import type { ProxyPasswordUpdate } from "./proxy-settings";
import { normalizeQuickCommandLibrary, QUICK_BAR_VISIBLE_STORAGE_KEY, QUICK_COMMAND_STORAGE_KEY, quickCommandDispatch } from "./quick-command-state";
import { startupCredentialsReady } from "./startup-connection-state";
import { BackgroundConnectionQueue } from "./background-connection-queue";
import { reconcileSessionSummaries } from "./session-summary-identity";
import { reconcileSessionEventUpdates } from "./session-event-updates";
import { createSessionLogCacheBudget, removeSessionLogCacheEntry, updateSessionLogCache } from "./session-log-cache";
import type { QuickCommand } from "./quick-command-state";
import LanguageSelector from "./LanguageSelector";
import { normalizeSerialConnectionSettings } from "./serial-connection-settings";
import type { SerialAnalyzerRequest } from "./serial-analyzer-route";
import type { SearchDialogState } from "./SearchDialog";
import { normalizeSessionProfileMetadata } from "./session-settings-state";
import { applyPuttyImportTerminal, createOpenSshImportConnection, createPuttyImportConnection, createSerialConnection, createShellConnection, createShellImportConnection, formatSshTarget } from "./session-profile-helpers";
import { cloneImportedProfile, serializePortMateProfileTransfer } from "./portmate-profile-transfer";
import type { OpenSshImportCandidate } from "./openssh-config-import";
import type { PuttySessionImportCandidate } from "./putty-session-import";
import type { ShellSessionImportCandidate } from "./shell-session-import";
import { sessionConnectionAction, sessionRuntimeHealthDescription, transitionSessionRuntimeStatus } from "./session-runtime-state";
import { createScreenLockMarker, decodeStoredScreenLockMarker, isScreenLockShortcut, normalizeScreenLockTimeoutMinutes, SCREEN_LOCK_STORAGE_KEY, shouldAutoLockScreen } from "./screen-lock-state";
import type { ScreenLockReason } from "./screen-lock-state";
import { normalizeSshConnectionSettings, sshUsesNoneAuthenticationOnly } from "./ssh-connection-settings";
import { sysmonSnapshotForDisplay, useSysmonLivePolling, useSysmonLiveState } from "./sysmon-live-state";
import { defaultSyncInputSettings, formatDirectInput, normalizeSyncInputSettings, resolveSyncInputTargets, SyncInputDispatcher } from "./sync-input-state";
import type { SyncInputCandidate, SyncInputOrigin, SyncInputSettings } from "./sync-input-state";
import { canPipelineTerminalInput, TerminalInputPumpRegistry } from "./terminal-input-pump";
import { TerminalInputStreams } from "./terminal-input-stream";
import type { TerminalInputOrder } from "./terminal-input-stream";
import type { TerminalInputSendOptions } from "./terminal-input-pump";
import { pasteClipboardIntoTerminalView } from "./terminal-clipboard";
import { requestTerminalFreeInput } from "./terminal-free-input";
import { requestTerminalTextExport } from "./terminal-export-event";
import type { TerminalTextExportSource } from "./terminal-export-event";
import {
  chooseTerminalTextExportPath,
  normalizeTerminalExportDirectory,
  terminalTextExportFileName,
  terminalTextExportRequest,
} from "./terminal-export-path";
import type { TerminalBufferAction } from "./terminal-buffer-event";
import type { TerminalSelectionAction } from "./terminal-selection-event";
import { terminalBinaryStringToBytes } from "./terminal-mouse";
import { DEFAULT_TERMINAL_FONT_FAMILY, normalizeTerminalProfileSettings, normalizeTerminalStartupSessionIds } from "./terminal-settings-state";
import { requestTerminalGotoLine } from "./terminal-goto-line-event";
import { terminalKeyModeLabel, useTerminalKeyModeShortcutHint, toggleTerminalInsertNormalMode } from "./terminal-key-mode";
import type { TerminalKeyMode } from "./terminal-key-mode";
import { requestTerminalSearch } from "./terminal-search";
import { normalizeTerminalTheme } from "./terminal-theme";
import { formatTcpConnectionTarget, normalizeTcpConnectionSettings } from "./tcp-connection-settings";
import { DEFAULT_SEND_COUNT, DEFAULT_SEND_INTERVAL_MS, DEFAULT_SEND_LINE_ENDING, MAX_SEND_COUNT, MAX_SEND_INTERVAL_MS, appendSendLineEnding, dispatchPacedSends, normalizeSendCount, normalizeSendInterval, parseHexBytes, resolveSendTargets, sendDraftSnapshotsEqual, shouldConfirmHistorySenderReplace } from "./send-panel-state";
import type { SendDraftSnapshot, SendLineEnding } from "./send-panel-state";
import { defaultWorkspaceKeymap, LEGACY_WORKSPACE_KEYMAP_STORAGE_KEY, normalizeWorkspaceKeymap, resolveWorkspaceHotkeySequence, WORKSPACE_KEY_CHORD_TIMEOUT_MS, WORKSPACE_KEYMAP_STORAGE_KEY } from "./workspace-hotkeys";
import type { WorkspaceKeymap } from "./workspace-hotkeys";
import type { WorkspaceViewContextAction } from "./WorkspaceViewContextMenu";
import { activateWorkspaceDockPanel, activeWorkspaceDockPanel, clampWorkspaceDockSize, defaultWorkspaceDockLayout, defaultWorkspaceDockSizes, defaultWorkspacePanelVisibility, isWorkspaceFocusModeShortcut, LEGACY_WORKSPACE_PANEL_STORAGE_KEY, moveWorkspacePanelToDock, normalizeWorkspaceDockLayout, normalizeWorkspaceDockSizes, normalizeWorkspacePanelVisibility, resolveWorkspacePanelVisibility, setWorkspaceDockSize, setWorkspacePanelVisibility, visibleWorkspaceDockPanels, workspaceDockEffectiveSize, workspaceDockIds, workspaceDockPanelIds, workspaceDockSizeLimits, WORKSPACE_PANEL_STORAGE_KEY } from "./workspace-panel-state";
import type { WorkspaceDockId, WorkspaceDockLayout, WorkspaceDockPanelId, WorkspaceDockSizes, WorkspacePanelId } from "./workspace-panel-state";
import { workspaceSplitDirectionForVisualOrientation, workspaceViewContextCapabilities } from "./workspace-view-context-state";
import { commitWorkspaceViewDetach, commitWorkspaceViewReattach } from "./workspace-detach-state";
import { activateWorkspacePaneSession, activateWorkspacePaneView, addWorkspacePaneSession, canSplitWorkspacePane, clearWorkspaceSessionViewTitles, createWorkspaceNodeId, createWorkspacePane, duplicateWorkspacePaneView, emptyWorkspaceSnapshot, findWorkspacePane, findWorkspacePaneBySession, findWorkspacePaneInDirection, insertWorkspacePaneView, MAX_WORKSPACE_DEPTH, MAX_WORKSPACE_GROUP_TABS, MAX_WORKSPACE_PANES, MAX_WORKSPACE_SPLIT_RATIO, mergeWorkspacePaneGroups, MIN_WORKSPACE_SPLIT_RATIO, moveWorkspacePaneView, moveWorkspacePaneViewToNewGroup, reconcileWorkspaceSnapshot, removeWorkspacePane, removeWorkspacePaneView, resetWorkspaceTerminalKeyModes, resolveStartupSessionIds, sanitizeWorkspaceSnapshot, setWorkspacePaneViewColor, setWorkspacePaneViewKeyMode, splitWorkspacePane, splitWorkspacePaneViewToGroup, swapWorkspacePanes, updateWorkspaceSplitRatio, workspacePaneActiveView, workspacePaneLeaves, workspacePaneViewAtOffset } from "./workspace-state";
import type { StartupMode, WorkspaceNode, WorkspacePaneDirection, WorkspacePaneNode, WorkspaceSnapshot, WorkspaceSplitDirection, WorkspaceSplitNode, WorkspaceSplitPlacement, WorkspaceView } from "./workspace-state";
import type { AuditRecord, CommandHistorySnapshot, ConnectionConfig, DeleteSessionProfileResponse, ExportTerminalTextResult, HostKeyPolicy, HostKeyScanResult, HostKeyStore, McpApprovalRequest, McpGrant, OneKeySummary, SessionEvent, SessionProfile, ShellConnection, SessionStatus, SessionSummary, TransferTask, TriggerEffect, TrustedHostKey } from "./types";
import { sshOneKeysForSession } from "./one-key-login-state";
import type { ConnectionCredentials, CredentialPromptState } from "./CredentialDialog";
import { stageConnectionCredentials } from "./session-credential-state";
import type { OneKeyPromptField } from "./one-key-completion-state";
import { deleteSessionProfileFromClientState } from "./session-profile-delete-state";
import type { SessionContextAction, TerminalContextAction } from "./ContextMenus";

const LazyTerminalCanvas = lazy(() => import("./TerminalCanvas"));
const LazyQuickCommandDialog = lazy(() => import("./QuickCommandDialog"));
const LazyCustomScriptDialog = lazy(() => import("./CustomScriptDialog"));
const LazyOneKeyDialog = lazy(() => import("./OneKeyDialog"));
const LazySearchDialog = lazy(() => import("./SearchDialog"));
const LazyTmuxDialog = lazy(() => import("./TmuxDialog"));
const LazyMcpDialog = lazy(() => import("./McpDialog"));
const LazyMcpApprovalDialog = lazy(() => import("./McpApprovalDialog"));
const LazyCredentialDialog = lazy(() => import("./CredentialDialog"));
const LazyNoticeDialog = lazy(() => import("./NoticeDialog"));
const LazyAboutDialog = lazy(() => import("./AboutDialog"));
const LazyUpdateDialog = lazy(() => import("./UpdateDialog"));
const LazyEasyTierDialog = lazy(() => import("./EasyTierDialog"));
const LazySessionContextMenu = lazy(() => import("./ContextMenus").then(({ SessionContextMenu }) => ({ default: SessionContextMenu })));
const LazyTerminalContextMenu = lazy(() => import("./ContextMenus").then(({ TerminalContextMenu }) => ({ default: TerminalContextMenu })));
const LazySessionExplorerPanel = lazy(() => import("./WorkspaceUtilityPanels").then(({ SessionExplorerPanel }) => ({ default: SessionExplorerPanel })));
const LazyCommandHistoryList = lazy(() => import("./WorkspaceUtilityPanels").then(({ CommandHistoryList }) => ({ default: CommandHistoryList })));
const LazyWorkspaceViewContextMenu = lazy(() => import("./WorkspaceViewContextMenu"));
const LazyWorkspaceViewRenameDialog = lazy(() => import("./WorkspaceViewRenameDialog"));
const LazyTransferDialog = lazy(() => import("./TransferDialog"));
const LazyTunnelDialog = lazy(() => import("./TunnelDialog"));
const LazySysmonDialog = lazy(() => import("./SysmonDialog"));
const LazySysmonSidebar = lazy(() => import("./SysmonSidebar"));
const LazyLogManagerDialog = lazy(() => import("./LogManagerDialog"));
const LazyKeyManagerDialog = lazy(() => import("./KeyManagerDialog"));
const LazyTerminalSettingsDialog = lazy(() => import("./TerminalSettingsDialog"));
const LazySessionSettingsDialog = lazy(() => import("./SessionSettingsDialog"));
const LazySessionImportDialog = lazy(() => import("./SessionImportDialog"));
const LazyFileManagerPanel = lazy(() => import("./FileManagerPanel"));

const WORKSPACE_STORAGE_KEY = "portmate.workspace.v1";
const WORKSPACE_WINDOW_WIDTH = 1280;
const WORKSPACE_WINDOW_HEIGHT = 820;
const WORKSPACE_WINDOW_MIN_WIDTH = 1100;
const WORKSPACE_WINDOW_MIN_HEIGHT = 720;
const MAX_CLOSED_WORKSPACE_VIEWS = 32;
const CLOSED_WORKSPACE_VIEWS_STORAGE_KEY = "portmate.closedWorkspaceViews.v1";
const MAX_PENDING_SESSION_EVENT_UPDATES = 8_192;
const MAX_RESOLVED_MCP_APPROVAL_IDS = 256;
const COMMAND_HISTORY_UPDATED_EVENT = "portmate-command-history-updated";
type PendingCommandHistoryClear = { latestSnapshot?: CommandHistorySnapshot };
type StartupHydrationDomain = "transfers" | "audit" | "grants" | "host-keys" | "one-keys" | "serial-ports";
const workspaceUtilityIcons = { Folder, Search, X };
const workspaceDockPanelMeta: Record<WorkspaceDockPanelId, { label: string; icon: LucideIcon }> = {
  explorer: { label: "explorer", icon: Folder },
  fileManager: { label: "file-manager", icon: Files },
  history: { label: "command-history", icon: Clock3 },
  sysmon: { label: "sysmon", icon: Activity },
  sender: { label: "send", icon: SendHorizontal },
};
const workspaceDockMeta: Record<WorkspaceDockId, { label: string; icon: LucideIcon }> = {
  left: { label: "left", icon: PanelLeft },
  right: { label: "right", icon: PanelRight },
  bottom: { label: "bottom", icon: PanelBottom },
};

const workspacePanelMenuItems: Partial<Record<string, WorkspacePanelId>> = {
  explorer: "explorer",
  "file-manager": "fileManager",
  "command-history": "history",
  "sysmon-sidebar": "sysmon",
  send: "sender",
  "status-bar": "statusBar",
};

const menuItemIcons: Record<MenuItem, LucideIcon> = {
  "new-session": Plus,
  "local-terminal": Terminal,
  "elevated-local-terminal": Shield,
  "import-sessions": FileInput,
  "duplicate-session": Copy,
  "start-session": Play,
  "reconnect-session": RefreshCw,
  "close-session-2": Power,
  "session-settings": Settings,
  find: Search,
  "go-to-line": ArrowDownToLine,
  "block-selection": LayoutGrid,
  "insert-mode": TextCursorInput,
  "normal-mode": Keyboard,
  "local-mode": Terminal,
  "local-editing": Pencil,
  "synchronized-input": Radio,
  "free-input": FileText,
  "export-terminal-text": Download,
  "export-terminal-text-to": FileDown,
  "export-selected-text": Copy,
  "new-workspace-window": ExternalLink,
  explorer: Folder,
  "file-manager": Files,
  "command-history": Clock3,
  "sysmon-sidebar": Activity,
  send: SendHorizontal,
  "quick-bar": Zap,
  "status-bar": PanelBottom,
  "focus-mode": Maximize2,
  "lock-screen": Lock,
  "restore-layout": RotateCcw,
  "transfer-tasks": ArrowRightLeft,
  "port-forwarding": Network,
  "easytier-network": Globe,
  tmux: Columns2,
  "serial-analyzer": Cpu,
  sysmon: Activity,
  "one-keys": KeyRound,
  "quick-commands": Zap,
  "custom-scripts": Code2,
  triggers: Bell,
  "mcp-bridge": Radio,
  "terminal-settings": Settings,
  "key-manager": Lock,
  "log-manager": ScrollText,
  "check-for-updates": RefreshCw,
  "about-portmate": Info,
};

function rememberResolvedMcpApproval(resolved: Set<string>, approvalId: string) {
  resolved.add(approvalId);
  while (resolved.size > MAX_RESOLVED_MCP_APPROVAL_IDS) {
    const oldest = resolved.values().next().value;
    if (!oldest) break;
    resolved.delete(oldest);
  }
}

const terminalKeyModeMenuItems: Partial<Record<string, TerminalKeyMode>> = {
  "insert-mode": "remote",
  "local-mode": "local",
  "local-editing": "normal",
  "normal-mode": "command",
};

type SettingsDialog = "terminal" | "session" | null;
type SessionSettingsMode = "create" | "edit";
type UtilityDialog = "transfer" | "tunnel" | "easytier" | "tmux" | "sysmon" | "search" | "logs" | "keys" | "mcp" | "about" | "updates" | "one-keys" | "quick-commands" | "custom-scripts" | "session-import" | null;
type ConnectionInteraction = "interactive" | "silent";
type TerminalPrefs = ReturnType<typeof createTerminalPrefs>;
type NoticeState = { title: string; message: string; link?: string; diagnostic?: boolean } | null;
type WorkspaceGroupMoveRequest = { paneId: string; mode: "view" | "group" } | null;
type WorkspaceViewRenameRequest = { paneId: string; viewId: string; sessionId: string; value: string; sessionName: string; expectedProfile: SessionProfile } | null;
type WorkspaceViewContextMenuState = { x: number; y: number; paneId: string; viewId: string } | null;
type ClosedWorkspaceView = { view: WorkspaceView; paneId: string; index: number };
type CurrentWorkspaceTarget = { pane: WorkspacePaneNode; view: WorkspaceView; session: SessionSummary };
type ScreenLockState = {
  reason: ScreenLockReason;
  lockedAt: number;
  mode: "preparing" | "vault" | "confirm" | "error";
  restoreVaultLocked: boolean | null;
  repairMarker: boolean;
  message: string;
} | null;
type HostKeyDecisionValue = "trust-once" | "append-to-profile" | "append-to-project" | "replace-for-profile";
type PortableVaultStatus = {
  exists: boolean;
  unlocked: boolean;
  path: string;
};
type HostKeyPromptState = {
  profile: SessionProfile;
  message: string;
  scan: HostKeyScanResult | null;
  scanError: string | null;
  busy: boolean;
};
type SendMode = "text" | "hex";
type SendTarget = "active" | "panes" | "connected";
type ContextMenuState = {
  kind: "session";
  x: number;
  y: number;
  sessionId: string | null;
  orderedIds?: readonly string[];
} | {
  kind: "terminal";
  x: number;
  y: number;
  paneId: string;
  viewId: string;
  sessionId: string;
  alternate: boolean;
  hasSelection: boolean;
} | null;
const tabColorChoices = [
  { label: "dark-cyan", value: "#008B8B" },
  { label: "deep-pink", value: "#FF1493" },
  { label: "forest-green", value: "#228B22" },
  { label: "goldenrod", value: "#DAA520" },
  { label: "indian-red", value: "#CD5C5C" },
  { label: "orchid", value: "#BA55D3" },
  { label: "slate-blue", value: "#7B68EE" },
  { label: "olive", value: "#808000" },
  { label: "red", value: "#FF0000" },
  { label: "royal-blue", value: "#4169E1" },
  { label: "steel-blue", value: "#4682B4" },
  { label: "teal", value: "#008080" },
];

/**
 * Keep high-frequency terminal callbacks referentially stable while always
 * dispatching to the latest App closure. This lets the terminal workspace be
 * memoized without freezing settings or workspace state in an old closure.
 */
function useStableEvent<T extends (...args: never[]) => unknown>(handler: T): T {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;
  return useCallback(((...args: Parameters<T>) => handlerRef.current(...args)) as T, []);
}

export default function App({ workspaceWindowId }: { workspaceWindowId?: string }) {
  useLocale();
  const workspaceStorageKey = workspaceWindowId ? null : WORKSPACE_STORAGE_KEY;
  const workspacePanelStorageKey = workspaceWindowId ? null : WORKSPACE_PANEL_STORAGE_KEY;
  const ownerWindowId = workspaceWindowId ?? "main";
  const [initialWorkspace] = useState(() => loadWorkspaceSnapshot(workspaceStorageKey));
  const [terminalPrefs, setTerminalPrefs] = useState(loadTerminalPrefs);
  const [screenLock, setScreenLock] = useState<ScreenLockState>(() => loadInitialScreenLockState(terminalPrefs.requireMasterPassword));
  const [sessions, setSessionsState] = useState<SessionSummary[]>(emptySessions);
  const sessionsRef = useRef<SessionSummary[]>(sessions);
  const [logs, setLogsState] = useState<Record<string, SessionEvent[]>>(emptyLogs);
  const sessionLogCacheBudgetRef = useRef(createSessionLogCacheBudget());
  const pendingSessionEventUpdatesRef = useRef(new Map<string, SessionEvent>());
  const sessionEventUpdateFrameRef = useRef<number | null>(null);
  const sessionEventUpdateTimerRef = useRef<number | null>(null);
  const [transfers, setTransfers] = useState<TransferTask[]>(emptyTransfers);
  const [dismissedTransferIds, setDismissedTransferIds] = useState<ReadonlySet<string>>(() => new Set());
  const [audit, setAudit] = useState<AuditRecord[]>(emptyAudit);
  const [grants, setGrants] = useState<McpGrant[]>(emptyGrants);
  const [mcpApprovals, setMcpApprovals] = useState<McpApprovalRequest[]>([]);
  const [hostKeys, setHostKeys] = useState<HostKeyStore>(emptyHostKeys);
  const [oneKeys, setOneKeys] = useState<OneKeySummary[]>([]);
  const [portableVaultStatus, setPortableVaultStatus] = useState<PortableVaultStatus | null>(null);
  const [portableVaultStatusReady, setPortableVaultStatusReady] = useState(false);
  const sessionRefreshRetryRef = useRef<number | null>(null);
  const [serialPorts, setSerialPorts] = useState<string[]>([]);
  const serialPortsRef = useRef(serialPorts);
  serialPortsRef.current = serialPorts;
  const [serialControlBusyIds, setSerialControlBusyIds] = useState<Set<string>>(() => new Set());
  const [profileShortcutBusyIds, setProfileShortcutBusyIds] = useState<Set<string>>(() => new Set());
  const [terminalExportBusyViewIds, setTerminalExportBusyViewIds] = useState<Set<string>>(() => new Set());
  const [detachingWorkspaceViewIds, setDetachingWorkspaceViewIds] = useState<Set<string>>(() => new Set());
  const [disconnectingSessionIds, setDisconnectingSessionIds] = useState<Set<string>>(() => new Set());
  const [activeId, setActiveIdState] = useState(initialWorkspace.activeId);
  const activeIdRef = useRef(activeId);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [dialog, setDialog] = useState<SettingsDialog>(null);
  const [terminalSettingsInitialPage, setTerminalSettingsInitialPage] = useState("application");
  const [utilityDialog, setUtilityDialog] = useState<UtilityDialog>(null);
  const [mcpInitialTab, setMcpInitialTab] = useState<"grants" | "http">("grants");
  const uiAppearance = useUiAppearance();
  const [keyManagerCredentialOperationToken, setKeyManagerCredentialOperationToken] = useState<number | null>(null);
  const [keyManagerCredentialSyncRevision, setKeyManagerCredentialSyncRevision] = useState(0);
  const [searchDialog, setSearchDialog] = useState<SearchDialogState>({ mode: "sessions", query: "" });
  const [draft, setDraft] = useState<SessionProfile>(() => createSessionDraft());
  const draftExpectedProfileRef = useRef<SessionProfile | null>(null);
  const [sendText, setSendText] = useState("");
  const [sendTextForceLtr, setSendTextForceLtr] = useState(false);
  const [pendingSenderFocusToken, setPendingSenderFocusToken] = useState(0);
  const sendTextareaRef = useRef<HTMLTextAreaElement>(null);
  const loadingHistoryIntoSenderRef = useRef(false);
  const [sendMode, setSendMode] = useState<SendMode>("text");
  const [sendLineEnding, setSendLineEnding] = useState<SendLineEnding>(DEFAULT_SEND_LINE_ENDING);
  const [sendCount, setSendCount] = useState(DEFAULT_SEND_COUNT);
  const [sendIntervalMs, setSendIntervalMs] = useState(DEFAULT_SEND_INTERVAL_MS);
  const [sendTarget, setSendTarget] = useState<SendTarget>("active");
  const [sendAdvancedOpen, setSendAdvancedOpen] = useState(false);
  const [sendBusy, setSendBusy] = useState(false);
  const sendDraftSnapshotRef = useRef<SendDraftSnapshot>({
    text: sendText,
    mode: sendMode,
    target: sendTarget,
    count: sendCount,
    intervalMs: sendIntervalMs,
    lineEnding: sendLineEnding,
  });
  sendDraftSnapshotRef.current = {
    text: sendText,
    mode: sendMode,
    target: sendTarget,
    count: sendCount,
    intervalMs: sendIntervalMs,
    lineEnding: sendLineEnding,
  };
  const [syncInput, setSyncInput] = useState(false);
  const [syncInputSettings, setSyncInputSettings] = useState<SyncInputSettings>(() => (
    normalizeSyncInputSettings(loadLocalValue<unknown>("portmate.syncInputSettings", defaultSyncInputSettings))
  ));
  const commandHistoryPolicy = useMemo(
    () => ({
      limit: normalizeCommandHistoryInteger(terminalPrefs.historyLimit, 1, MAX_COMMAND_HISTORY_LIMIT, MAX_COMMAND_HISTORY_LIMIT),
      retentionDays: normalizeCommandHistoryInteger(terminalPrefs.historyRetentionDays, 0, MAX_COMMAND_HISTORY_RETENTION_DAYS, 30),
    }),
    [terminalPrefs.historyLimit, terminalPrefs.historyRetentionDays],
  );
  const [commandHistoryEntries, setCommandHistoryEntries] = useState<CommandHistoryEntry[]>([]);
  const [commandHistoryReady, setCommandHistoryReady] = useState(false);
  const commandHistoryEntriesRef = useRef<CommandHistoryEntry[]>([]);
  const commandHistoryRevisionRef = useRef(0);
  const commandHistoryInitializationFinishedRef = useRef(false);
  const commandHistoryBackendReadyRef = useRef(false);
  const commandHistoryClearRef = useRef<PendingCommandHistoryClear | null>(null);
  const [commandHistoryClearFailed, setCommandHistoryClearFailed] = useState(false);
  const historyRecallRequestRef = useRef(0);
  const commandHistoryOperationRef = useRef<Promise<void>>(Promise.resolve());
  const pendingCommandHistoryRef = useRef<PendingCommandHistoryEntry[]>([]);
  const commandHistoryPolicyRef = useRef(commandHistoryPolicy);
  const commandHistoryEnabledRef = useRef(terminalPrefs.historyEnabled);
  const commandHistoryPersistedSettingsRef = useRef<{ enabled: boolean; limit: number; retentionDays: number } | null>(null);
  commandHistoryPolicyRef.current = commandHistoryPolicy;
  commandHistoryEnabledRef.current = terminalPrefs.historyEnabled;
  const commandHistorySessionIds = useMemo(
    () => sessions.map((session) => session.profile.id),
    [sessions],
  );
  const commandHistoryBySession = useMemo(
    () => commandHistoryBySessionLookup(commandHistoryEntries, commandHistorySessionIds),
    [commandHistoryEntries, commandHistorySessionIds],
  );
  const [quickCommands, setQuickCommands] = useState<QuickCommand[]>(() => (
    normalizeQuickCommandLibrary(loadLocalValue<unknown>(QUICK_COMMAND_STORAGE_KEY, null)).items
  ));
  const [quickBarVisible, setQuickBarVisible] = useState(() => (
    loadLocalValue<unknown>(QUICK_BAR_VISIBLE_STORAGE_KEY, false) === true
  ));
  const [workspacePanels, setWorkspacePanels] = useState(() => {
    const stored = workspacePanelStorageKey
      ? loadLocalValue<unknown>(
        workspacePanelStorageKey,
        loadLocalValue<unknown>(LEGACY_WORKSPACE_PANEL_STORAGE_KEY, null),
      )
      : null;
    return normalizeWorkspacePanelVisibility(stored);
  });
  const [workspaceDockLayout, setWorkspaceDockLayout] = useState<WorkspaceDockLayout>(() => (
    normalizeWorkspaceDockLayout(workspacePanelStorageKey ? loadLocalValue<unknown>(workspacePanelStorageKey, null) : null)
  ));
  const workspaceDockLayoutRef = useRef<WorkspaceDockLayout>(workspaceDockLayout);
  workspaceDockLayoutRef.current = workspaceDockLayout;
  const [workspaceDockSizes, setWorkspaceDockSizes] = useState<WorkspaceDockSizes>(() => (
    normalizeWorkspaceDockSizes(workspacePanelStorageKey ? loadLocalValue<unknown>(workspacePanelStorageKey, null) : null)
  ));
  const [draggedWorkspacePanel, setDraggedWorkspacePanel] = useState<WorkspaceDockPanelId | null>(null);
  const [mobileDockDrawer, setMobileDockDrawer] = useState<WorkspaceDockId | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [notice, setNotice] = useState<NoticeState>(null);
  const [hostKeyPrompt, setHostKeyPromptState] = useState<HostKeyPromptState | null>(null);
  const hostKeyPromptRef = useRef<HostKeyPromptState | null>(hostKeyPrompt);
  const [sessionSettingsSection, setSessionSettingsSection] = useState("session");
  const [sessionSettingsMode, setSessionSettingsMode] = useState<SessionSettingsMode>("create");
  const [credentialPrompt, setCredentialPrompt] = useState<CredentialPromptState | null>(null);
  const [workspaceRoot, setWorkspaceRootState] = useState<WorkspaceNode | null>(initialWorkspace.root);
  const workspaceRootRef = useRef<WorkspaceNode | null>(workspaceRoot);
  const [activePaneId, setActivePaneIdState] = useState(initialWorkspace.activePaneId);
  const activePaneIdRef = useRef(activePaneId);
  const [zoomedPaneId, setZoomedPaneId] = useState("");
  const [workspaceGroupMove, setWorkspaceGroupMove] = useState<WorkspaceGroupMoveRequest>(null);
  const [workspaceViewRename, setWorkspaceViewRename] = useState<WorkspaceViewRenameRequest>(null);
  const [workspaceViewContextMenu, setWorkspaceViewContextMenu] = useState<WorkspaceViewContextMenuState>(null);
  const [closedWorkspaceViews, setClosedWorkspaceViewsState] = useState<ClosedWorkspaceView[]>(() => (
    workspaceStorageKey ? loadClosedWorkspaceViews() : []
  ));
  const closedWorkspaceViewsRef = useRef<ClosedWorkspaceView[]>(closedWorkspaceViews);
  const [workspaceKeymap, setWorkspaceKeymap] = useState<WorkspaceKeymap>(() => (
    normalizeWorkspaceKeymap(loadLocalValue<unknown>(
      WORKSPACE_KEYMAP_STORAGE_KEY,
      loadLocalValue<unknown>(LEGACY_WORKSPACE_KEYMAP_STORAGE_KEY, defaultWorkspaceKeymap),
    ))
  ));
  const [blockSelection, setBlockSelection] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState>(null);
  const [tabColors, setTabColorsState] = useState<Record<string, string>>(initialWorkspace.tabColors);
  const tabColorsRef = useRef(tabColors);
  const credentialResolverRef = useRef<{
    requestId: number;
    sessionId: string;
    resolve: (credentials: ConnectionCredentials | null) => void;
  } | null>(null);
  const credentialQueueRef = useRef<Array<{
    profile: SessionProfile;
    resolve: (credentials: ConnectionCredentials | null) => void;
  }>>([]);
  const credentialRequestIdRef = useRef(0);
  const startupAppliedRef = useRef(false);
  const pendingStartupRef = useRef<Set<string> | null>(null);
  const startupConnectionsRef = useRef<BackgroundConnectionQueue | null>(null);
  useEffect(() => {
    startupConnectionsRef.current = new BackgroundConnectionQueue(4);
    return () => { startupConnectionsRef.current?.dispose(); startupConnectionsRef.current = null; };
  }, []);
  useEffect(() => {
    window.addEventListener("pagehide", flushLocalSessionSummaries);
    return () => { window.removeEventListener("pagehide", flushLocalSessionSummaries); flushLocalSessionSummaries(); };
  }, []);
  const syncInputDispatcherRef = useRef(new SyncInputDispatcher());
  const directInputPumpRef = useRef<TerminalInputPumpRegistry | null>(null);
  const terminalInputStreamsRef = useRef(new TerminalInputStreams(invokeBackend));
  const syncInputRef = useRef(false);
  const syncInputSettingsRef = useRef(syncInputSettings);
  const syncInputCandidatesRef = useRef<SyncInputCandidate[]>([]);
  if (!directInputPumpRef.current) {
    directInputPumpRef.current = new TerminalInputPumpRegistry((targetSessionId, text, origin, options) => {
      const inputEpoch = captureTerminalInputEpoch(targetSessionId);
      return inputEpoch === null
        ? Promise.resolve()
        : sendTerminalInput(targetSessionId, text, origin, inputEpoch, options);
    }, { orderedPipeline: true, onReset: (sessionId) => terminalInputStreamsRef.current.reset(sessionId) });
  }
  const terminalInputEpochsRef = useRef(new Map<string, number>());
  const deletedTerminalInputSessionsRef = useRef(new Set<string>());
  const logSignatureRef = useRef<Record<string, string>>({});
  const activeLogRefreshGateRef = useRef(new KeyedRequestGate<string>());
  const sessionsSignatureRef = useRef("");
  const sessionSummaryRefreshGateRef = useRef(new KeyedRequestGate<"summaries">());
  const connectionAttemptGateRef = useRef(new KeyedRequestGate<string>());
  const connectionCloseGateRef = useRef(new KeyedRequestGate<string>());
  const startupHydrationGateRef = useRef(new KeyedRequestGate<StartupHydrationDomain>());
  const grantMutationGateRef = useRef(new KeyedRequestGate<"grants">());
  const hostKeyMutationGateRef = useRef(new KeyedRequestGate<"host-keys">());
  const hostKeyPromptOperationGateRef = useRef(new KeyedRequestGate<"scan" | "decision">());
  const keyManagerCredentialOperationGateRef = useRef(new KeyedRequestGate<"credentials">());
  const keyManagerProfileMutationGateRef = useRef(new KeyedRequestGate<string>());
  const sessionSettingsProfileMutationGateRef = useRef(new KeyedRequestGate<string>());
  const profileShortcutOperationGateRef = useRef(new KeyedRequestGate<string>());
  const oneKeyMutationGateRef = useRef(new KeyedRequestGate<"one-keys">());
  const serialControlOperationGateRef = useRef(new KeyedRequestGate<string>());
  const sendOperationGateRef = useRef(new KeyedRequestGate<"send">());
  const sendCancellationRef = useRef<AbortController | null>(null);
  const sendTargetsRef = useRef<ReadonlySet<string>>(new Set());
  useEffect(() => () => {
    sendOperationGateRef.current.invalidateAll();
    sendCancellationRef.current?.abort();
  }, []);
  useEffect(() => {
    if (sessions.some((session) => sendTargetsRef.current.has(session.profile.id)
      && session.runtime.status !== "connected")) sendCancellationRef.current?.abort();
  }, [sessions]);
  const terminalExportOperationGateRef = useRef(new KeyedRequestGate<string>());
  const detachedWindowOperationGateRef = useRef(new KeyedRequestGate<string>());
  const serialAnalyzerWindowOperationGateRef = useRef(new KeyedRequestGate<string>());
  const pendingProfileDeletionRef = useRef(new Map<string, { token: number; profileName: string }>());
  const resolvedMcpApprovalsRef = useRef(new Set<string>());
  const pendingMcpApprovalsRef = useRef(new Set<string>());
  const screenLockOperationGateRef = useRef(new KeyedRequestGate<"prepare" | "unlock">());
  const detachedCommandHandlerRef = useRef<(command: DetachedPaneCommand) => DetachedPaneResult | null>(() => null);
  const profileUpdateHandlerRef = useRef<(summary: SessionSummary) => void>(() => {});
  const profileDeleteHandlerRef = useRef<(payload: DeleteSessionProfileResponse | string) => void>(() => {});
  const screenLockRef = useRef<ScreenLockState>(screenLock);
  const restoredScreenLockPreparedRef = useRef(false);

  const refreshSerialPorts = useCallback(async (): Promise<string[]> => {
    if (!isBackendAvailable()) return serialPortsRef.current;
    const gate = startupHydrationGateRef.current;
    const token = gate.replace("serial-ports");
    try {
      const next = await invokeBackend<string[]>("list_serial_ports", {});
      if (gate.isCurrent("serial-ports", token)) {
        setSerialPorts(next);
      }
      return next;
    } finally {
      gate.finish("serial-ports", token);
    }
  }, []);

  const active = sessions.find((session) => session.profile.id === activeId);
  const activeMcpApproval = mcpApprovals[0];
  const approvalSessionName = sessions.find((session) => session.profile.id === activeMcpApproval?.sessionId)?.profile.name ?? activeMcpApproval?.sessionId ?? "";
  const activeWorkspacePane = findWorkspacePane(workspaceRoot, activePaneId);
  const activeWorkspaceView = activeWorkspacePane ? workspacePaneActiveView(activeWorkspacePane) : undefined;
  const activeTerminalKeyMode = activeWorkspaceView?.keyMode ?? "remote";
  const keyModeShortcutHint = useTerminalKeyModeShortcutHint(active?.profile.connection.kind === "serial", activeWorkspaceView?.id);
  const workspaceContextPane = workspaceViewContextMenu
    ? findWorkspacePane(workspaceRoot, workspaceViewContextMenu.paneId)
    : undefined;
  const workspaceContextView = workspaceContextPane?.views.find((view) => view.id === workspaceViewContextMenu?.viewId);
  const workspaceContextSession = sessions.find((session) => session.profile.id === workspaceContextView?.sessionId);
  const workspacePanes = workspacePaneLeaves(workspaceRoot);
  const workspaceContextCapabilities = workspaceViewContextCapabilities(
    workspaceContextPane,
    workspaceContextView?.id,
    workspacePanes.length,
    workspacePanes.reduce((count, pane) => count + pane.views.length, 0),
    closedWorkspaceViews.some((closed) => sessions.some((session) => session.profile.id === closed.view.sessionId)),
    workspacePanes.length < MAX_WORKSPACE_PANES
      && canSplitWorkspacePane(workspaceRoot, workspaceContextPane?.id ?? ""),
  );
  const workspaceContextCanMerge = Boolean(workspaceContextPane && workspacePanes.some((pane) => (
    pane.id !== workspaceContextPane.id
      && pane.views.length + workspaceContextPane.views.length <= MAX_WORKSPACE_GROUP_TABS
  )));
  const workspaceContextCanSwap: Record<WorkspacePaneDirection, boolean> = {
    up: Boolean(workspaceContextPane && findWorkspacePaneInDirection(workspaceRoot, workspaceContextPane.id, "up")),
    down: Boolean(workspaceContextPane && findWorkspacePaneInDirection(workspaceRoot, workspaceContextPane.id, "down")),
    left: Boolean(workspaceContextPane && findWorkspacePaneInDirection(workspaceRoot, workspaceContextPane.id, "left")),
    right: Boolean(workspaceContextPane && findWorkspacePaneInDirection(workspaceRoot, workspaceContextPane.id, "right")),
  };
  const activeStatus = active?.runtime.status;
  const menuCapabilityContext: MenuCapabilityContext = {
    hasActiveSession: Boolean(active),
    hasActiveView: Boolean(activeWorkspaceView),
    hasSelection: Boolean(activeWorkspaceView) && workspacePaneHasTerminalSelection(activePaneId),
    activeKind: active?.profile.connection.kind ?? active?.profile.kind ?? null,
    activeStatus: active?.runtime.status ?? null,
    terminalExportBusy: terminalExportBusyViewIds.has(activeWorkspaceView?.id ?? ""),
  };
  syncInputRef.current = syncInput;
  screenLockRef.current = screenLock;
  sessionsRef.current = sessions;
  activeIdRef.current = activeId;
  tabColorsRef.current = tabColors;
  workspaceRootRef.current = workspaceRoot;
  activePaneIdRef.current = activePaneId;
  closedWorkspaceViewsRef.current = closedWorkspaceViews;
  hostKeyPromptRef.current = hostKeyPrompt;
  detachedCommandHandlerRef.current = (command) => {
    if (command.action === "lock-screen") {
      lockScreen("manual");
    } else if (command.action === "connect") {
      void connectSession(command.sessionId, undefined, false);
    } else if (command.action === "disconnect") {
      void disconnectSession(command.sessionId, false);
    } else {
      return reattachDetachedPane(command);
    }
    return null;
  };

  // The terminal tree is intentionally memoized. These stable adapters keep
  // event handlers current without forcing every pane to rerender when an
  // unrelated dialog, transfer, or audit state changes.
  const terminalPaneOnInput = useStableEvent(routeTerminalInput);
  const syncCommandTrackersRef = useRef(new Map<string, TerminalCommandLineTrackerState>());
  const terminalPaneOnCommandSubmit = useStableEvent((sessionId: string, command: string, source: CommandSubmissionSource) => {
    rememberCommand(command, sessionId, source);
  });
  const terminalPaneOnOneKeyCompletion = useStableEvent(completeOneKeyPrompt);
  const terminalPaneOnKeyModeChange = useStableEvent((paneId: string, viewId: string, mode: TerminalKeyMode) => {
    setActiveWorkspaceViewKeyMode(mode, paneId, viewId);
  });
  const terminalPaneOnConnect = useStableEvent((sessionId: string) => { void connectSession(sessionId); });
  const terminalPaneOnDisconnect = useStableEvent((sessionId: string) => { void disconnectSession(sessionId); });
  const terminalPaneOnSetSerialLine = useStableEvent((sessionId: string, line: "dtr" | "rts", value: boolean) => { void setSerialLine(sessionId, line, value); });
  const terminalPaneOnSendSerialBreak = useStableEvent((sessionId: string) => { void sendSerialBreak(sessionId); });
  const terminalPaneOnActivate = useStableEvent(activateWorkspacePane);
  const terminalPaneOnCloseView = useStableEvent(closeWorkspaceViews);
  const terminalPaneOnRenameView = useStableEvent((paneId: string, viewId?: string) => openWorkspaceViewRename(paneId, viewId));
  const terminalPaneOnOpenViewContextMenu = useStableEvent(openWorkspaceViewContextMenu);
  const terminalPaneOnMoveViewDrop = useStableEvent(moveWorkspaceViewToIndex);
  const terminalPaneOnSplitViewDrop = useStableEvent(splitWorkspaceViewFromDrop);
  const terminalPaneOnSplitRatioChange = useStableEvent((splitId: string, ratio: number) => {
    setWorkspaceRoot((current) => updateWorkspaceSplitRatio(current, splitId, ratio));
  });
  // The Stronghold manager can contain many profile identities. Keep its
  // callback props stable so terminal byte/history events do not rerender the
  // whole manager while its dialog is open.
  const keyManagerOnHostKeyMutationStart = useStableEvent(beginHostKeyMutation);
  const keyManagerOnChange = useStableEvent(commitHostKeyMutation);
  const keyManagerOnHostKeyMutationFinish = useStableEvent(finishHostKeyMutation);
  const keyManagerOnProfileMutationStart = useStableEvent(beginKeyManagerProfileMutation);
  const keyManagerOnProfileChange = useStableEvent(commitKeyManagerProfileMutation);
  const keyManagerOnProfileMutationCurrent = useStableEvent(isKeyManagerProfileMutationCurrent);
  const keyManagerOnProfileMutationFinish = useStableEvent(finishKeyManagerProfileMutation);
  const keyManagerOnCredentialOperationStart = useStableEvent(beginKeyManagerCredentialOperation);
  const keyManagerOnCredentialOperationFinish = useStableEvent(finishKeyManagerCredentialOperation);
  const keyManagerOnClose = useStableEvent(() => setUtilityDialog(null));
  // Terminal event/history updates rerender App frequently. Keep the Bridge
  // dialog's props stable so unrelated terminal output does not rerender it.
  const mcpOnGrantMutationStart = useStableEvent(beginGrantMutation);
  const mcpOnGrantChange = useStableEvent(commitGrantMutation);
  const mcpOnGrantMutationFinish = useStableEvent(finishGrantMutation);
  const mcpOnAuditChange = useStableEvent(updateAudit);
  const mcpOnClose = useStableEvent(() => {
    setUtilityDialog(null);
    setMcpInitialTab("grants");
  });
  useWorkspacePointerDrag({
    onDockDragChange: setDraggedWorkspacePanel,
    onDockDrop: moveWorkspacePanelAtAnchor,
    onViewDrop: terminalPaneOnMoveViewDrop,
    onSplitDrop: terminalPaneOnSplitViewDrop,
  });

  function updateCachedSessionLog(sessionId: string, update: (current: SessionEvent[]) => SessionEvent[]) {
    const budget = sessionLogCacheBudgetRef.current;
    const root = workspaceRootRef.current;
    const pinnedSessionIds = new Set(workspacePaneLeaves(root).map((pane) => workspacePaneActiveView(pane).sessionId));
    if (activeIdRef.current) pinnedSessionIds.add(activeIdRef.current);
    const result = updateSessionLogCache(
      sessionId,
      update(budget.logs[sessionId] ?? []),
      pinnedSessionIds,
      budget,
    );
    for (const cachedSessionId of [...result.removedSessionIds, ...result.trimmedSessionIds]) {
      if (cachedSessionId !== sessionId) delete logSignatureRef.current[cachedSessionId];
    }
    logSignatureRef.current[sessionId] = logSignature(result.logs[sessionId] ?? []);
    // Keep the cache and React state in lockstep without mutating budget refs
    // inside a functional state updater that StrictMode may replay.
    setLogsState(() => budget.logs);
  }

  function touchCachedSessionLog(sessionId: string) {
    const recency = sessionLogCacheBudgetRef.current.recency;
    recency.delete(sessionId);
    recency.set(sessionId, true);
  }

  function setWorkspaceRoot(update: SetStateAction<WorkspaceNode | null>) {
    const next = typeof update === "function" ? update(workspaceRootRef.current) : update;
    workspaceRootRef.current = next;
    setWorkspaceRootState(next);
  }

  function setSessions(update: SetStateAction<SessionSummary[]>) {
    const next = typeof update === "function" ? update(sessionsRef.current) : update;
    const previousNames = new Map(sessionsRef.current.map(session => [session.profile.id, session.profile.name]));
    const renamed = new Set(next.filter(session => previousNames.has(session.profile.id)
      && previousNames.get(session.profile.id) !== session.profile.name).map(session => session.profile.id));
    if (renamed.size) clearSessionViewTitles(renamed);
    sessionsRef.current = next;
    setSessionsState(next);
  }

  function clearSessionViewTitles(sessionIds: ReadonlySet<string>) {
    setWorkspaceRoot(current => clearWorkspaceSessionViewTitles(current, sessionIds));
    setClosedWorkspaceViews(current => current.map(closed => closed.view.title && sessionIds.has(closed.view.sessionId)
      ? { ...closed, view: { ...closed.view, title: "" } } : closed));
  }

  function setActiveId(update: SetStateAction<string>) {
    const next = typeof update === "function" ? update(activeIdRef.current) : update;
    activeIdRef.current = next;
    setActiveIdState(next);
  }

  function setTabColors(update: SetStateAction<Record<string, string>>) {
    const next = typeof update === "function" ? update(tabColorsRef.current) : update;
    tabColorsRef.current = next;
    setTabColorsState(next);
  }

  function setActivePaneId(update: SetStateAction<string>) {
    const next = typeof update === "function" ? update(activePaneIdRef.current) : update;
    activePaneIdRef.current = next;
    setActivePaneIdState(next);
  }

  function setClosedWorkspaceViews(update: SetStateAction<ClosedWorkspaceView[]>) {
    const next = typeof update === "function" ? update(closedWorkspaceViewsRef.current) : update;
    closedWorkspaceViewsRef.current = next;
    setClosedWorkspaceViewsState(next);
  }

  function setHostKeyPrompt(update: SetStateAction<HostKeyPromptState | null>) {
    const next = typeof update === "function" ? update(hostKeyPromptRef.current) : update;
    hostKeyPromptRef.current = next;
    setHostKeyPromptState(next);
  }
  profileUpdateHandlerRef.current = (summary) => {
    if (!summary?.profile?.id) return;
    const prompt = hostKeyPromptRef.current;
    if (prompt?.profile.id === summary.profile.id
      && !hostKeyProfileSnapshotMatches(prompt.profile, prepareSessionProfile(summary.profile))) {
      closeHostKeyPrompt();
    }
    applySavedSessionState(summary, false);
  };
  profileDeleteHandlerRef.current = (payload) => {
    const sessionId = typeof payload === "string" ? payload : payload?.deletedProfileId;
    if (!sessionId) return;
    const response = typeof payload === "string"
      ? deleteSessionProfileFromClientState(sessionId, { sessions: sessionsRef.current, oneKeys, hostKeys, grants })
      : payload;
    const pending = pendingProfileDeletionRef.current.get(sessionId);
    if (pending) pendingProfileDeletionRef.current.delete(sessionId);
    applyDeletedSessionProfile(response);
    void refresh();
    if (pending) {
      setNotice({
        title: t("session-deleted"),
        message: t("deleted-disk-logs-remain-available-in-the-log-manager", [pending.profileName]),
      });
    }
  };

  function updateSyncInput(enabled: boolean) {
    if (!enabled && syncInputRef.current) {
      syncInputDispatcherRef.current.cancelBroadcasts();
    }
    syncInputRef.current = enabled;
    setSyncInput(enabled);
  }

  function captureTerminalInputEpoch(sessionId: string): number | null {
    if (deletedTerminalInputSessionsRef.current.has(sessionId)) return null;
    return terminalInputEpochsRef.current.get(sessionId) ?? 0;
  }

  function terminalInputIsCurrent(sessionId: string, epoch: number) {
    return !deletedTerminalInputSessionsRef.current.has(sessionId)
      && (terminalInputEpochsRef.current.get(sessionId) ?? 0) === epoch;
  }

  function invalidateTerminalInputSession(sessionId: string) {
    syncCommandTrackersRef.current.delete(sessionId);
    if (sendTargetsRef.current.has(sessionId)) sendCancellationRef.current?.abort();
    deletedTerminalInputSessionsRef.current.add(sessionId);
    terminalInputEpochsRef.current.set(sessionId, (terminalInputEpochsRef.current.get(sessionId) ?? 0) + 1);
  }

  function advanceTerminalInputEpoch(sessionId: string) {
    syncCommandTrackersRef.current.delete(sessionId);
    if (sendTargetsRef.current.has(sessionId)) sendCancellationRef.current?.abort();
    terminalInputEpochsRef.current.set(
      sessionId,
      (terminalInputEpochsRef.current.get(sessionId) ?? 0) + 1,
    );
  }

  function restoreTerminalInputSession(sessionId: string) {
    deletedTerminalInputSessionsRef.current.delete(sessionId);
  }

  function restoreTerminalInputSessions(nextSessions: readonly SessionSummary[]) {
    for (const session of nextSessions) restoreTerminalInputSession(session.profile.id);
  }

  function updateTransfers(update: SetStateAction<TransferTask[]>) {
    startupHydrationGateRef.current.invalidate("transfers");
    setTransfers(update);
  }

  function flushSessionEventUpdates() {
    const frame = sessionEventUpdateFrameRef.current;
    if (frame !== null && typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
      window.cancelAnimationFrame(frame);
    }
    sessionEventUpdateFrameRef.current = null;
    if (sessionEventUpdateTimerRef.current !== null) {
      window.clearTimeout(sessionEventUpdateTimerRef.current);
      sessionEventUpdateTimerRef.current = null;
    }
    const pending = [...pendingSessionEventUpdatesRef.current.values()];
    pendingSessionEventUpdatesRef.current.clear();
    if (!pending.length) return;
    // Metadata hydration is secondary to the live xterm path. Keep the
    // React render interruptible while applying each changed session once to
    // the canonical bounded cache.
    const budget = sessionLogCacheBudgetRef.current;
    const reconciled = reconcileSessionEventUpdates(budget.logs, pending);
    const root = workspaceRootRef.current;
    const pinnedSessionIds = new Set(workspacePaneLeaves(root).map((pane) => workspacePaneActiveView(pane).sessionId));
    if (activeIdRef.current) pinnedSessionIds.add(activeIdRef.current);
    for (const sessionId of reconciled.changedSessions) {
      const result = updateSessionLogCache(
        sessionId,
        reconciled.logs[sessionId] ?? [],
        pinnedSessionIds,
        budget,
      );
      for (const cachedSessionId of [...result.removedSessionIds, ...result.trimmedSessionIds]) {
        if (cachedSessionId !== sessionId) delete logSignatureRef.current[cachedSessionId];
      }
      logSignatureRef.current[sessionId] = logSignature(budget.logs[sessionId] ?? []);
    }
    startTransition(() => setLogsState(() => budget.logs));
  }

  function queueSessionEventUpdate(updated: SessionEvent) {
    const pending = pendingSessionEventUpdatesRef.current;
    const key = `${updated.sessionId}\u0000${updated.id}`;
    pending.set(key, updated);
    while (pending.size > MAX_PENDING_SESSION_EVENT_UPDATES) {
      const oldestKey = pending.keys().next().value;
      if (typeof oldestKey !== "string") break;
      const oldest = pending.get(oldestKey);
      pending.delete(oldestKey);
      if (oldest) delete logSignatureRef.current[oldest.sessionId];
    }
    if (sessionEventUpdateFrameRef.current === null) {
      if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
        sessionEventUpdateFrameRef.current = window.requestAnimationFrame(flushSessionEventUpdates);
      } else {
        sessionEventUpdateFrameRef.current = window.setTimeout(flushSessionEventUpdates, 0);
      }
    }
    // requestAnimationFrame is heavily throttled in background windows. Keep
    // metadata reconciliation moving even while this WebView is not visible.
    if (sessionEventUpdateTimerRef.current === null) {
      sessionEventUpdateTimerRef.current = window.setTimeout(flushSessionEventUpdates, 100);
    }
  }

  function applyCommandHistorySnapshot(
    snapshot: CommandHistorySnapshot,
    committed?: PendingCommandHistoryEntry,
  ) {
    if (!Number.isSafeInteger(snapshot.revision) || snapshot.revision < commandHistoryRevisionRef.current) return;
    const clear = commandHistoryClearRef.current;
    if (clear) {
      // An event from an in-flight read or write can precede the actual clear.
      // Keep it hidden until the clear reports which revision it replaced.
      if (!clear.latestSnapshot || snapshot.revision >= clear.latestSnapshot.revision) clear.latestSnapshot = snapshot;
      return;
    }
    commandHistoryRevisionRef.current = snapshot.revision;
    if (committed) {
      const index = pendingCommandHistoryRef.current.findIndex((entry) => (
        entry.command === committed.command && entry.sessionId === committed.sessionId
      ));
      if (index >= 0) pendingCommandHistoryRef.current.splice(index, 1);
    }
    if (!commandHistoryEnabledRef.current) {
      commandHistoryEntriesRef.current = [];
      setCommandHistoryEntries((current) => current.length ? [] : current);
      return;
    }
    let entries = normalizeCommandHistory(
      { version: 3, entries: Array.isArray(snapshot.entries) ? snapshot.entries : [] },
      commandHistoryPolicyRef.current,
    );
    for (const pending of pendingCommandHistoryRef.current) {
      entries = recordCommandHistory(
        entries,
        pending.command,
        commandHistoryPolicyRef.current,
        Date.now(),
        pending.sessionId,
      );
    }
    commandHistoryEntriesRef.current = entries;
    setCommandHistoryEntries(entries);
  }

  function enqueueCommandHistoryOperation(
    operation: () => Promise<CommandHistorySnapshot>,
    committed?: PendingCommandHistoryEntry,
    clear?: PendingCommandHistoryClear,
  ) {
    commandHistoryOperationRef.current = commandHistoryOperationRef.current.then(async () => {
      try {
        const snapshot = await operation();
        if (!clear) {
          applyCommandHistorySnapshot(snapshot, committed);
          return;
        }
        if (commandHistoryClearRef.current !== clear) return;
        commandHistoryClearRef.current = null;
        setCommandHistoryClearFailed(false);
        const newer = clear.latestSnapshot;
        applyCommandHistorySnapshot(newer && newer.revision > snapshot.revision ? newer : snapshot);
      } catch (error) {
        console.warn("PortMate command history persistence failed", error);
        if (clear && commandHistoryClearRef.current === clear) {
          setCommandHistoryClearFailed(true);
          setNotice({ diagnostic: true, title: t("clear-command-history"), message: formatError(error) });
        }
      }
    });
  }

  const dismissTransfer = useCallback((transferId: string) => {
    setDismissedTransferIds((current) => addDismissedTransferId(current, transferId));
  }, []);

  function updateAudit(next: AuditRecord[]) {
    startupHydrationGateRef.current.invalidate("audit");
    setAudit(next);
  }

  function updateGrants(next: McpGrant[]) {
    grantMutationGateRef.current.invalidate("grants");
    startupHydrationGateRef.current.invalidate("grants");
    setGrants(next);
  }

  function beginGrantMutation() {
    return grantMutationGateRef.current.replace("grants");
  }

  function commitGrantMutation(next: McpGrant[], token: number) {
    if (!grantMutationGateRef.current.isCurrent("grants", token)) return false;
    updateGrants(next);
    return true;
  }

  function finishGrantMutation(token: number) {
    grantMutationGateRef.current.finish("grants", token);
  }

  function updateHostKeys(next: HostKeyStore) {
    hostKeyMutationGateRef.current.invalidate("host-keys");
    startupHydrationGateRef.current.invalidate("host-keys");
    setHostKeys(next);
  }

  function beginHostKeyMutation() {
    return hostKeyMutationGateRef.current.replace("host-keys");
  }

  function commitHostKeyMutation(next: HostKeyStore, token: number) {
    if (!hostKeyMutationGateRef.current.isCurrent("host-keys", token)) return false;
    updateHostKeys(next);
    return true;
  }

  function finishHostKeyMutation(token: number) {
    hostKeyMutationGateRef.current.finish("host-keys", token);
  }

  function beginKeyManagerProfileMutation(profileId: string) {
    return keyManagerProfileMutationGateRef.current.replace(profileId);
  }

  function commitKeyManagerProfileMutation(saved: SessionSummary, token: number, activateWorkspace = true) {
    const profileId = saved.profile.id;
    if (!keyManagerProfileMutationGateRef.current.isCurrent(profileId, token)) return false;
    applySavedSessionState(saved, activateWorkspace);
    return true;
  }

  function isKeyManagerProfileMutationCurrent(profileId: string, token: number) {
    return keyManagerProfileMutationGateRef.current.isCurrent(profileId, token);
  }

  function finishKeyManagerProfileMutation(profileId: string, token: number, committed: boolean) {
    const gate = keyManagerProfileMutationGateRef.current;
    if (!committed && gate.isCurrent(profileId, token)) void refreshSessionSummaries();
    gate.finish(profileId, token);
  }

  function beginProfileShortcutOperation(profileId: string) {
    const token = profileShortcutOperationGateRef.current.begin(profileId);
    if (token !== null) {
      setProfileShortcutBusyIds((current) => new Set(current).add(profileId));
    }
    return token;
  }

  function finishProfileShortcutOperation(profileId: string, token: number) {
    if (!profileShortcutOperationGateRef.current.finish(profileId, token)) return;
    setProfileShortcutBusyIds((current) => {
      if (!current.has(profileId)) return current;
      const next = new Set(current);
      next.delete(profileId);
      return next;
    });
  }

  function invalidateProfileShortcutOperation(profileId: string) {
    profileShortcutOperationGateRef.current.invalidate(profileId);
    setProfileShortcutBusyIds((current) => {
      if (!current.has(profileId)) return current;
      const next = new Set(current);
      next.delete(profileId);
      return next;
    });
  }

  function beginTerminalExportOperation(viewId: string) {
    const token = terminalExportOperationGateRef.current.begin(viewId);
    if (token !== null) {
      setTerminalExportBusyViewIds((current) => new Set(current).add(viewId));
    }
    return token;
  }

  function finishTerminalExportOperation(viewId: string, token: number) {
    if (!terminalExportOperationGateRef.current.finish(viewId, token)) return;
    setTerminalExportBusyViewIds((current) => {
      if (!current.has(viewId)) return current;
      const next = new Set(current);
      next.delete(viewId);
      return next;
    });
  }

  function invalidateTerminalExportOperation(viewId: string) {
    terminalExportOperationGateRef.current.invalidate(viewId);
    setTerminalExportBusyViewIds((current) => {
      if (!current.has(viewId)) return current;
      const next = new Set(current);
      next.delete(viewId);
      return next;
    });
  }

  function invalidateTerminalExportsForSession(sessionId: string) {
    for (const pane of workspacePaneLeaves(workspaceRootRef.current)) {
      for (const view of pane.views) {
        if (view.sessionId === sessionId) invalidateTerminalExportOperation(view.id);
      }
    }
  }

  function invalidateAllTerminalExportOperations() {
    terminalExportOperationGateRef.current.invalidateAll();
    setTerminalExportBusyViewIds((current) => current.size ? new Set() : current);
  }

  function beginKeyManagerCredentialOperation() {
    const token = keyManagerCredentialOperationGateRef.current.begin("credentials");
    if (token !== null) setKeyManagerCredentialOperationToken(token);
    return token;
  }

  function finishKeyManagerCredentialOperation(token: number, changed = true) {
    if (!keyManagerCredentialOperationGateRef.current.finish("credentials", token)) return;
    setKeyManagerCredentialOperationToken((current) => current === token ? null : current);
    if (changed) setKeyManagerCredentialSyncRevision((current) => current + 1);
  }

  function updateOneKeys(next: OneKeySummary[]) {
    oneKeyMutationGateRef.current.invalidate("one-keys");
    startupHydrationGateRef.current.invalidate("one-keys");
    setOneKeys(next);
  }

  function beginOneKeyMutation() {
    return oneKeyMutationGateRef.current.replace("one-keys");
  }

  function commitOneKeyMutation(next: OneKeySummary[], token: number) {
    if (!oneKeyMutationGateRef.current.isCurrent("one-keys", token)) return false;
    updateOneKeys(next);
    return true;
  }

  function finishOneKeyMutation(token: number) {
    oneKeyMutationGateRef.current.finish("one-keys", token);
  }

  function beginSessionDisconnect(sessionId: string) {
    const token = connectionCloseGateRef.current.begin(sessionId);
    if (token !== null) {
      setDisconnectingSessionIds((current) => new Set(current).add(sessionId));
    }
    return token;
  }

  function finishSessionDisconnect(sessionId: string, token: number) {
    if (!connectionCloseGateRef.current.finish(sessionId, token)) return;
    setDisconnectingSessionIds((current) => {
      if (!current.has(sessionId)) return current;
      const next = new Set(current);
      next.delete(sessionId);
      return next;
    });
  }

  function commitScreenLock(next: ScreenLockState) {
    screenLockRef.current = next;
    setScreenLock(next);
  }

  function clearScreenLock() {
    screenLockOperationGateRef.current.invalidateAll();
    try {
      window.localStorage.removeItem(SCREEN_LOCK_STORAGE_KEY);
    } catch {
      // The in-memory lock still clears when local storage is unavailable.
    }
    clearScreenLockVaultRestoreState();
    commitScreenLock(null);
  }

  async function prepareScreenLock(state: NonNullable<ScreenLockState>, replaceExisting = false) {
    const gate = screenLockOperationGateRef.current;
    gate.invalidate("unlock");
    const token = replaceExisting ? gate.replace("prepare") : gate.begin("prepare");
    if (token === null) return;
    const isCurrent = () => (
      gate.isCurrent("prepare", token)
        && screenLockRef.current?.lockedAt === state.lockedAt
    );
    const preparing = { ...state, mode: "preparing" as const, message: "" };
    let restoreVaultLocked = state.restoreVaultLocked;
    commitScreenLock(preparing);
    try {
      if (!isBackendAvailable()) {
        if (isCurrent()) {
          commitScreenLock({
            ...preparing,
            mode: "confirm",
            message: t("browser-preview-is-not-connected-to-the-desktop-credential"),
          });
        }
        return;
      }
      try {
        const vault = await invokeBackend<PortableVaultStatus>("portable_vault_status", {});
        setPortableVaultStatus(vault);
        if (!isCurrent()) return;
        if (!vault.exists) {
          clearScreenLockVaultRestoreState();
          commitScreenLock({
            ...preparing,
            mode: "confirm",
            message: t("a-portable-vault-master-password-has-not-been-configured"),
          });
          return;
        }
        if (restoreVaultLocked === null) restoreVaultLocked = !vault.unlocked;
        saveScreenLockVaultRestoreState(restoreVaultLocked);
        if (vault.unlocked) {
          const locked = await invokeBackend<PortableVaultStatus>("lock_portable_vault", {});
          setPortableVaultStatus(locked);
        }
        if (!isCurrent()) return;
        commitScreenLock({
          ...preparing,
          mode: "vault",
          restoreVaultLocked,
          message: t("portable-vault-is-locked"),
        });
      } catch {
        if (!isCurrent()) return;
        commitScreenLock({
          ...preparing,
          mode: "error",
          restoreVaultLocked,
          message: t("unable-to-verify-portable-vault-status"),
        });
      }
    } finally {
      gate.finish("prepare", token);
    }
  }

  function lockScreen(reason: Exclude<ScreenLockReason, "restored"> = "manual") {
    if (screenLockRef.current) return;
    clearScreenLockVaultRestoreState();
    const marker = createScreenLockMarker(reason);
    try {
      window.localStorage.setItem(SCREEN_LOCK_STORAGE_KEY, JSON.stringify(marker));
    } catch {
      // The current render remains locked even if reload persistence is unavailable.
    }
    const next: NonNullable<ScreenLockState> = {
      reason,
      lockedAt: marker.lockedAt,
      mode: "preparing",
      restoreVaultLocked: null,
      repairMarker: false,
      message: "",
    };
    setOpenMenu(null);
    setContextMenu(null);
    setWorkspaceViewContextMenu(null);
    window.getSelection()?.removeAllRanges();
    commitScreenLock(next);
    void prepareScreenLock(next, true);
  }

  async function unlockScreen(password = "") {
    const gate = screenLockOperationGateRef.current;
    const token = gate.begin("unlock");
    if (token === null) return;
    const current = screenLockRef.current;
    try {
      if (!current) return;
      if (current.mode === "confirm") {
        clearScreenLock();
        return;
      }
      if (current.mode !== "vault" || !password) {
        throw new Error(t("enter-the-portable-vault-master-password"));
      }
      let unlocked: PortableVaultStatus;
      try {
        unlocked = await invokeBackend<PortableVaultStatus>("unlock_portable_vault", {
          request: { password },
        });
        setPortableVaultStatus(unlocked);
      } catch (error) {
        throw new Error(formatPortableVaultError(error));
      }
      if (!unlocked.unlocked) throw new Error(t("portable-vault-is-not-unlocked"));
      if (!gate.isCurrent("unlock", token) || screenLockRef.current?.lockedAt !== current.lockedAt) {
        if (screenLockRef.current) {
          try {
            const locked = await invokeBackend<PortableVaultStatus>("lock_portable_vault", {});
            setPortableVaultStatus(locked);
          } catch {
            // A newer lock generation owns the visible recovery state; remain fail-closed when possible.
          }
        }
        return;
      }
      if (current.restoreVaultLocked) {
        try {
          const locked = await invokeBackend<PortableVaultStatus>("lock_portable_vault", {});
          setPortableVaultStatus(locked);
        } catch {
          throw new Error(t("unable-to-restore-credential-lock-state-please-retry"));
        }
      }
      if (gate.isCurrent("unlock", token) && screenLockRef.current?.lockedAt === current.lockedAt) {
        clearScreenLock();
      }
    } finally {
      gate.finish("unlock", token);
    }
  }

  function retryPrepareScreenLock() {
    const current = screenLockRef.current;
    if (current?.mode === "error") void prepareScreenLock(current);
  }

  useEffect(() => {
    void refresh();
    void refreshPortableVaultStatus();
    return () => {
      if (sessionRefreshRetryRef.current !== null) {
        window.clearTimeout(sessionRefreshRetryRef.current);
        sessionRefreshRetryRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    setCredentialPrompt((current) => {
      if (!current) return current;
      const strongholdStatus = portableVaultStatus
        ? portableVaultStatus.unlocked ? "unlocked" : portableVaultStatus.exists ? "locked" : "not-created"
        : "unknown";
      return current.strongholdStatus === strongholdStatus ? current : { ...current, strongholdStatus };
    });
  }, [portableVaultStatus]);

  useEffect(() => {
    if (restoredScreenLockPreparedRef.current) return;
    restoredScreenLockPreparedRef.current = true;
    const current = screenLockRef.current;
    if (current?.mode === "preparing") {
      try {
        if (current.reason !== "restored" || current.repairMarker) {
          const reason = current.reason === "restored" ? "manual" : current.reason;
          const marker = createScreenLockMarker(reason, current.lockedAt);
          window.localStorage.setItem(SCREEN_LOCK_STORAGE_KEY, JSON.stringify(marker));
        }
      } catch {
        // The opaque first render remains locked even if persistence is unavailable.
      }
      void prepareScreenLock(current, true);
    }
  }, []);

  useEffect(() => {
    const refreshScreenLock = () => {
      const current = screenLockRef.current;
      const next = readStoredScreenLockState(current?.lockedAt ?? Date.now());
      if (next === undefined) return;
      if (!next) {
        if (current) clearScreenLock();
        return;
      }
      if (current?.lockedAt === next.lockedAt) return;
      clearScreenLockVaultRestoreState();
      commitScreenLock(next);
      void prepareScreenLock(next, true);
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === SCREEN_LOCK_STORAGE_KEY || event.key === null) refreshScreenLock();
    };
    const timer = window.setInterval(refreshScreenLock, 500);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  useEffect(() => {
    const handleScreenLockShortcut = (event: KeyboardEvent) => {
      if (!isScreenLockShortcut(event)) return;
      event.preventDefault();
      event.stopPropagation();
      if (!screenLockRef.current) lockScreen("manual");
    };
    window.addEventListener("keydown", handleScreenLockShortcut, true);
    return () => window.removeEventListener("keydown", handleScreenLockShortcut, true);
  }, []);

  useEffect(() => {
    if (!terminalPrefs.lockOnIdle || screenLock) return;
    const timeoutMinutes = normalizeScreenLockTimeoutMinutes(terminalPrefs.lockScreenTimeoutMinutes);
    let lastActivityAt = Date.now();
    let lastPointerActivityAt = 0;
    let timer: number | undefined;

    const checkDeadline = () => {
      if (shouldAutoLockScreen(true, lastActivityAt, Date.now(), timeoutMinutes)) {
        lockScreen("idle");
        return;
      }
      armTimer();
    };
    const armTimer = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      const elapsed = Math.max(0, Date.now() - lastActivityAt);
      timer = window.setTimeout(checkDeadline, Math.max(0, timeoutMinutes * 60_000 - elapsed));
    };
    const recordActivity = (event: Event) => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (event.type === "pointermove" && now - lastPointerActivityAt < 250) return;
      if (event.type === "pointermove") lastPointerActivityAt = now;
      lastActivityAt = now;
      armTimer();
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") checkDeadline();
    };
    const activityEvents = ["keydown", "pointerdown", "pointermove", "touchstart", "wheel"] as const;
    activityEvents.forEach((eventName) => window.addEventListener(eventName, recordActivity, { capture: true, passive: true }));
    document.addEventListener("visibilitychange", handleVisibility);
    armTimer();
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      activityEvents.forEach((eventName) => window.removeEventListener(eventName, recordActivity, true));
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [screenLock, terminalPrefs.lockOnIdle, terminalPrefs.lockScreenTimeoutMinutes]);

  useEffect(() => {
    if (workspaceWindowId || startupAppliedRef.current || !portableVaultStatusReady || !sessions.length) return;
    const prefs = terminalPrefs;
    const workspace = reconcileWorkspaceSnapshot({
      version: 4,
      root: workspaceRoot,
      activePaneId,
      activeId,
      tabColors,
    }, sessions.map((session) => session.profile.id));
    const mode: StartupMode = prefs.startupMode === "none" || prefs.startupMode === "specific"
      ? prefs.startupMode
      : "last";
    const targets = resolveStartupSessionIds(mode, prefs.startupSessions, workspace, sessions.map((session) => session.profile.id));
    pendingStartupRef.current ??= new Set(targets);
    const ready: string[] = [];
    for (const sessionId of pendingStartupRef.current) {
      const session = sessions.find(item => item.profile.id === sessionId);
      if (!session || shellElevationRequested(session.profile) || sessionConnectionAction(session.runtime.status) !== "connect") {
        pendingStartupRef.current.delete(sessionId);
      } else if (startupCredentialsReady(session.profile, portableVaultStatus?.unlocked === true)) {
        // Consume only ready targets, before the async effect can be rerun.
        pendingStartupRef.current.delete(sessionId);
        ready.push(sessionId);
      }
    }
    startupAppliedRef.current = pendingStartupRef.current.size === 0;
    for (const sessionId of ready) {
      startupConnectionsRef.current?.enqueue(sessionId, async () => {
        const session = sessionsRef.current.find((item) => item.profile.id === sessionId);
        if (session && sessionConnectionAction(session.runtime.status) === "connect") {
          await connectSession(sessionId, undefined, false, "silent");
        }
      });
    }
  }, [sessions, workspaceWindowId, portableVaultStatusReady, portableVaultStatus?.unlocked]);

  useEffect(() => {
    if (!workspaceStorageKey) return;
    saveLocalValue<WorkspaceSnapshot>(workspaceStorageKey, {
      version: 4,
      root: workspaceRoot,
      activePaneId,
      activeId,
      tabColors,
    });
  }, [workspaceStorageKey, workspaceRoot, activePaneId, activeId, tabColors]);

  useEffect(() => {
    if (!workspaceStorageKey) return;
    saveLocalValue(CLOSED_WORKSPACE_VIEWS_STORAGE_KEY, closedWorkspaceViews.slice(-MAX_CLOSED_WORKSPACE_VIEWS));
  }, [workspaceStorageKey, closedWorkspaceViews]);

  useEffect(() => {
    if (zoomedPaneId && !findWorkspacePane(workspaceRoot, zoomedPaneId)) setZoomedPaneId("");
  }, [workspaceRoot, zoomedPaneId]);

  useEffect(() => {
    saveLocalValue(WORKSPACE_KEYMAP_STORAGE_KEY, workspaceKeymap);
  }, [workspaceKeymap]);

  useEffect(() => {
    const handleWorkspaceHotkey = (event: KeyboardEvent) => {
      if (!isWorkspaceHotkeyTarget(event.target)) {
        clearWorkspaceChord();
        return;
      }
      if (isWorkspaceFocusModeShortcut(event)) {
        consumeWorkspaceHotkey(event);
        clearWorkspaceChord();
        if (!event.repeat) setFocusMode((current) => !current);
        return;
      }
      const panes = workspacePaneLeaves(workspaceRootRef.current);
      const hadPendingChord = Boolean(chordPrefix);
      if (hadPendingChord && event.repeat) {
        consumeWorkspaceHotkey(event);
        return;
      }
      if (hadPendingChord && isPlainEscape(event)) {
        consumeWorkspaceHotkey(event);
        clearWorkspaceChord();
        return;
      }
      const resolution = resolveWorkspaceHotkeySequence(
        event,
        panes.length,
        workspaceKeymap,
        chordPrefix,
        { terminalKeyMode: currentWorkspaceTarget()?.view.keyMode ?? activeTerminalKeyMode },
      );
      if (hadPendingChord && isModifierKeyEvent(event)) return;
      if (hadPendingChord) {
        consumeWorkspaceHotkey(event);
        clearWorkspaceChord();
      } else if (resolution.kind === "none") {
        return;
      } else {
        consumeWorkspaceHotkey(event);
      }
      if (resolution.kind === "pending") {
        chordPrefix = resolution.prefix;
        chordTimer = window.setTimeout(clearWorkspaceChord, WORKSPACE_KEY_CHORD_TIMEOUT_MS);
        return;
      }
      if (resolution.kind !== "action") return;
      const hotkey = resolution.action;
      if (hotkey.kind === "focus") {
        const nextPane = findWorkspacePaneInDirection(
          workspaceRootRef.current,
          activePaneIdRef.current,
          hotkey.direction,
        );
        if (nextPane) activateWorkspacePane(nextPane.id, nextPane.activeViewId);
      } else if (hotkey.kind === "cycle-view") {
        cycleActiveWorkspaceView(hotkey.offset);
      } else if (!event.repeat && hotkey.kind === "split") {
        splitWorkspace(hotkey.direction, hotkey.placement);
      } else if (!event.repeat && hotkey.kind === "close") {
        closeWorkspacePane();
      } else if (!event.repeat && hotkey.kind === "view-history") {
        if (hotkey.operation === "close") closeActiveWorkspaceView();
        else reopenClosedWorkspaceView();
      } else if (!event.repeat && hotkey.kind === "zoom") {
        toggleWorkspaceZoom();
      } else if (!event.repeat && hotkey.kind === "search-sessions") {
        handleMenuAction("session-search");
      } else if (!event.repeat && hotkey.kind === "one-keys") {
        setUtilityDialog("one-keys");
      }
    };
    let chordPrefix = "";
    let chordTimer: number | undefined;
    const clearWorkspaceChord = () => {
      chordPrefix = "";
      if (chordTimer !== undefined) window.clearTimeout(chordTimer);
      chordTimer = undefined;
    };
    window.addEventListener("keydown", handleWorkspaceHotkey, true);
    return () => {
      clearWorkspaceChord();
      window.removeEventListener("keydown", handleWorkspaceHotkey, true);
    };
  }, [activeId, activePaneId, activeTerminalKeyMode, sessions, workspaceKeymap, workspaceRoot]);

  useEffect(() => {
    saveLocalValue("portmate.syncInputSettings", syncInputSettings);
  }, [syncInputSettings]);

  useEffect(() => {
    let disposed = false;
    let stopListening: (() => void) | undefined;
    const readLocalHistory = () => normalizeCommandHistory(
      loadLocalValue<unknown>(COMMAND_HISTORY_STORAGE_KEY, null),
      commandHistoryPolicyRef.current,
    );
    void (async () => {
      if (disposed) return;
      if (!isBackendAvailable()) {
        const entries = commandHistoryEnabledRef.current ? readLocalHistory() : [];
        commandHistoryEntriesRef.current = entries;
        setCommandHistoryEntries(entries);
        setCommandHistoryReady(true);
        return;
      }
      try {
        stopListening = await listen<CommandHistorySnapshot>(COMMAND_HISTORY_UPDATED_EVENT, (event) => {
          if (!disposed) applyCommandHistorySnapshot(event.payload);
        });
        if (disposed) {
          stopListening();
          return;
        }
      } catch (error) {
        console.warn("PortMate command history live synchronization failed", error);
      }
      let snapshot: CommandHistorySnapshot | undefined;
      try {
        const initialSettings = {
          enabled: commandHistoryEnabledRef.current,
          limit: commandHistoryPolicyRef.current.limit,
          retentionDays: commandHistoryPolicyRef.current.retentionDays,
        };
        await invokeBackend("configure_command_history", initialSettings);
        commandHistoryPersistedSettingsRef.current = initialSettings;
        const initial = await invokeBackend<CommandHistorySnapshot>("list_command_history", {});
        if (disposed) return;
        snapshot = commandHistoryClearRef.current ? initial : await invokeBackend<CommandHistorySnapshot>(
          initial.migrated ? "merge_command_history" : "migrate_command_history", {
            entries: commandHistoryEnabledRef.current ? readLocalHistory() : [],
            ...(initial.migrated ? { expectedRevision: initial.revision } : {}),
          },
        );
      } catch (error) {
        console.warn("PortMate command history initialization failed", error);
      }
      if (disposed) return;
      commandHistoryInitializationFinishedRef.current = true;
      const clear = commandHistoryClearRef.current;
      if (snapshot || clear) {
        commandHistoryBackendReadyRef.current = true;
        if (clear) {
          enqueueCommandHistoryOperation(() => invokeBackend("clear_command_history", {}), undefined, clear);
        } else if (snapshot) {
          applyCommandHistorySnapshot(snapshot);
        }
        for (const pending of [...pendingCommandHistoryRef.current]) {
          enqueueCommandHistoryOperation(
            () => invokeBackend<CommandHistorySnapshot>("record_command_history", {
              command: pending.command,
              sessionId: pending.sessionId,
              source: pending.source ?? "interactive",
            }),
            pending,
          );
        }
      } else {
        const entries = commandHistoryEnabledRef.current ? normalizeCommandHistory(
          commandHistorySnapshot([...commandHistoryEntriesRef.current, ...readLocalHistory()]),
          commandHistoryPolicyRef.current,
        ) : [];
        commandHistoryEntriesRef.current = entries;
        setCommandHistoryEntries(entries);
      }
      setCommandHistoryReady(true);
    })();
    return () => {
      disposed = true;
      stopListening?.();
    };
  }, []);

  useEffect(() => {
    if (!isBackendAvailable()) return;
    let disposed = false;
    const unlisten = new Set<() => void>();
    void listen<SessionEvent>("portmate-session-event-updated", (event) => {
      if (disposed) return;
      queueSessionEventUpdate(event.payload);
    }).then((nextUnlisten) => {
      if (disposed) nextUnlisten();
      else unlisten.add(nextUnlisten);
    }).catch(() => {});
    void listen<SessionSummary>(SESSION_PROFILE_UPDATED_EVENT, (event) => {
      if (!disposed) profileUpdateHandlerRef.current(event.payload);
    }).then((nextUnlisten) => {
      if (disposed) nextUnlisten();
      else unlisten.add(nextUnlisten);
    }).catch(() => {});
    void listen<DeleteSessionProfileResponse | string>(SESSION_PROFILE_DELETED_EVENT, (event) => {
      if (!disposed) profileDeleteHandlerRef.current(event.payload);
    }).then((nextUnlisten) => {
      if (disposed) nextUnlisten();
      else unlisten.add(nextUnlisten);
    }).catch(() => {});
    return () => {
      disposed = true;
      const frame = sessionEventUpdateFrameRef.current;
      if (frame !== null) {
        if (typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
          window.cancelAnimationFrame(frame);
        } else {
          window.clearTimeout(frame);
        }
        sessionEventUpdateFrameRef.current = null;
      }
      if (sessionEventUpdateTimerRef.current !== null) {
        window.clearTimeout(sessionEventUpdateTimerRef.current);
        sessionEventUpdateTimerRef.current = null;
      }
      pendingSessionEventUpdatesRef.current.clear();
      for (const stopListening of unlisten) stopListening();
      unlisten.clear();
    };
  }, []);

  useEffect(() => {
    if (!commandHistoryReady) return;
    let disposed = false;
    queueMicrotask(() => {
      if (disposed) return;
      const historyDisabled = !terminalPrefs.historyEnabled;
      if (historyDisabled) {
        pendingCommandHistoryRef.current = [];
        commandHistoryEntriesRef.current = [];
        setCommandHistoryEntries((current) => current.length ? [] : current);
        try { window.localStorage.removeItem(COMMAND_HISTORY_STORAGE_KEY); } catch { /* best effort */ }
      }
      pendingCommandHistoryRef.current = terminalPrefs.historyEnabled
        ? normalizePendingCommandHistory(
          pendingCommandHistoryRef.current,
          commandHistoryPolicy,
        )
        : [];
      const currentEntries = commandHistoryEntriesRef.current;
      const normalized = historyDisabled ? [] : normalizeCommandHistory(
        commandHistorySnapshot(currentEntries),
        commandHistoryPolicy,
      );
      if (!historyDisabled && !commandHistoryEntriesEqual(currentEntries, normalized)) {
        commandHistoryEntriesRef.current = normalized;
        setCommandHistoryEntries(normalized);
        return;
      }
      try {
        if (terminalPrefs.historyEnabled && normalized.length) {
          window.localStorage.setItem(COMMAND_HISTORY_STORAGE_KEY, JSON.stringify(commandHistorySnapshot(normalized)));
        } else {
          window.localStorage.removeItem(COMMAND_HISTORY_STORAGE_KEY);
        }
      } catch {
        // History persistence is best-effort; the in-memory list remains available.
      }

      if (!commandHistoryBackendReadyRef.current) return;
      const settings = {
        enabled: terminalPrefs.historyEnabled,
        limit: commandHistoryPolicy.limit,
        retentionDays: commandHistoryPolicy.retentionDays,
      };
      const previous = commandHistoryPersistedSettingsRef.current;
      commandHistoryPersistedSettingsRef.current = settings;
      if (!previous || previous.enabled !== settings.enabled
        || previous.limit !== settings.limit || previous.retentionDays !== settings.retentionDays) {
        enqueueCommandHistoryOperation(() => invokeBackend<CommandHistorySnapshot>("configure_command_history", settings));
      }
    });
    return () => { disposed = true; };
  }, [commandHistoryEntries, commandHistoryPolicy, commandHistoryReady, terminalPrefs.historyEnabled]);

  useEffect(() => {
    saveLocalValue(QUICK_COMMAND_STORAGE_KEY, { version: 1, items: quickCommands });
  }, [quickCommands]);

  useEffect(() => {
    saveLocalValue(QUICK_BAR_VISIBLE_STORAGE_KEY, quickBarVisible);
  }, [quickBarVisible]);

  useEffect(() => {
    if (!workspacePanelStorageKey) return;
    saveLocalValue(workspacePanelStorageKey, {
      version: 7,
      panels: workspacePanels,
      docks: workspaceDockLayout,
      sizes: workspaceDockSizes,
    });
  }, [workspacePanelStorageKey, workspaceDockLayout, workspaceDockSizes, workspacePanels]);

  useEffect(() => {
    const preventNativeContextMenu = (event: MouseEvent) => {
      event.preventDefault();
    };
    window.addEventListener("contextmenu", preventNativeContextMenu, { capture: true });
    return () => window.removeEventListener("contextmenu", preventNativeContextMenu, { capture: true });
  }, []);

  useEffect(() => {
    const dismissInteractionLayer = () => {
      setOpenMenu(null);
      setContextMenu(null);
      setWorkspaceViewContextMenu(null);
    };
    window.addEventListener(INTERACTION_LAYER_DISMISS_EVENT, dismissInteractionLayer);
    return () => window.removeEventListener(INTERACTION_LAYER_DISMISS_EVENT, dismissInteractionLayer);
  }, []);

  useEffect(() => {
    if (!mobileDockDrawer) return;
    const narrow = window.matchMedia("(max-width: 760px)");
    const closeOnDesktop = () => { if (!narrow.matches) setMobileDockDrawer(null); };
    closeOnDesktop();
    narrow.addEventListener("change", closeOnDesktop);
    return () => narrow.removeEventListener("change", closeOnDesktop);
  }, [mobileDockDrawer]);

  useEffect(() => {
    if (!contextMenu) return;
    const closeOnScroll = (event: Event) => {
      // XTerm can emit a deferred scroll after selection/search work. Keep that
      // bookkeeping event from immediately dismissing a newly opened menu;
      // actual terminal wheel input is handled separately below.
      if (event.target instanceof Element && event.target.closest(".terminal-canvas, .portmate-context-menu")) return;
      setContextMenu(null);
    };
    const closeOnWheel = (event: WheelEvent) => {
      if (!(event.target instanceof Element && event.target.closest(".portmate-context-menu"))) setContextMenu(null);
    };
    const closeOnResize = () => setContextMenu(null);
    window.addEventListener("scroll", closeOnScroll, true);
    window.addEventListener("wheel", closeOnWheel, true);
    window.addEventListener("resize", closeOnResize);
    return () => {
      window.removeEventListener("scroll", closeOnScroll, true);
      window.removeEventListener("wheel", closeOnWheel, true);
      window.removeEventListener("resize", closeOnResize);
    };
  }, [contextMenu]);

  useEffect(() => {
    if (!activeId || !isBackendAvailable()) return;
    void refreshActiveLog(activeId);
    if (!activeStatus || activeStatus === "disconnected" || activeStatus === "error") return;
    const timer = window.setInterval(() => {
      void refreshActiveLog(activeId);
    }, activeStatus === "connected" ? 2000 : 1200);
    return () => window.clearInterval(timer);
  }, [activeId, activeStatus]);

  useEffect(() => {
    if (!activeId || !isBackendAvailable()) return;
    if (!activeStatus || activeStatus === "disconnected") return;
    const timer = window.setInterval(() => {
      void refreshSessionSummaries();
    }, 2500);
    return () => window.clearInterval(timer);
  }, [activeId, activeStatus]);

  useEffect(() => {
    if (!isBackendAvailable()) return;
    let disposed = false;
    let unlisten: (() => void) | null = null;
    const unlistenSingle = listen<TransferTask>("portmate-transfer-task", (event) => {
      if (disposed) return;
      updateTransfers((current) => mergeTransfers(current, event.payload));
    });
    const unlistenBatch = listen<TransferTask[]>("portmate-transfer-tasks", (event) => {
      if (disposed) return;
      updateTransfers((current) => mergeTransferBatch(current, event.payload));
    });
    void Promise.all([unlistenSingle, unlistenBatch])
      .then((unlisteners) => {
        if (disposed) {
          unlisteners.forEach((stop) => stop());
          return;
        }
        unlisten = () => unlisteners.forEach((stop) => stop());
      })
      .catch(() => {
        void unlistenSingle.then((stop) => stop()).catch(() => {});
        void unlistenBatch.then((stop) => stop()).catch(() => {});
      });

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    if (!isBackendAvailable()) return;
    let disposed = false;
    let unlisten: (() => void) | null = null;
    const pruneTimer = window.setInterval(() => {
      setMcpApprovals((current) => mergeMcpApprovals(
        current,
        [],
        Date.now(),
        resolvedMcpApprovalsRef.current,
        pendingMcpApprovalsRef.current,
      ));
    }, 1000);
    void listen<unknown>(MCP_APPROVAL_EVENT, (event) => {
      if (disposed) return;
      setMcpApprovals((current) => mergeMcpApprovals(
        current,
        [event.payload],
        Date.now(),
        resolvedMcpApprovalsRef.current,
        pendingMcpApprovalsRef.current,
      ));
    }).then(async (nextUnlisten) => {
      if (disposed) {
        nextUnlisten();
        return;
      }
      unlisten = nextUnlisten;
      try {
        const pending = await invokeBackend<unknown[]>("list_mcp_approvals", {});
        if (!disposed) setMcpApprovals((current) => mergeMcpApprovals(
          current,
          pending,
          Date.now(),
          resolvedMcpApprovalsRef.current,
          pendingMcpApprovalsRef.current,
        ));
      } catch {
        // A later approval event can still populate the queue.
      }
    }).catch(() => {});
    return () => {
      disposed = true;
      window.clearInterval(pruneTimer);
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    if (!isBackendAvailable()) return;
    let disposed = false;
    let unlisten: (() => void) | null = null;
    void listen<TriggerEffect>("portmate-trigger-effect", (event) => {
      if (disposed) return;
      const effect = event.payload;
      if (effect.kind === "highlight") {
        if (/^#[0-9a-f]{6}$/i.test(effect.value)) {
          setTabColors((current) => ({ ...current, [effect.sessionId]: effect.value }));
        }
        return;
      }
      if (effect.kind === "sound") {
        void playTriggerSound(effect.value).catch(() => {});
        return;
      }
      setNotice({
        title: effect.kind === "custom-link" ? t("trigger-link", [effect.triggerLabel]) : effect.triggerLabel,
        message: effect.value,
        link: effect.kind === "custom-link" ? effect.value : undefined,
      });
    })
      .then((nextUnlisten) => {
        if (disposed) nextUnlisten();
        else unlisten = nextUnlisten;
      })
      .catch(() => {});
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | null = null;
    const handleBrowserMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const message = normalizeDetachedPaneMessage(event.data);
      if (!message) return;
      const result = detachedCommandHandlerRef.current(message.payload);
      const source = event.source as WindowProxy | null;
      if (result && source && typeof source.closed === "boolean") {
        source.postMessage({
          type: DETACHED_PANE_RESULT_MESSAGE_TYPE,
          payload: result,
        }, event.origin);
      }
    };
    window.addEventListener("message", handleBrowserMessage);
    if (isBackendAvailable()) {
      void listen<unknown>(DETACHED_PANE_EVENT, (event) => {
        const command = normalizeDetachedPaneCommand(event.payload);
        if (!command) return;
        const result = detachedCommandHandlerRef.current(command);
        if (result) void emitTo(command.windowId, DETACHED_PANE_RESULT_EVENT, result).catch(() => {});
      }).then((nextUnlisten) => {
        if (disposed) nextUnlisten();
        else unlisten = nextUnlisten;
      }).catch(() => {});
    }
    return () => {
      disposed = true;
      unlisten?.();
      window.removeEventListener("message", handleBrowserMessage);
    };
  }, []);

  async function respondMcpApproval(approvalId: string, approved: boolean) {
    if (resolvedMcpApprovalsRef.current.has(approvalId) || pendingMcpApprovalsRef.current.has(approvalId)) return;
    pendingMcpApprovalsRef.current.add(approvalId);
    try {
      await invokeBackend<void>("respond_mcp_approval", { approvalId, approved });
      rememberResolvedMcpApproval(resolvedMcpApprovalsRef.current, approvalId);
      setMcpApprovals((current) => mergeMcpApprovals(
        current.filter((request) => request.id !== approvalId),
        [],
        Date.now(),
        resolvedMcpApprovalsRef.current,
        pendingMcpApprovalsRef.current,
      ));
    } finally {
      pendingMcpApprovalsRef.current.delete(approvalId);
    }
  }

  function expireMcpApproval(approvalId: string) {
    rememberResolvedMcpApproval(resolvedMcpApprovalsRef.current, approvalId);
    setMcpApprovals((current) => mergeMcpApprovals(
      current.filter((request) => request.id !== approvalId),
      [],
      Date.now(),
      resolvedMcpApprovalsRef.current,
      pendingMcpApprovalsRef.current,
    ));
  }

  async function refresh() {
    const gate = sessionSummaryRefreshGateRef.current;
    const token = gate.replace("summaries");
    const supplementalHydration = Promise.all([
      hydrateStartupValue("transfers", () => readStartupValue("list_transfers", emptyTransfers), setTransfers, true),
      hydrateStartupValue("grants", () => readStartupValue("list_mcp_grants", emptyGrants), setGrants, true),
      hydrateStartupValue("host-keys", () => readStartupValue("list_host_keys", emptyHostKeys), setHostKeys, true),
      hydrateStartupValue("one-keys", () => readStartupValue("list_one_keys", []), setOneKeys, true),
      hydrateStartupValue("serial-ports", () => readStartupValue("list_serial_ports", []), setSerialPorts, true),
    ]);
    try {
      const nextSessions = isBackendAvailable()
        ? await invokeBackend<SessionSummary[]>("list_sessions", {})
        : emptySessions;
      if (gate.isCurrent("summaries", token)) {
        restoreTerminalInputSessions(nextSessions);
        sessionsSignatureRef.current = sessionsSignature(nextSessions);
        const snapshot = cloneSessionSummaries(nextSessions);
        setSessions(snapshot);
        const restored = reconcileWorkspaceSnapshot({
          version: 4,
          root: workspaceRootRef.current,
          activePaneId: activePaneIdRef.current,
          activeId: activeIdRef.current,
          tabColors: tabColorsRef.current,
        }, nextSessions.map((session) => session.profile.id), {
          fallbackToFirst: !workspaceWindowId,
        });
        setWorkspaceRoot(restored.root);
        setActivePaneId(restored.activePaneId);
        setActiveId(restored.activeId);
        setTabColors(restored.tabColors);
      } else {
        void refreshSessionSummaries();
      }

      await supplementalHydration;

      if (!gate.isCurrent("summaries", token)) return;
      const visible = new Set(workspacePaneLeaves(workspaceRootRef.current).map(pane => workspacePaneActiveView(pane).sessionId));
      if (activeIdRef.current) visible.add(activeIdRef.current);
      await Promise.all([...visible].map(async sessionId => {
        if (gate.isCurrent("summaries", token)) await refreshActiveLog(sessionId, 160);
      }));
    } catch (error) {
      if (gate.isCurrent("summaries", token)) {
        setNotice({ diagnostic: true, title: t("failed-to-load-sessions"), message: formatError(error) });
        if (isBackendAvailable()) {
          if (sessionRefreshRetryRef.current !== null) window.clearTimeout(sessionRefreshRetryRef.current);
          sessionRefreshRetryRef.current = window.setTimeout(() => {
            sessionRefreshRetryRef.current = null;
            void refresh();
          }, 1_000);
        }
      }
    } finally {
      gate.finish("summaries", token);
    }
  }

  async function refreshPortableVaultStatus() {
    if (!isBackendAvailable()) {
      setPortableVaultStatusReady(true);
      return;
    }
    try {
      const next = await invokeBackend<PortableVaultStatus>("portable_vault_status", {});
      setPortableVaultStatus(next);
    } catch {
      // The key manager remains the authoritative retryable surface.
    } finally {
      setPortableVaultStatusReady(true);
    }
  }

  async function hydrateStartupValue<T>(
    domain: StartupHydrationDomain,
    load: () => Promise<T>,
    apply: (value: T) => void,
    replace = false,
  ) {
    const gate = startupHydrationGateRef.current;
    const token = replace ? gate.replace(domain) : gate.begin(domain);
    if (token === null) return;
    try {
      const value = await load();
      if (!gate.isCurrent(domain, token)) {
        void hydrateStartupValue(domain, load, apply);
        return;
      }
      apply(value);
    } catch {
      if (!gate.isCurrent(domain, token)) void hydrateStartupValue(domain, load, apply);
    } finally {
      gate.finish(domain, token);
    }
  }

  function readStartupValue<T>(command: string, fallback: T): Promise<T> {
    return isBackendAvailable() ? invokeBackend<T>(command, {}) : Promise.resolve(fallback);
  }

  async function refreshActiveLog(sessionId: string, limit = 600) {
    if (!sessionsRef.current.some((session) => session.profile.id === sessionId)) return;
    touchCachedSessionLog(sessionId);
    const gate = activeLogRefreshGateRef.current;
    const token = gate.begin(sessionId);
    if (token === null) return;
    try {
      const nextLog = await invokeBackend<SessionEvent[]>("tail_log", { sessionId, limit });
      if (!gate.isCurrent(sessionId, token)) return;
      const signature = logSignature(nextLog);
      if (logSignatureRef.current[sessionId] === signature) return;
      // Persisted log hydration is secondary to the xterm live path. Keeping
      // it in a transition prevents a 600-event snapshot from delaying input.
      startTransition(() => {
        updateCachedSessionLog(sessionId, () => nextLog);
      });
    } catch {
      // Polling failures retain the last valid log snapshot.
    } finally {
      gate.finish(sessionId, token);
    }
  }

  function replaceSessionLog(sessionId: string, nextLog: SessionEvent[]) {
    activeLogRefreshGateRef.current.invalidate(sessionId);
    updateCachedSessionLog(sessionId, () => nextLog);
  }

  async function refreshSessionSummaries() {
    const gate = sessionSummaryRefreshGateRef.current;
    const token = gate.begin("summaries");
    if (token === null) return;
    try {
      const nextSessions = await invokeBackend<SessionSummary[]>("list_sessions", {});
      if (!gate.isCurrent("summaries", token)) return;
      restoreTerminalInputSessions(nextSessions);
      const signature = sessionsSignature(nextSessions);
      if (sessionsSignatureRef.current === signature) return;
      sessionsSignatureRef.current = signature;
      const snapshot = reconcileSessionSummaries(sessionsRef.current, nextSessions);
      setSessions(snapshot);
      saveLocalSessionSummaries(snapshot);
    } catch {
      // Polling failures retain the last valid session snapshot.
    } finally {
      gate.finish("summaries", token);
    }
  }
  const paneSessions = useMemo(() => {
    const ids = workspacePaneLeaves(workspaceRoot).map((pane) => workspacePaneActiveView(pane).sessionId);
    const resolvedIds = ids.length ? ids : [activeId];
    return resolvedIds
      .map((id) => sessions.find((session) => session.profile.id === id))
      .filter((session): session is SessionSummary => Boolean(session));
  }, [activeId, sessions, workspaceRoot]);

  const syncInputCandidates = useMemo<SyncInputCandidate[]>(() => (
    paneSessions.map((session) => ({
      id: session.profile.id,
      kind: session.profile.kind,
      connected: session.runtime.status === "connected",
    }))
  ), [paneSessions]);
  syncInputSettingsRef.current = syncInputSettings;
  syncInputCandidatesRef.current = syncInputCandidates;

  const syncInputTargetCount = useMemo(() => resolveSyncInputTargets(
    activeId,
    syncInputCandidates,
    syncInputSettings,
  ).length, [activeId, syncInputCandidates, syncInputSettings]);

  function handleMenuAction(item: MenuItem | "session-search") {
    const renderedActiveId = active?.profile.id ?? "";
    const activeSnapshotStale = renderedActiveId !== activeIdRef.current;
    const currentActive = active?.profile.id === activeIdRef.current
      ? sessionsRef.current.find((session) => session.profile.id === activeIdRef.current)
      : undefined;
    const terminalKeyMode = terminalKeyModeMenuItems[item];
    const sessionBoundItem = terminalKeyMode || [
      "find",
      "free-input",
      "go-to-line",
      "export-terminal-text",
      "export-terminal-text-to",
      "export-selected-text",
      "start-session",
      "reconnect-session",
      "close-session-2",
      "session-settings",
      "port-forwarding",
      "triggers",
      "sysmon",
      "serial-analyzer",
      "tmux",
      "transfer-tasks",
      "duplicate-session",
    ].includes(item);
    if (activeSnapshotStale && sessionBoundItem) return;
    const workspacePanel = workspacePanelMenuItems[item];
    if (workspacePanel) {
      if (window.innerWidth <= 760 && workspacePanel !== "statusBar") {
        const dock = workspaceDockIds.find((candidate) => workspaceDockLayout[candidate].includes(workspacePanel)) ?? "left";
        if (!focusMode && mobileDockDrawer === dock && activeDockPanels[dock] === workspacePanel) {
          setMobileDockDrawer(null);
          return;
        }
        if (focusMode) setFocusMode(false);
        setWorkspacePanelVisible(workspacePanel, true);
        setMobileDockDrawer(dock);
        return;
      }
      const visible = focusMode || !workspacePanels[workspacePanel];
      if (focusMode) setFocusMode(false);
      setWorkspacePanelVisible(workspacePanel, visible);
      return;
    }
    if (item === "terminal-settings") {
      setTerminalSettingsInitialPage("application");
      setDialog("terminal");
      return;
    }
    if (item === "quick-commands") {
      setUtilityDialog("quick-commands");
      return;
    }
    if (item === "custom-scripts") {
      setUtilityDialog("custom-scripts");
      return;
    }
    if (item === "one-keys") {
      setUtilityDialog("one-keys");
      return;
    }
    if (item === "mcp-bridge") {
      setUtilityDialog("mcp");
      return;
    }
    if (item === "about-portmate") {
      setUtilityDialog("about");
      return;
    }
    if (item === "check-for-updates") {
      setUtilityDialog("updates");
      return;
    }
    if (item === "easytier-network") {
      setUtilityDialog("easytier");
      return;
    }
    if (item === "log-manager") {
      setUtilityDialog("logs");
      return;
    }
    if (item === "find") {
      if (currentActive) requestTerminalSearch();
      else setNotice({ title: t("find"), message: t("open-a-terminal-session-first") });
      return;
    }
    if (item === "free-input") {
      if (currentActive) requestTerminalFreeInput();
      else setNotice({ title: t("free-input"), message: t("open-a-terminal-session-first") });
      return;
    }
    if (item === "quick-bar") {
      if (focusMode) {
        setFocusMode(false);
        setQuickBarVisible(true);
      } else {
        setQuickBarVisible((visible) => !visible);
      }
      return;
    }
    if (item === "session-search") {
      setSearchDialog({ mode: "sessions", query: "" });
      setUtilityDialog("search");
      return;
    }
    if (item === "go-to-line") {
      if (currentActive) requestTerminalGotoLine();
      else setNotice({ title: t("go-to-line"), message: t("open-a-terminal-session-first") });
      return;
    }
    if (item === "export-terminal-text" || item === "export-terminal-text-to" || item === "export-selected-text") {
      void exportTerminalText(
        item === "export-selected-text" ? "selection" : "buffer",
        undefined,
        item === "export-terminal-text-to" ? "choose" : "default",
      );
      return;
    }
    if (item === "focus-mode") {
      setFocusMode((current) => !current);
      return;
    }
    if (item === "lock-screen") {
      lockScreen("manual");
      return;
    }
    if (terminalKeyMode) {
      setActiveWorkspaceViewKeyMode(terminalKeyMode);
      return;
    }
    if (item === "synchronized-input") {
      updateSyncInput(!syncInputRef.current);
      return;
    }
    if (item === "block-selection") {
      setBlockSelection((current) => !current);
      return;
    }
    if (item === "local-terminal" || item === "elevated-local-terminal") {
      void openLocalTerminal(item === "elevated-local-terminal");
      return;
    }
    if (item === "new-session") {
      openSessionProfileDialog(createSessionDraft(), null, "session");
      return;
    }
    if (item === "import-sessions") {
      setUtilityDialog("session-import");
      return;
    }
    if (item === "new-workspace-window") {
      void openNewWorkspaceWindow();
      return;
    }
    if (item === "start-session") {
      if (currentActive) void connectSession(currentActive.profile.id);
      return;
    }
    if (item === "reconnect-session") {
      if (currentActive) void reconnectSession(currentActive.profile.id);
      return;
    }
    if (item === "close-session-2") {
      if (currentActive) void disconnectSession(currentActive.profile.id);
      return;
    }
    if (item === "session-settings") {
      if (!currentActive) return;
      openSessionProfileDialog(currentActive.profile, currentActive.profile, "session");
      return;
    }
    if (["port-forwarding", "triggers", "key-manager"].includes(item)) {
      if (item === "port-forwarding") {
        if (!currentActive || !isSshLikeProfile(currentActive.profile) || currentActive.runtime.status !== "connected") {
          setNotice({ title: t("port-forwarding"), message: t("select-a-saved-connected-ssh-tmux-session-before-creating") });
          return;
        }
        setUtilityDialog("tunnel");
        return;
      }
      if (item === "triggers") {
        if (!currentActive) return;
        openSessionProfileDialog(currentActive.profile, currentActive.profile, "triggers");
        return;
      }
      setUtilityDialog("keys");
      return;
    }
    if (item === "sysmon") {
      if (!currentActive) {
        setNotice({ title: t("sysmon"), message: t("select-a-session-first") });
        return;
      }
      setUtilityDialog("sysmon");
      return;
    }
    if (item === "serial-analyzer") {
      if (!currentActive || currentActive.profile.connection.kind !== "serial") {
        setNotice({ title: t("serial-analyzer"), message: t("select-a-serial-session-first") });
        return;
      }
      void openSerialAnalyzer(currentActive);
      return;
    }
    if (item === "tmux") {
      if (!currentActive || !isSshLikeProfile(currentActive.profile) || currentActive.runtime.status !== "connected") {
        setNotice({ title: t("tmux"), message: t("select-a-connected-ssh-tmux-session-before-managing-tmux") });
        return;
      }
      setUtilityDialog("tmux");
      return;
    }
    if (item === "transfer-tasks") {
      if (!currentActive) {
        setNotice({ title: t(item), message: t("select-a-session-first") });
        return;
      }
      setUtilityDialog("transfer");
      return;
    }
    if (item === "duplicate-session") {
      if (currentActive) duplicateSessionFromContext(currentActive.profile.id);
      return;
    }
    if (item === "restore-layout") {
      restoreWorkspaceLayout();
      return;
    }

    setNotice({ title: t(item), message: t("unknown-menu-item") });
  }

  function openAppContextMenu(event: ReactMouseEvent, sessionId?: string, orderedIds?: readonly string[]) {
    const target = event.target instanceof Element ? event.target : null;
    const terminalHost = target?.closest<HTMLElement>(".terminal-host");
    if (!sessionId && !terminalHost) {
      if (target?.closest(
        "input, textarea, select, [contenteditable=\"true\"], .wind-menu, .status-bar, .quick-command-bar, .workspace-dock-tabs, .panel-fileManager, .panel-history, .panel-sysmon, .panel-sender, .file-row, .panel-filter, .explorer-grouping",
      )) {
        return;
      }
    }
    event.preventDefault();
    event.stopPropagation();
    const paneElement = terminalHost?.closest<HTMLElement>(".terminal-pane[data-pane-id]");
    const pane = paneElement?.dataset.paneId
      ? findWorkspacePane(workspaceRootRef.current, paneElement.dataset.paneId)
      : undefined;
    const view = pane ? workspacePaneActiveView(pane) : undefined;
    const nextSessionId = sessionId ?? (activeIdRef.current || sessionsRef.current[0]?.profile.id || null);
    if (terminalHost && pane && view) {
      activateWorkspacePane(pane.id, view.id);
      setOpenMenu(null);
      setWorkspaceViewContextMenu(null);
      setContextMenu({
        kind: "terminal",
        x: event.clientX,
        y: event.clientY,
        paneId: pane.id,
        viewId: view.id,
        sessionId: view.sessionId,
        alternate: terminalHost.dataset.terminalBuffer === "alternate",
        hasSelection: terminalHost.dataset.terminalHasSelection === "true",
      });
      return;
    }
    if (sessionId) {
      activateSession(sessionId);
    }
    setOpenMenu(null);
    setWorkspaceViewContextMenu(null);
    setContextMenu({ kind: "session", x: event.clientX, y: event.clientY, sessionId: nextSessionId, orderedIds });
  }

  function contextSession(sessionId?: string | null) {
    const targetId = sessionId ?? contextMenu?.sessionId ?? activeIdRef.current;
    return sessionsRef.current.find((session) => session.profile.id === targetId);
  }

  function currentWorkspaceTarget(target?: {
    paneId?: string | null;
    viewId?: string | null;
    sessionId?: string | null;
  }): CurrentWorkspaceTarget | undefined {
    const panes = workspacePaneLeaves(workspaceRootRef.current);
    const pane = target?.paneId
      ? panes.find((candidate) => candidate.id === target.paneId)
      : target?.viewId
        ? panes.find((candidate) => candidate.views.some((view) => view.id === target.viewId))
        : panes.find((candidate) => candidate.id === activePaneIdRef.current);
    const view = target?.viewId
      ? pane?.views.find((candidate) => candidate.id === target.viewId)
      : pane ? workspacePaneActiveView(pane) : undefined;
    if (!pane || !view || (target?.sessionId && view.sessionId !== target.sessionId)) return undefined;
    const session = sessionsRef.current.find((candidate) => candidate.profile.id === view.sessionId);
    return session ? { pane, view, session } : undefined;
  }

  async function mutateSessionProfileFromContext(
    sessionId: string | null | undefined,
    title: string,
    createProfile: (profile: SessionProfile) => Promise<SessionProfile | null> | SessionProfile | null,
    activateWorkspace = true,
    successMessage?: (saved: SessionSummary) => string,
  ) {
    const session = contextSession(sessionId);
    if (!session) return;
    const profileId = session.profile.id;
    const token = beginProfileShortcutOperation(profileId);
    if (token === null) return;
    const gate = profileShortcutOperationGateRef.current;
    try {
      const profile = await createProfile(session.profile);
      if (!profile || !gate.isCurrent(profileId, token)) return;
      const saved = await saveProfile(profile, session.profile);
      if (!gate.isCurrent(profileId, token)) return;
      applySavedSession(saved, activateWorkspace);
      if (successMessage) setNotice({ title, message: successMessage(saved) });
    } catch (error) {
      if (gate.isCurrent(profileId, token)) {
        setNotice({ diagnostic: true, title: t("failed", [title]), message: formatError(error) });
      }
    } finally {
      finishProfileShortcutOperation(profileId, token);
    }
  }

  async function renameSessionFromContext(sessionId?: string | null) {
    await mutateSessionProfileFromContext(sessionId, t("rename-session"), async (profile) => {
      const nextName = await requestAppPrompt({
        title: t("rename-session"),
        label: t("tab-name"),
        defaultValue: profile.name,
      });
      return nextName?.trim() ? { ...profile, name: nextName.trim() } : null;
    });
  }

  async function moveSessionToGroupFromContext(sessionId?: string | null) {
    await mutateSessionProfileFromContext(sessionId, t("move-session-group"), async (profile) => {
      const nextGroup = await requestAppPrompt({
        title: t("move-session-group"),
        label: t("move-to-group"),
        defaultValue: profile.group || "Sessions",
      });
      return nextGroup === null
        ? null
        : { ...profile, group: nextGroup.trim() || "Sessions" };
    });
  }

  async function saveSessionFromContext(sessionId?: string | null, activateWorkspace = true) {
    await mutateSessionProfileFromContext(
      sessionId,
      t("save-session"),
      prepareSessionProfile,
      activateWorkspace,
      (saved) => t("saved", [saved.profile.name]),
    );
  }

  function duplicateSessionFromContext(sessionId?: string | null) {
    const session = contextSession(sessionId);
    if (!session) {
      openNewSessionDialog();
      return;
    }
    const duplicate = cloneSessionProfile(session.profile);
    duplicate.id = createSessionId();
    duplicate.name = t("copy-2", [session.profile.name]);
    duplicate.connection = isolateDuplicatedConnection(duplicate.id, duplicate.connection);
    openSessionProfileDialog(duplicate, null, "session");
  }

  function openSessionSettingsFromContext(sessionId?: string | null) {
    const session = sessionsRef.current.find(item => item.profile.id === sessionId);
    if (session) openSessionProfileDialog(session.profile, session.profile, "session");
  }

  async function writeSessionClipboardText(title: string, text: string) {
    try {
      if (!navigator.clipboard?.writeText) throw new Error(t("writing-to-the-system-clipboard-is-unavailable-in-this"));
      await navigator.clipboard.writeText(text);
    } catch (error) {
      setNotice({ diagnostic: true, title: t("failed", [title]), message: formatError(error) });
    }
  }

  function copySessionNameFromContext(sessionId?: string | null) {
    const session = contextSession(sessionId);
    if (!session) return;
    void writeSessionClipboardText(t("copy-session-name"), session.profile.name);
  }

  function copySessionUrlFromContext(sessionId?: string | null) {
    const session = contextSession(sessionId);
    if (!session) return;
    const url = `portmate://sessions/${encodeURIComponent(session.profile.id)}?kind=${encodeURIComponent(session.profile.kind)}&endpoint=${encodeURIComponent(describeProfileEndpoint(session.profile))}`;
    void writeSessionClipboardText(t("copy-session-url"), url);
  }

  async function exportTerminalText(
    source: TerminalTextExportSource,
    target?: { sessionId: string; viewId: string },
    destination: "default" | "choose" = "default",
  ) {
    const current = currentWorkspaceTarget(target);
    const title = destination === "choose"
      ? t("export-terminal-text-to")
      : source === "selection" ? t("export-selected-text") : t("export-terminal-text");
    if (!current) {
      if (!target) setNotice({ title, message: t("open-a-terminal-view-first") });
      return;
    }
    const { session, view: { id: viewId } } = current;
    const token = beginTerminalExportOperation(viewId);
    if (token === null) return;
    const gate = terminalExportOperationGateRef.current;
    try {
      const destinationPath = destination === "choose" && isBackendAvailable()
        ? await chooseTerminalTextExportPath(
          terminalPrefs.terminalTextExportDirectory,
          terminalTextExportFileName(session.profile.name, source),
        )
        : null;
      if (!gate.isCurrent(viewId, token)) return;
      if (destination === "choose" && isBackendAvailable() && destinationPath === null) return;
      const payload = await requestTerminalTextExport({ sessionId: session.profile.id, viewId, source });
      if (!gate.isCurrent(viewId, token)) return;
      if (isBackendAvailable()) {
        const result = await invokeBackend<ExportTerminalTextResult>("export_terminal_text", {
          request: terminalTextExportRequest(payload, terminalPrefs.terminalTextExportDirectory, destinationPath),
        });
        if (!gate.isCurrent(viewId, token)) return;
        setNotice({
          title,
          message: t("lines-sha-256", [formatBytes(result.size), payload.lineCount, result.sha256.slice(0, 16), result.path]),
        });
      } else {
        const { downloadTerminalText } = await import("./terminal-export-download");
        if (!gate.isCurrent(viewId, token)) return;
        const fileName = downloadTerminalText(payload.text, session.profile.name, source);
        setNotice({ title, message: t("downloaded-lines", [fileName, formatBytes(payload.bytes), payload.lineCount]) });
      }
    } catch (error) {
      if (gate.isCurrent(viewId, token)) setNotice({ diagnostic: true, title, message: formatError(error) });
    } finally {
      finishTerminalExportOperation(viewId, token);
    }
  }

  async function runTerminalSelectionAction(
    action: TerminalSelectionAction,
    title: string,
    target?: { sessionId: string; viewId: string },
  ) {
    const current = currentWorkspaceTarget(target);
    if (!current) {
      if (!target) setNotice({ title, message: t("open-a-terminal-view-first") });
      return;
    }
    const commandTarget = {
      paneId: current.pane.id,
      sessionId: current.session.profile.id,
      viewId: current.view.id,
    };
    try {
      const { executeTerminalSelectionAction } = await import("./terminal-selection-event");
      if (!currentWorkspaceTarget(commandTarget)) return;
      await executeTerminalSelectionAction({ sessionId: commandTarget.sessionId, viewId: commandTarget.viewId, action });
    } catch (error) {
      if (currentWorkspaceTarget(commandTarget)) setNotice({ diagnostic: true, title, message: formatError(error) });
    }
  }

  async function searchTerminalOnline(target?: { sessionId: string; viewId: string }) {
    const current = currentWorkspaceTarget(target);
    if (!current) {
      if (!target) setNotice({ title: t("search-online"), message: t("open-a-terminal-view-first") });
      return;
    }
    const commandTarget = {
      paneId: current.pane.id,
      sessionId: current.session.profile.id,
      viewId: current.view.id,
    };
    try {
      const { executeTerminalOnlineSearch } = await import("./terminal-selection-event");
      if (!currentWorkspaceTarget(commandTarget)) return;
      await executeTerminalOnlineSearch({
        sessionId: commandTarget.sessionId,
        viewId: commandTarget.viewId,
        fallback: current.session.lastLine,
      });
    } catch (error) {
      if (currentWorkspaceTarget(commandTarget)) setNotice({ diagnostic: true, title: t("search-online"), message: formatError(error) });
    }
  }

  async function runTerminalBufferAction(
    action: TerminalBufferAction,
    title: string,
    target?: { sessionId: string; viewId: string },
  ) {
    const current = currentWorkspaceTarget(target);
    if (!current) {
      if (!target) setNotice({ title, message: t("open-a-terminal-view-first") });
      return;
    }
    const commandTarget = {
      paneId: current.pane.id,
      sessionId: current.session.profile.id,
      viewId: current.view.id,
    };
    try {
      const { executeTerminalBufferAction } = await import("./terminal-buffer-event");
      if (!currentWorkspaceTarget(commandTarget)) return;
      await executeTerminalBufferAction({ sessionId: commandTarget.sessionId, viewId: commandTarget.viewId, action });
    } catch (error) {
      if (currentWorkspaceTarget(commandTarget)) setNotice({ diagnostic: true, title, message: formatError(error) });
    }
  }

  function setTabColorFromContext(sessionId: string | null | undefined, color: string) {
    const session = contextSession(sessionId);
    if (!session) return;
    const profileId = session.profile.id;
    setTabColors((current) => {
      if (!color) {
        if (!(profileId in current)) return current;
        const next = { ...current };
        delete next[profileId];
        return next;
      }
      return { ...current, [profileId]: color };
    });
    setWorkspaceRoot((current) => {
      let next = current;
      for (const pane of workspacePaneLeaves(current)) {
        for (const view of pane.views) {
          if (view.sessionId === profileId) {
            next = setWorkspacePaneViewColor(next, pane.id, view.id, color);
          }
        }
      }
      return next;
    });
  }

  async function pasteFromClipboardIntoContext(sessionId?: string | null, viewId?: string) {
    const target = currentWorkspaceTarget({ sessionId, viewId });
    if (!target || target.session.runtime.status !== "connected") return;
    const id = target.session.profile.id;
    const epoch = captureTerminalInputEpoch(id);
    if (epoch === null) return;
    const current = () => terminalInputIsCurrent(id, epoch)
      && sessionsRef.current.find(session => session.profile.id === id)?.runtime.connectedSince === target.session.runtime.connectedSince;
    try {
      await pasteClipboardIntoTerminalView(id, target.view.id, current);
    } catch (error) {
      if (current()) setNotice({ title: t("paste"), message: formatError(error) });
    }
  }

  async function closeSessionsByIds(ids: string[]) {
    const failed: string[] = [];
    for (const id of ids) {
      const disconnected = await disconnectSession(id, false, false);
      if (!disconnected) failed.push(id);
    }
    if (failed.length) {
      setNotice({ title: t("disconnect-session"), message: t("failed-to-disconnect-sessions-the-others-were-disconnected", [failed.length]) });
    }
  }

  function invalidateDeletedSessionProfileOperations(profileId: string) {
    invalidateTerminalInputSession(profileId);
    directInputPumpRef.current?.reset(profileId);
    sessionSummaryRefreshGateRef.current.invalidate("summaries");
    connectionAttemptGateRef.current.invalidate(profileId);
    connectionCloseGateRef.current.invalidate(profileId);
    keyManagerProfileMutationGateRef.current.invalidate(profileId);
    sessionSettingsProfileMutationGateRef.current.invalidate(profileId);
    invalidateProfileShortcutOperation(profileId);
    invalidateTerminalExportsForSession(profileId);
    const detachedViewIds = workspacePaneLeaves(workspaceRootRef.current)
      .flatMap((pane) => pane.views)
      .filter((view) => view.sessionId === profileId)
      .map((view) => view.id);
    invalidateWorkspaceViewDetachOperations(detachedViewIds);
    setDisconnectingSessionIds((current) => {
      if (!current.has(profileId)) return current;
      const next = new Set(current);
      next.delete(profileId);
      return next;
    });
    cancelCredentialRequestsForSession(profileId);
    if (hostKeyPromptRef.current?.profile.id === profileId) {
      hostKeyPromptOperationGateRef.current.invalidateAll();
      setHostKeyPrompt(null);
    }
    serialControlOperationGateRef.current.invalidate(profileId);
    serialAnalyzerWindowOperationGateRef.current.invalidate(profileId);
    setSerialControlBusyIds((current) => {
      if (!current.has(profileId)) return current;
      const next = new Set(current);
      next.delete(profileId);
      return next;
    });
    activeLogRefreshGateRef.current.invalidate(profileId);
    sessionLogCacheBudgetRef.current.recency.delete(profileId);
    delete logSignatureRef.current[profileId];
    sessionsSignatureRef.current = "";
  }

  function invalidateWorkspaceViewDetachOperations(viewIds?: readonly string[]) {
    const gate = detachedWindowOperationGateRef.current;
    if (viewIds === undefined) {
      gate.invalidateAll();
      setDetachingWorkspaceViewIds((current) => current.size ? new Set() : current);
      return;
    }
    if (!viewIds.length) return;
    const invalidated = new Set(viewIds);
    for (const viewId of invalidated) gate.invalidate(viewId);
    setDetachingWorkspaceViewIds((current) => {
      const next = new Set([...current].filter((viewId) => !invalidated.has(viewId)));
      return next.size === current.size ? current : next;
    });
  }

  function applyDeletedSessionProfile(response: DeleteSessionProfileResponse) {
    const profileId = response.deletedProfileId;
    const remainingSessionIds = response.sessions.map((session) => session.profile.id);
    const reconciled = reconcileWorkspaceSnapshot({
      version: 4,
      root: workspaceRootRef.current,
      activePaneId: activePaneIdRef.current,
      activeId: activeIdRef.current,
      tabColors: tabColorsRef.current,
    }, remainingSessionIds, { fallbackToFirst: !workspaceWindowId });

    invalidateDeletedSessionProfileOperations(profileId);
    setSessions(response.sessions);
    saveLocalSessionSummaries(response.sessions);
    updateOneKeys(response.oneKeys);
    updateHostKeys(response.hostKeys);
    updateGrants(response.grants);
    const remainingLogs = removeSessionLogCacheEntry(
      profileId,
      sessionLogCacheBudgetRef.current,
    );
    setLogsState(() => remainingLogs);
    updateTransfers((current) => current.filter((transfer) => transfer.sessionId !== profileId));
    setMcpApprovals((current) => current.filter((approval) => approval.sessionId !== profileId));
    setClosedWorkspaceViews((current) => current.filter((closed) => closed.view.sessionId !== profileId));
    setTerminalPrefs((current) => ({
      ...current,
      startupSessions: current.startupSessions.filter((sessionId) => sessionId !== profileId),
    }));
    setWorkspaceRoot(reconciled.root);
    setActivePaneId(reconciled.activePaneId);
    setActiveId(reconciled.activeId);
    setTabColors(reconciled.tabColors);
    setZoomedPaneId((current) => current && findWorkspacePane(reconciled.root, current) ? current : "");
    setWorkspaceGroupMove(null);
    setWorkspaceViewRename(null);
    setWorkspaceViewContextMenu(null);
    if (draftExpectedProfileRef.current?.id === profileId) {
      draftExpectedProfileRef.current = null;
    }
    setDraft((current) => current.id === profileId ? createSessionDraft() : current);
  }

  async function deleteSessionFromContext(sessionId?: string | null) {
    const target = contextSession(sessionId);
    if (!target) return;
    const profileId = target.profile.id;
    const token = beginProfileShortcutOperation(profileId);
    if (token === null) return;
    const confirmed = await requestAppConfirm({
      title: t("delete-session-profile"),
      message: t("delete-session-profile-active-connections-will-be-disconnected-first", [target.profile.name]),
      confirmLabel: t("delete"),
      danger: true,
    });
    if (!confirmed || !profileShortcutOperationGateRef.current.isCurrent(profileId, token)) {
      finishProfileShortcutOperation(profileId, token);
      return;
    }

    pendingProfileDeletionRef.current.set(profileId, { token, profileName: target.profile.name });
    const gate = profileShortcutOperationGateRef.current;
    try {
      const response = isBackendAvailable()
        ? await invokeBackend<DeleteSessionProfileResponse>("delete_session_profile", { sessionId: profileId })
        : deleteSessionProfileFromClientState(profileId, { sessions: sessionsRef.current, oneKeys, hostKeys, grants });
      if (!gate.isCurrent(profileId, token)) return;
      pendingProfileDeletionRef.current.delete(profileId);
      applyDeletedSessionProfile(response);
      setNotice({ title: t("session-deleted"), message: t("deleted-disk-logs-remain-available-in-the-log-manager", [target.profile.name]) });
    } catch (error) {
      if (gate.isCurrent(profileId, token)) {
        pendingProfileDeletionRef.current.delete(profileId);
        setNotice({ diagnostic: true, title: t("failed-to-delete-session"), message: formatError(error) });
      }
    } finally {
      if (pendingProfileDeletionRef.current.get(profileId)?.token === token) {
        pendingProfileDeletionRef.current.delete(profileId);
      }
      finishProfileShortcutOperation(profileId, token);
    }
  }

  function closeSideSessionsFromContext(sessionId?: string | null, orderedIds?: readonly string[]) {
    const target = contextSession(sessionId);
    if (!target) return;
    const ids = orderedIds?.includes(target.profile.id)
      ? orderedIds
      : sessionsRef.current.map((session) => session.profile.id);
    const index = ids.indexOf(target.profile.id);
    if (index < 0) return;
    const belowIds = ids.slice(index + 1);
    void closeSessionsByIds(belowIds);
  }

  function handleContextMenuAction(action: SessionContextAction, sessionId?: string | null) {
    const orderedIds = contextMenu?.kind === "session" ? contextMenu.orderedIds : undefined;
    setContextMenu(null);
    const target = contextSession(sessionId);
    if (sessionId && !target) return;
    switch (action) {
      case "start":
        if (target) void connectSession(target.profile.id);
        return;
      case "sync-toggle":
        updateSyncInput(!syncInputRef.current);
        return;
      case "rename":
        void renameSessionFromContext(sessionId);
        return;
      case "duplicate":
        duplicateSessionFromContext(sessionId);
        return;
      case "paste":
        void pasteFromClipboardIntoContext(sessionId);
        return;
      case "copy-name":
        copySessionNameFromContext(sessionId);
        return;
      case "copy-url":
        copySessionUrlFromContext(sessionId);
        return;
      case "reconnect":
        if (target) void reconnectSession(target.profile.id);
        return;
      case "save":
        void saveSessionFromContext(sessionId);
        return;
      case "split-h":
        if (target) {
          splitWorkspace(
            workspaceSplitDirectionForVisualOrientation("horizontal"),
            "second",
            findWorkspacePaneBySession(workspaceRootRef.current, target.profile.id)?.id,
            target.profile.id,
          );
        }
        return;
      case "split-v":
        if (target) {
          splitWorkspace(
            workspaceSplitDirectionForVisualOrientation("vertical"),
            "second",
            findWorkspacePaneBySession(workspaceRootRef.current, target.profile.id)?.id,
            target.profile.id,
          );
        }
        return;
      case "move-group":
        void moveSessionToGroupFromContext(sessionId);
        return;
      case "close":
        if (target) void disconnectSession(target.profile.id);
        return;
      case "close-all":
        void closeSessionsByIds(sessionsRef.current.map((session) => session.profile.id));
        return;
      case "close-inactive":
        void closeSessionsByIds(sessionsRef.current
          .filter((session) => session.profile.id !== activeIdRef.current)
          .map((session) => session.profile.id));
        return;
      case "close-side":
        closeSideSessionsFromContext(sessionId, orderedIds);
        return;
      case "settings":
        openSessionSettingsFromContext(sessionId);
        return;
      case "delete-profile":
        void deleteSessionFromContext(sessionId);
        return;
      default:
        return;
    }
  }

  function handleTerminalContextMenuAction(
    action: TerminalContextAction,
    state: Extract<NonNullable<ContextMenuState>, { kind: "terminal" }>,
  ) {
    setContextMenu(null);
    const current = currentWorkspaceTarget(state);
    if (!current) return;
    activateWorkspacePane(current.pane.id, current.view.id);
    const target = { sessionId: current.session.profile.id, viewId: current.view.id };
    switch (action) {
      case "copy":
        void runTerminalSelectionAction("copy", t("copy"), target);
        return;
      case "paste":
        void pasteFromClipboardIntoContext(target.sessionId, target.viewId);
        return;
      case "find":
        window.requestAnimationFrame(() => {
          if (currentWorkspaceTarget({ ...target, paneId: current.pane.id })) requestTerminalSearch();
        });
        return;
      case "search-online":
        void searchTerminalOnline(target);
        return;
      case "clear-scrollback":
        void runTerminalBufferAction(action, t("clear-scrollback"), target);
        return;
      case "clear-screen":
        void runTerminalBufferAction(action, t("clear-screen"), target);
        return;
      case "clear-all":
        void runTerminalBufferAction(action, t("clear-screen-and-scrollback"), target);
        return;
      case "select-all":
        void runTerminalSelectionAction("select-all", t("select-all"), target);
        return;
      case "clear-selection":
        void runTerminalSelectionAction("clear", t("clear-selection"), target);
        return;
      case "export-buffer":
        void exportTerminalText("buffer", target);
        return;
      case "export-buffer-to":
        void exportTerminalText("buffer", target, "choose");
        return;
      case "export-selection":
        void exportTerminalText("selection", target);
        return;
      case "triggers": {
        openSessionProfileDialog(
          current.session.profile,
          current.session.profile,
          "triggers",
        );
        return;
      }
    }
  }

  function openNewSessionDialog() {
    openSessionProfileDialog(createSessionDraft(), null, "session");
  }

  async function openLocalTerminal(elevated = false) {
    const existing = sessionsRef.current.find((session) => matchesLocalTerminal(session.profile, elevated));
    if (existing) {
      activateSession(existing.profile.id);
      if (!["connected", "connecting", "reconnecting"].includes(existing.runtime.status)) {
        await connectSession(existing.profile.id, existing);
      }
      return;
    }
    const profile = prepareSessionProfile({
      ...createSessionDraft(),
      name: t(elevated ? "elevated-local-terminal" : "local-terminal"),
      kind: "shell",
      tags: [...createSessionDraft().tags, localTerminalTag(elevated)],
      connection: { ...createShellConnection(), elevated },
    });
    try {
      const saved = await saveProfile(profile, null);
      applySavedSession(saved);
      await connectSession(saved.profile.id, saved);
    } catch (error) {
      setNotice({ diagnostic: true, title: t("failed-to-open-local-terminal"), message: formatError(error) });
    }
  }

  function openSessionProfileDialog(
    nextDraft: SessionProfile,
    expectedProfile: SessionProfile | null,
    section: string,
  ) {
    setDraft(cloneSessionProfile(nextDraft));
    draftExpectedProfileRef.current = expectedProfile
      ? cloneSessionProfile(expectedProfile)
      : null;
    setSessionSettingsMode(expectedProfile ? "edit" : "create");
    setSessionSettingsSection(section);
    setDialog("session");
  }

  function activateSession(sessionId: string) {
    const currentRoot = workspaceRootRef.current;
    const currentActivePaneId = activePaneIdRef.current;
    const currentPane = findWorkspacePane(currentRoot, currentActivePaneId);
    const existingPane = currentPane?.sessionIds.includes(sessionId)
      ? currentPane
      : findWorkspacePaneBySession(currentRoot, sessionId);
    if (existingPane) {
      setWorkspaceRoot((current) => activateWorkspacePaneSession(current, existingPane.id, sessionId));
      setActivePaneId(existingPane.id);
      setActiveId(sessionId);
      setZoomedPaneId((current) => current ? existingPane.id : "");
      return;
    }
    if (!currentRoot) {
      const pane = createWorkspacePane(sessionId);
      setWorkspaceRoot(pane);
      setActivePaneId(pane.id);
    } else {
      const targetPane = currentPane ?? workspacePaneLeaves(currentRoot)[0];
      if (targetPane) {
        const nextRoot = addWorkspacePaneSession(currentRoot, targetPane.id, sessionId);
        if (nextRoot === currentRoot && !targetPane.sessionIds.includes(sessionId)) {
          setNotice({ title: t("failed-to-open-view"), message: t("each-group-supports-at-most-views", [MAX_WORKSPACE_GROUP_TABS]) });
          return;
        }
        setWorkspaceRoot(nextRoot);
        setActivePaneId(targetPane.id);
      }
    }
    setActiveId(sessionId);
  }

  function activateWorkspacePane(paneId: string, viewId: string) {
    const pane = findWorkspacePane(workspaceRootRef.current, paneId);
    const view = pane?.views.find((candidate) => candidate.id === viewId);
    if (!pane || !view) return;
    setWorkspaceRoot((current) => activateWorkspacePaneView(current, paneId, viewId));
    setActivePaneId(paneId);
    setActiveId(view.sessionId);
    setZoomedPaneId((current) => current ? paneId : "");
  }

  function cycleActiveWorkspaceView(offset: -1 | 1) {
    const pane = findWorkspacePane(workspaceRootRef.current, activePaneIdRef.current);
    const view = pane ? workspacePaneViewAtOffset(pane, offset) : undefined;
    if (!pane || !view) return;
    if (view.id !== pane.activeViewId) activateWorkspacePane(pane.id, view.id);
    focusWorkspacePaneInput(pane.id);
  }

  function setActiveWorkspaceViewKeyMode(
    keyMode: TerminalKeyMode,
    paneId?: string,
    viewId?: string,
  ) {
    const targetPaneId = paneId ?? activePaneIdRef.current;
    const targetViewId = viewId ?? findWorkspacePane(workspaceRootRef.current, targetPaneId)?.activeViewId;
    if (!targetPaneId || !targetViewId) return;
    setWorkspaceRoot((current) => setWorkspacePaneViewKeyMode(current, targetPaneId, targetViewId, keyMode));
    focusWorkspacePaneInput(targetPaneId);
  }

  function restoreWorkspaceLayout() {
    const currentSessions = sessionsRef.current;
    const targetSessionId = workspaceWindowId
      ? ""
      : currentSessions.some((session) => session.profile.id === activeIdRef.current)
        ? activeIdRef.current
        : currentSessions[0]?.profile.id ?? "";
    const root = targetSessionId ? createWorkspacePane(targetSessionId, "pane-default") : null;
    invalidateWorkspaceViewDetachOperations();
    invalidateAllTerminalExportOperations();
    setWorkspaceRoot(root);
    setActivePaneId(root?.id ?? "");
    setActiveId(targetSessionId);
    setWorkspacePanels({ ...defaultWorkspacePanelVisibility });
    setWorkspaceDockLayout({
      left: [...defaultWorkspaceDockLayout.left],
      right: [...defaultWorkspaceDockLayout.right],
      bottom: [...defaultWorkspaceDockLayout.bottom],
      active: { ...defaultWorkspaceDockLayout.active },
    });
    setWorkspaceDockSizes({ ...defaultWorkspaceDockSizes });
    setFocusMode(false);
    setZoomedPaneId("");
    setDraggedWorkspacePanel(null);
    setClosedWorkspaceViews([]);
    setQuickBarVisible(false);
    setWorkspaceGroupMove(null);
    setWorkspaceViewRename(null);
    setWorkspaceViewContextMenu(null);
    setContextMenu(null);
    setOpenMenu(null);
    clearWorkspaceDropIndicators();
  }

  function splitWorkspace(
    direction: WorkspaceSplitDirection,
    placement: WorkspaceSplitPlacement = "second",
    paneId?: string,
    sessionId?: string,
  ) {
    const currentSessions = sessionsRef.current;
    if (sessionId && !currentSessions.some((session) => session.profile.id === sessionId)) return;
    const currentActiveId = activeIdRef.current;
    const primaryId = sessionId
      ?? (currentSessions.some((session) => session.profile.id === currentActiveId) ? currentActiveId : currentSessions[0]?.profile.id);
    if (!primaryId) {
      openNewSessionDialog();
      return;
    }
    const currentRoot = workspaceRootRef.current;
    const targetPaneId = paneId ?? activePaneIdRef.current;
    const root = currentRoot ?? createWorkspacePane(primaryId, targetPaneId || createWorkspaceNodeId("pane"));
    const panes = workspacePaneLeaves(root);
    if (panes.length >= MAX_WORKSPACE_PANES) {
      setNotice({ title: t("split-pane"), message: t("at-most-panes-can-be-open-at-once", [MAX_WORKSPACE_PANES]) });
      return;
    }
    const targetPane = findWorkspacePane(root, targetPaneId)
      ?? findWorkspacePaneBySession(root, primaryId)
      ?? panes[0];
    if (!targetPane) return;
    const openSessionIds = new Set(panes.flatMap((pane) => pane.views.map((view) => view.sessionId)));
    const nextId = currentSessions.find((session) => !openSessionIds.has(session.profile.id))?.profile.id ?? primaryId;
    const nextRoot = splitWorkspacePane(
      root,
      targetPane.id,
      direction,
      nextId,
      createWorkspaceNodeId("pane"),
      createWorkspaceNodeId("split"),
      placement,
    );
    if (nextRoot === root) {
      setNotice({ title: t("split-pane"), message: t("nested-panes-support-at-most-levels", [MAX_WORKSPACE_DEPTH]) });
      return;
    }
    setWorkspaceRoot(nextRoot);
    setActivePaneId(targetPane.id);
    setActiveId(workspacePaneActiveView(targetPane).sessionId);
    setZoomedPaneId("");
  }

  function pushClosedWorkspaceViews(views: ClosedWorkspaceView[]) {
    if (!views.length) return;
    setClosedWorkspaceViews((current) => (
      [...current, ...views].slice(-MAX_CLOSED_WORKSPACE_VIEWS)
    ));
  }

  function duplicateActiveWorkspaceView(paneId?: string, viewId?: string) {
    const current = currentWorkspaceTarget({ paneId: paneId ?? activePaneIdRef.current, viewId });
    if (!current) return;
    const { pane, view: source } = current;
    if (pane.views.length >= MAX_WORKSPACE_GROUP_TABS) {
      setNotice({ title: t("duplicate-view"), message: t("each-group-supports-at-most-views", [MAX_WORKSPACE_GROUP_TABS]) });
      return;
    }
    const currentSessions = sessionsRef.current;
    const sessionName = current.session.profile.name;
    const baseTitle = source.title || sessionName;
    const labels = new Set(pane.views.map((view) => (
      view.title || currentSessions.find((session) => session.profile.id === view.sessionId)?.profile.name || t("session")
    )));
    let duplicateTitle = t("copy-2", [baseTitle]);
    let suffix = 2;
    while (labels.has(duplicateTitle)) {
      duplicateTitle = t("copy-3", [baseTitle, suffix]);
      suffix += 1;
    }
    const duplicateId = createWorkspaceNodeId("view");
    const currentRoot = workspaceRootRef.current;
    const nextRoot = duplicateWorkspacePaneView(currentRoot, pane.id, source.id, duplicateId, duplicateTitle);
    if (nextRoot === currentRoot) return;
    setWorkspaceRoot(nextRoot);
    setActivePaneId(pane.id);
    setActiveId(source.sessionId);
    focusWorkspacePaneInput(pane.id);
  }

  function openWorkspaceViewRename(paneId?: string, viewId?: string) {
    const current = currentWorkspaceTarget({ paneId: paneId ?? activePaneIdRef.current, viewId });
    if (!current) return;
    const { pane, view, session } = current;
    const sessionName = session.profile.name;
    setWorkspaceViewRename({
      paneId: pane.id,
      viewId: view.id,
      sessionId: session.profile.id,
      value: sessionName,
      sessionName,
      expectedProfile: cloneSessionProfile(session.profile),
    });
  }

  async function commitWorkspaceViewRename(useSessionName = false) {
    const request = workspaceViewRename;
    if (!request) return;
    const current = currentWorkspaceTarget(request);
    if (!current) return;
    const token = beginProfileShortcutOperation(request.sessionId);
    if (token === null) return;
    const gate = profileShortcutOperationGateRef.current;
    try {
      if (useSessionName) {
        clearSessionViewTitles(new Set([request.sessionId]));
      } else {
        const name = request.value.trim();
        if (!name) return;
        const saved = await saveProfile({ ...request.expectedProfile, name }, request.expectedProfile);
        if (!gate.isCurrent(request.sessionId, token)) return;
        applySavedSession(saved, false);
        // Also reset aliases when the submitted name already matches the Profile.
        clearSessionViewTitles(new Set([request.sessionId]));
      }
      setWorkspaceViewRename(value => value === request ? null : value);
      focusWorkspacePaneInput(request.paneId);
    } catch (error) {
      if (gate.isCurrent(request.sessionId, token)) {
        setNotice({ diagnostic: true, title: t("failed", [t("rename-session")]), message: formatError(error) });
      }
    } finally {
      finishProfileShortcutOperation(request.sessionId, token);
    }
  }

  function closeWorkspaceViewRename() {
    if (workspaceViewRename && profileShortcutOperationGateRef.current.isActive(workspaceViewRename.sessionId)) return;
    const paneId = workspaceViewRename?.paneId;
    setWorkspaceViewRename(null);
    if (paneId) focusWorkspacePaneInput(paneId);
  }

  function openWorkspaceViewContextMenu(paneId: string, viewId: string, x: number, y: number) {
    const current = currentWorkspaceTarget({ paneId, viewId });
    if (!current) return;
    const { pane, view } = current;
    activateWorkspacePane(pane.id, view.id);
    setOpenMenu(null);
    setContextMenu(null);
    setWorkspaceViewContextMenu({ x, y, paneId: pane.id, viewId: view.id });
  }

  function changeWorkspaceViewColor(paneId: string, viewId: string, color: string) {
    const current = currentWorkspaceTarget({ paneId, viewId });
    if (!current) return;
    const profileId = current.view.sessionId;
    setWorkspaceRoot((root) => setWorkspacePaneViewColor(root, paneId, viewId, color));
    setTabColors((colors) => {
      if (!color) {
        if (!(profileId in colors)) return colors;
        const next = { ...colors };
        delete next[profileId];
        return next;
      }
      return { ...colors, [profileId]: color };
    });
    setWorkspaceViewContextMenu(null);
    focusWorkspacePaneInput(paneId);
  }

  function closeWorkspaceViews(paneId: string, viewIds: string[]) {
    const currentRoot = workspaceRootRef.current;
    const panes = workspacePaneLeaves(currentRoot);
    const source = panes.find((pane) => pane.id === paneId);
    if (!source) return;
    const requested = new Set(viewIds);
    const closedViews = source.views
      .map((view, index) => ({ view, paneId, index }))
      .filter((item) => requested.has(item.view.id));
    if (!closedViews.length) return;
    const totalViewCount = panes.reduce((count, pane) => count + pane.views.length, 0);
    if (closedViews.length >= totalViewCount) {
      setNotice({ title: t("close-view"), message: t("the-workspace-must-retain-at-least-one-view") });
      return;
    }

    let nextRoot = currentRoot;
    for (const item of closedViews) {
      nextRoot = removeWorkspacePaneView(nextRoot, paneId, item.view.id);
    }
    if (nextRoot === currentRoot) return;
    const nextPanes = workspacePaneLeaves(nextRoot);
    const sourceIndex = panes.findIndex((pane) => pane.id === paneId);
    const currentActivePaneId = activePaneIdRef.current;
    const nextActive = nextPanes.find((pane) => pane.id === currentActivePaneId)
      ?? nextPanes[Math.min(Math.max(0, sourceIndex), nextPanes.length - 1)];
    if (!nextActive) return;
    for (const item of closedViews) invalidateTerminalExportOperation(item.view.id);
    invalidateWorkspaceViewDetachOperations(closedViews.map((item) => item.view.id));
    const shouldRefocus = nextActive.id !== currentActivePaneId
      || (paneId === currentActivePaneId && closedViews.some((item) => item.view.id === source.activeViewId));
    setWorkspaceRoot(nextRoot);
    setActivePaneId(nextActive.id);
    setActiveId(workspacePaneActiveView(nextActive).sessionId);
    setZoomedPaneId((current) => current && !findWorkspacePane(nextRoot, current) ? nextActive.id : current);
    pushClosedWorkspaceViews(closedViews);
    if (shouldRefocus) focusWorkspacePaneInput(nextActive.id);
  }

  function closeActiveWorkspaceView() {
    const pane = findWorkspacePane(workspaceRootRef.current, activePaneIdRef.current);
    if (pane) closeWorkspaceViews(pane.id, [pane.activeViewId]);
  }

  function closeOtherWorkspaceViews(paneId = activePaneIdRef.current, viewId?: string) {
    const pane = findWorkspacePane(workspaceRootRef.current, paneId);
    if (!pane) return;
    const activeViewId = viewId ?? pane.activeViewId;
    const viewIds = pane.views.filter((view) => view.id !== activeViewId).map((view) => view.id);
    if (!viewIds.length) {
      setNotice({ title: t("close-other-views"), message: t("there-are-no-other-views-in-this-group") });
      return;
    }
    closeWorkspaceViews(pane.id, viewIds);
  }

  function closeRightWorkspaceViews(paneId = activePaneIdRef.current, viewId?: string) {
    const pane = findWorkspacePane(workspaceRootRef.current, paneId);
    if (!pane) return;
    const activeIndex = pane.views.findIndex((view) => view.id === (viewId ?? pane.activeViewId));
    if (activeIndex < 0) return;
    const viewIds = pane.views.slice(activeIndex + 1).map((view) => view.id);
    if (!viewIds.length) {
      setNotice({ title: t("close-views-to-the-right"), message: t("there-are-no-views-to-the-right-of-the") });
      return;
    }
    closeWorkspaceViews(pane.id, viewIds);
  }

  function reopenClosedWorkspaceView() {
    const history = closedWorkspaceViewsRef.current;
    const currentSessions = sessionsRef.current;
    let historyIndex = history.length - 1;
    while (historyIndex >= 0 && !currentSessions.some((session) => session.profile.id === history[historyIndex].view.sessionId)) {
      historyIndex -= 1;
    }
    if (historyIndex < 0) {
      setClosedWorkspaceViews([]);
      setNotice({ title: t("reopen-closed-view"), message: t("there-are-no-closed-views-to-reopen") });
      return;
    }
    const closedView = history[historyIndex];
    const currentRoot = workspaceRootRef.current;
    const panes = workspacePaneLeaves(currentRoot);
    const candidateIds = [closedView.paneId, activePaneIdRef.current, ...panes.map((pane) => pane.id)];
    const target = candidateIds
      .filter((paneId, index) => paneId && candidateIds.indexOf(paneId) === index)
      .map((paneId) => panes.find((pane) => pane.id === paneId))
      .find((pane) => pane && (
        pane.views.length < MAX_WORKSPACE_GROUP_TABS
      ));
    if (!target || !currentRoot) {
      setNotice({ title: t("reopen-closed-view"), message: t("all-groups-have-reached-the-limit-of-views", [MAX_WORKSPACE_GROUP_TABS]) });
      return;
    }
    const insertionIndex = target.id === closedView.paneId
      ? closedView.index
      : target.views.length;
    const nextRoot = insertWorkspacePaneView(
      currentRoot,
      target.id,
      closedView.view,
      insertionIndex,
    );
    if (nextRoot === currentRoot) return;
    setWorkspaceRoot(nextRoot);
    setActivePaneId(target.id);
    setActiveId(closedView.view.sessionId);
    setZoomedPaneId((current) => current ? target.id : "");
    setClosedWorkspaceViews(history.slice(0, historyIndex));
    focusWorkspacePaneInput(target.id);
  }

  function handleWorkspaceViewContextAction(
    action: WorkspaceViewContextAction,
    paneId: string,
    viewId: string,
  ) {
    setWorkspaceViewContextMenu(null);
    const current = currentWorkspaceTarget({ paneId, viewId });
    if (!current) return;
    const { pane, view } = current;
    switch (action) {
      case "start":
        void connectSession(view.sessionId, undefined, false);
        return;
      case "disconnect":
        void disconnectSession(view.sessionId, false);
        return;
      case "sync-toggle":
        updateSyncInput(!syncInputRef.current);
        return;
      case "copy-name":
        copySessionNameFromContext(view.sessionId);
        return;
      case "copy-url":
        copySessionUrlFromContext(view.sessionId);
        return;
      case "reconnect":
        void reconnectSession(view.sessionId, false);
        return;
      case "save":
        void saveSessionFromContext(view.sessionId, false);
        return;
      case "export-buffer":
        void exportTerminalText("buffer", { sessionId: view.sessionId, viewId: view.id });
        return;
      case "export-buffer-to":
        void exportTerminalText("buffer", { sessionId: view.sessionId, viewId: view.id }, "choose");
        return;
      case "export-selection":
        void exportTerminalText("selection", { sessionId: view.sessionId, viewId: view.id });
        return;
      case "split-horizontal":
        splitWorkspace(workspaceSplitDirectionForVisualOrientation("horizontal"), "second", pane.id, view.sessionId);
        return;
      case "split-vertical":
        splitWorkspace(workspaceSplitDirectionForVisualOrientation("vertical"), "second", pane.id, view.sessionId);
        return;
      case "move-group":
        setWorkspaceGroupMove({ paneId: pane.id, mode: "view" });
        return;
      case "move-new-left":
        splitWorkspaceViewToGroup("vertical", "first", pane.id, view.id);
        return;
      case "move-new-right":
        splitWorkspaceViewToGroup("vertical", "second", pane.id, view.id);
        return;
      case "move-new-up":
        splitWorkspaceViewToGroup("horizontal", "first", pane.id, view.id);
        return;
      case "move-new-down":
        splitWorkspaceViewToGroup("horizontal", "second", pane.id, view.id);
        return;
      case "detach-pane":
        void detachWorkspacePane(pane.id);
        return;
      case "merge-group":
        setWorkspaceGroupMove({ paneId: pane.id, mode: "group" });
        return;
      case "swap-up":
        swapWorkspacePane("up", pane.id);
        return;
      case "swap-down":
        swapWorkspacePane("down", pane.id);
        return;
      case "swap-left":
        swapWorkspacePane("left", pane.id);
        return;
      case "swap-right":
        swapWorkspacePane("right", pane.id);
        return;
      case "toggle-zoom":
        toggleWorkspaceZoom(pane.id);
        return;
      case "close":
        closeWorkspaceViews(pane.id, [view.id]);
        return;
      case "close-other":
        closeOtherWorkspaceViews(pane.id, view.id);
        return;
      case "close-right":
        closeRightWorkspaceViews(pane.id, view.id);
        return;
      case "reopen":
        reopenClosedWorkspaceView();
        return;
      case "close-pane":
        closeWorkspacePane(pane.id);
        return;
      case "settings":
        openSessionSettingsFromContext(view.sessionId);
        return;
    }
  }

  function closeWorkspacePane(paneId?: string, recordHistory = true) {
    const currentRoot = workspaceRootRef.current;
    const currentActivePaneId = activePaneIdRef.current;
    const targetPaneId = paneId ?? currentActivePaneId;
    const panes = workspacePaneLeaves(currentRoot);
    if (panes.length <= 1 || !targetPaneId) return;
    const removedIndex = panes.findIndex((pane) => pane.id === targetPaneId);
    if (removedIndex < 0) return;
    const removedPane = panes[removedIndex];
    invalidateWorkspaceViewDetachOperations(removedPane.views.map((view) => view.id));
    const nextRoot = removeWorkspacePane(currentRoot, targetPaneId);
    const nextPanes = workspacePaneLeaves(nextRoot);
    const currentActive = nextPanes.find((pane) => pane.id === currentActivePaneId);
    const nextActive = currentActive ?? nextPanes[Math.min(removedIndex, nextPanes.length - 1)];
    setWorkspaceRoot(nextRoot);
    setActivePaneId(nextActive?.id ?? "");
    setActiveId(nextActive ? workspacePaneActiveView(nextActive).sessionId : activeIdRef.current);
    setZoomedPaneId((current) => current ? nextActive?.id ?? "" : "");
    if (recordHistory) {
      pushClosedWorkspaceViews(removedPane.views.map((view, index) => ({ view, paneId: targetPaneId, index })));
    }
  }

  function splitWorkspaceViewToGroup(
    direction: WorkspaceSplitDirection,
    placement: WorkspaceSplitPlacement,
    sourcePaneId = activePaneIdRef.current,
    sourceViewId?: string,
  ) {
    const currentRoot = workspaceRootRef.current;
    const panes = workspacePaneLeaves(currentRoot);
    const source = findWorkspacePane(currentRoot, sourcePaneId);
    if (!currentRoot || !source) return;
    if (source.views.length <= 1) {
      setNotice({ title: t("split-view-into-a-new-group"), message: t("this-group-must-retain-at-least-one-other-view") });
      return;
    }
    if (panes.length >= MAX_WORKSPACE_PANES) {
      setNotice({ title: t("split-view-into-a-new-group"), message: t("the-workspace-supports-at-most-groups", [MAX_WORKSPACE_PANES]) });
      return;
    }
    const newPaneId = createWorkspaceNodeId("pane");
    const activeView = source.views.find((view) => view.id === sourceViewId) ?? workspacePaneActiveView(source);
    const nextRoot = splitWorkspacePaneViewToGroup(
      currentRoot,
      source.id,
      activeView.id,
      direction,
      newPaneId,
      createWorkspaceNodeId("split"),
      placement,
    );
    if (nextRoot === currentRoot) {
      setNotice({ title: t("split-view-into-a-new-group"), message: t("nested-groups-support-at-most-levels", [MAX_WORKSPACE_DEPTH]) });
      return;
    }
    setWorkspaceRoot(nextRoot);
    setActivePaneId(newPaneId);
    setActiveId(activeView.sessionId);
    setZoomedPaneId("");
    focusWorkspacePaneInput(newPaneId);
  }

  function splitWorkspaceViewFromDrop(
    sourcePaneId: string,
    viewId: string,
    targetPaneId: string,
    edge: WorkspacePaneDirection,
  ) {
    const currentRoot = workspaceRootRef.current;
    const source = findWorkspacePane(currentRoot, sourcePaneId);
    const target = findWorkspacePane(currentRoot, targetPaneId);
    const view = source?.views.find((candidate) => candidate.id === viewId);
    if (!currentRoot || !source || !target || !view) return;
    if (sourcePaneId === targetPaneId && source.views.length <= 1) {
      setNotice({ title: t("drag-and-drop-view"), message: t("the-last-view-cannot-be-split-into-an-empty") });
      return;
    }
    const paneDelta = source.views.length > 1 ? 1 : 0;
    if (workspacePaneLeaves(currentRoot).length + paneDelta > MAX_WORKSPACE_PANES) {
      setNotice({ title: t("drag-and-drop-view"), message: t("the-workspace-supports-at-most-groups", [MAX_WORKSPACE_PANES]) });
      return;
    }
    const direction: WorkspaceSplitDirection = edge === "left" || edge === "right" ? "vertical" : "horizontal";
    const placement: WorkspaceSplitPlacement = edge === "left" || edge === "up" ? "first" : "second";
    const newPaneId = createWorkspaceNodeId("pane");
    const nextRoot = moveWorkspacePaneViewToNewGroup(
      currentRoot,
      sourcePaneId,
      targetPaneId,
      viewId,
      direction,
      newPaneId,
      createWorkspaceNodeId("split"),
      placement,
    );
    if (nextRoot === currentRoot) {
      setNotice({ title: t("drag-and-drop-view"), message: t("nested-groups-support-at-most-levels", [MAX_WORKSPACE_DEPTH]) });
      return;
    }
    setWorkspaceRoot(nextRoot);
    setActivePaneId(newPaneId);
    setActiveId(view.sessionId);
    setZoomedPaneId("");
    focusWorkspacePaneInput(newPaneId);
  }

  function moveWorkspaceView(sourcePaneId: string, targetPaneId: string) {
    const source = findWorkspacePane(workspaceRootRef.current, sourcePaneId);
    if (!source || sourcePaneId === targetPaneId) return;
    const activeView = workspacePaneActiveView(source);
    moveWorkspaceViewToIndex(sourcePaneId, activeView.id, targetPaneId, Number.POSITIVE_INFINITY);
  }

  function moveWorkspaceViewToIndex(
    sourcePaneId: string,
    viewId: string,
    targetPaneId: string,
    targetIndex: number,
  ) {
    const currentRoot = workspaceRootRef.current;
    const source = findWorkspacePane(currentRoot, sourcePaneId);
    const target = findWorkspacePane(currentRoot, targetPaneId);
    const view = source?.views.find((candidate) => candidate.id === viewId);
    if (!source || !target || !view) return;
    if (sourcePaneId !== targetPaneId && target.views.length >= MAX_WORKSPACE_GROUP_TABS) {
      setNotice({ title: t("move-view-to-group"), message: t("each-group-supports-at-most-views", [MAX_WORKSPACE_GROUP_TABS]) });
      return;
    }
    const nextRoot = moveWorkspacePaneView(currentRoot, sourcePaneId, targetPaneId, view.id, targetIndex);
    if (nextRoot === currentRoot) return;
    setWorkspaceRoot(nextRoot);
    setActivePaneId(targetPaneId);
    setActiveId(view.sessionId);
    setZoomedPaneId((current) => current ? targetPaneId : "");
    setWorkspaceGroupMove(null);
    focusWorkspacePaneInput(targetPaneId);
  }

  function mergeWorkspaceGroup(sourcePaneId: string, targetPaneId: string) {
    const currentRoot = workspaceRootRef.current;
    const source = findWorkspacePane(currentRoot, sourcePaneId);
    const target = findWorkspacePane(currentRoot, targetPaneId);
    if (!source || !target || sourcePaneId === targetPaneId) return;
    if (target.views.length + source.views.length > MAX_WORKSPACE_GROUP_TABS) {
      setNotice({ title: t("merge-current-group"), message: t("each-group-supports-at-most-views", [MAX_WORKSPACE_GROUP_TABS]) });
      return;
    }
    const nextRoot = mergeWorkspacePaneGroups(currentRoot, sourcePaneId, targetPaneId);
    if (nextRoot === currentRoot) return;
    setWorkspaceRoot(nextRoot);
    setActivePaneId(targetPaneId);
    setActiveId(workspacePaneActiveView(source).sessionId);
    setZoomedPaneId("");
    setWorkspaceGroupMove(null);
    focusWorkspacePaneInput(targetPaneId);
  }

  async function openNewWorkspaceWindow() {
    const windowId = createWorkspaceNodeId("pane")
      .replace(/^pane-/, "workspace-")
      .replace(/[^A-Za-z0-9_-]/g, "-");
    try {
      await openWorkspaceWindow(windowId);
    } catch (error) {
      setNotice({ diagnostic: true, title: t("failed-to-create-workspace-window"), message: formatError(error) });
    }
  }

  async function detachWorkspacePane(paneId?: string) {
    const panes = workspacePaneLeaves(workspaceRootRef.current);
    const pane = panes.find((item) => item.id === (paneId ?? activePaneIdRef.current));
    const activeView = pane ? workspacePaneActiveView(pane) : undefined;
    const session = activeView ? sessionsRef.current.find((item) => item.profile.id === activeView.sessionId) : undefined;
    if (!pane || !activeView || !session) return;
    if (panes.length <= 1 && pane.views.length <= 1) {
      setNotice({ title: t("move-to-new-window"), message: t("the-main-window-must-retain-at-least-one-pane") });
      return;
    }
    const gate = detachedWindowOperationGateRef.current;
    const token = gate.begin(activeView.id);
    if (token === null) return;
    setDetachingWorkspaceViewIds((current) => new Set(current).add(activeView.id));
    const request: DetachedPaneRequest = {
      windowId: createWorkspaceNodeId("pane").replace(/[^A-Za-z0-9_-]/g, "-"),
      ownerWindowId,
      paneId: pane.id,
      viewId: activeView.id,
      sessionId: activeView.sessionId,
      title: activeView.title,
      color: activeView.color,
      keyMode: activeView.keyMode,
    };
    try {
      const controller = await openDetachedPaneWindow(request, activeView.title || session.profile.name);
      if (!gate.isCurrent(activeView.id, token)) {
        await controller.close();
        return;
      }
      const committed = commitWorkspaceViewDetach(
        workspaceRootRef.current,
        activePaneIdRef.current,
        activeView.id,
        activeView.sessionId,
      );
      if (committed.status === "last-view") {
        await controller.close();
        setNotice({
          title: t("move-to-new-window"),
          message: t("the-workspace-layout-changed-while-creating-the-window-the"),
        });
        return;
      }
      if (committed.status === "detached") {
        workspaceRootRef.current = committed.root;
        activePaneIdRef.current = committed.activePaneId;
        setWorkspaceRoot(committed.root);
        setActivePaneId(committed.activePaneId);
        setActiveId(committed.activeId);
        setZoomedPaneId((current) => current ? committed.activePaneId : "");
        focusWorkspacePaneInput(committed.activePaneId);
      }
    } catch (error) {
      if (gate.isCurrent(activeView.id, token)) {
        setNotice({ diagnostic: true, title: t("failed-to-move-to-new-window"), message: formatError(error) });
      }
    } finally {
      if (gate.finish(activeView.id, token)) {
        setDetachingWorkspaceViewIds((current) => {
          if (!current.has(activeView.id)) return current;
          const next = new Set(current);
          next.delete(activeView.id);
          return next;
        });
      }
    }
  }

  async function openSerialAnalyzer(session: SessionSummary) {
    const currentSession = sessionsRef.current.find((candidate) => candidate.profile.id === session.profile.id);
    if (!currentSession || currentSession.profile.connection.kind !== "serial") return;
    const sessionId = currentSession.profile.id;
    const gate = serialAnalyzerWindowOperationGateRef.current;
    const token = gate.begin(sessionId);
    if (token === null) return;
    const isCurrent = () => gate.isCurrent(sessionId, token)
      && sessionsRef.current.some((candidate) => (
        candidate.profile.id === sessionId && candidate.profile.connection.kind === "serial"
      ));
    const request: SerialAnalyzerRequest = {
      windowId: createWorkspaceNodeId("pane").replace(/^pane-/, "serial-analyzer-").replace(/[^A-Za-z0-9_-]/g, "-"),
      ownerWindowId,
      sessionId,
    };
    try {
      const { openSerialAnalyzerWindow } = await import("./serial-analyzer-window");
      const latestSession = sessionsRef.current.find((candidate) => candidate.profile.id === request.sessionId);
      if (!isCurrent() || !latestSession || latestSession.profile.connection.kind !== "serial") return;
      const controller = await openSerialAnalyzerWindow(request, latestSession.profile.name, isCurrent);
      if (!isCurrent()) {
        try {
          await controller.close();
        } catch (error) {
          setNotice({ diagnostic: true, title: t("failed-to-close-stale-serial-analyzer"), message: formatError(error) });
        }
      }
    } catch (error) {
      if (isCurrent()) setNotice({ diagnostic: true, title: t("failed-to-open-serial-analyzer"), message: formatError(error) });
    } finally {
      gate.finish(sessionId, token);
    }
  }

  function reattachDetachedPane(command: DetachedPaneCommand): DetachedPaneResult {
    const session = sessionsRef.current.find((item) => item.profile.id === command.sessionId);
    if (!session) {
      const error = t("the-original-session-no-longer-exists");
      setNotice({ title: t("failed-to-return-to-the-main-window"), message: error });
      return { windowId: command.windowId, requestId: command.requestId, action: "reattach", ok: false, error };
    }
    const returnedView: WorkspaceView = { id: command.viewId, sessionId: command.sessionId, title: command.title, color: command.color, keyMode: command.keyMode };
    const committed = commitWorkspaceViewReattach(
      workspaceRootRef.current,
      activePaneIdRef.current,
      command.paneId,
      returnedView,
    );
    if (committed.status === "conflict") {
      const error = t("the-returned-view-identifier-conflicts-with-the-current-workspace");
      setNotice({ title: t("failed-to-return-to-the-main-window"), message: error });
      return { windowId: command.windowId, requestId: command.requestId, action: "reattach", ok: false, error };
    }
    setWorkspaceRoot(committed.root);
    setActivePaneId(committed.activePaneId);
    setActiveId(committed.activeId);
    if (committed.replaced) pushClosedWorkspaceViews([committed.replaced]);
    if (committed.placement !== "existing-view" && committed.placement !== "original-pane" && committed.placement !== "empty-workspace") {
      setZoomedPaneId("");
    }
    focusWorkspacePaneInput(committed.activePaneId);
    if (committed.placement === "original-pane" && committed.replaced) {
      setNotice({ title: t("pane-returned"), message: t("the-original-group-reached-views-its-active-view-has", [MAX_WORKSPACE_GROUP_TABS]) });
    } else if (committed.placement === "max-panes") {
      setNotice({ title: t("pane-returned"), message: t("the-workspace-reached-panes-the-returned-session-was-opened", [MAX_WORKSPACE_PANES]) });
    } else if (committed.placement === "max-depth") {
      setNotice({ title: t("pane-returned"), message: t("all-panes-reached-nesting-levels-the-returned-session-was", [MAX_WORKSPACE_DEPTH]) });
    }
    return { windowId: command.windowId, requestId: command.requestId, action: "reattach", ok: true, error: "" };
  }

  function swapWorkspacePane(direction: WorkspacePaneDirection, sourcePaneId = activePaneIdRef.current) {
    const currentRoot = workspaceRootRef.current;
    const nextPane = findWorkspacePaneInDirection(currentRoot, sourcePaneId, direction);
    if (!nextPane) {
      setNotice({ title: t("swap-panes"), message: t("there-is-no-pane-to-swap-in-that-direction") });
      return;
    }
    setWorkspaceRoot(swapWorkspacePanes(currentRoot, sourcePaneId, nextPane.id));
    focusWorkspacePaneInput(sourcePaneId);
  }

  function toggleWorkspaceZoom(paneId = activePaneIdRef.current) {
    const currentRoot = workspaceRootRef.current;
    if (workspacePaneLeaves(currentRoot).length <= 1 || !findWorkspacePane(currentRoot, paneId)) return;
    setZoomedPaneId((current) => current === paneId ? "" : paneId);
    focusWorkspacePaneInput(paneId);
  }

  async function saveDraft(proxyPasswordUpdate: ProxyPasswordUpdate = null): Promise<SessionSummary | null> {
    const profile = prepareSessionProfile(draft);
    const gate = sessionSettingsProfileMutationGateRef.current;
    const token = gate.begin(profile.id);
    if (token === null) return null;
    try {
      const saved = await saveProfile(
        profile,
        draftExpectedProfileRef.current,
        proxyPasswordUpdate,
      );
      if (!gate.isCurrent(profile.id, token)) return null;
      applySavedSession(saved);
      setDraft(saved.profile);
      draftExpectedProfileRef.current = cloneSessionProfile(saved.profile);
      return saved;
    } catch (error) {
      if (gate.isCurrent(profile.id, token)) {
        setNotice({ diagnostic: true, title: t("failed-to-save-session"), message: formatError(error) });
      }
      return null;
    } finally {
      gate.finish(profile.id, token);
    }
  }

  function connectSavedDraft(saved: SessionSummary) {
    void connectSession(saved.profile.id, saved);
  }

  async function saveProfile(
    profile: SessionProfile,
    expectedProfile: SessionProfile | null,
    proxyPasswordUpdate: ProxyPasswordUpdate = null,
  ) {
    if (isBackendAvailable()) {
      return invokeBackend<SessionSummary>("save_session_profile", { profile, expectedProfile, proxyPasswordUpdate });
    }
    return createSessionSummary(profile);
  }

  async function importOpenSshConfigCandidates(candidates: OpenSshImportCandidate[]) {
    return importSessionCandidates(candidates, createOpenSshImportedProfile, (candidate) => candidate.hostAlias);
  }

  async function importPuttyConfigCandidates(candidates: PuttySessionImportCandidate[]) {
    return importSessionCandidates(candidates, createPuttyImportedProfile, (candidate) => candidate.name);
  }

  async function importShellConfigCandidates(candidates: ShellSessionImportCandidate[]) {
    return importSessionCandidates(candidates, createShellImportedProfile, (candidate) => candidate.name);
  }

  async function importPortMateProfiles(profiles: SessionProfile[]) {
    const savedIds: string[] = [];
    const failures: Array<{ id: string; message: string }> = [];
    for (const profile of profiles) {
      try {
        const imported = prepareSessionProfile(cloneImportedProfile(profile, createSessionId));
        const saved = await saveProfile(imported, null);
        applySavedSession(saved, false);
        savedIds.push(profile.id || profile.name);
      } catch (error) {
        failures.push({ id: profile.id || profile.name, message: profile.name + ": " + formatError(error) });
      }
    }
    return { savedIds, failures };
  }

  async function importSessionCandidates<C extends { id: string }>(
    candidates: C[],
    createProfile: (candidate: C) => SessionProfile,
    candidateName: (candidate: C) => string,
  ) {
    const savedIds: string[] = [];
    const failures: Array<{ id: string; message: string }> = [];
    for (const candidate of candidates) {
      try {
        const profile = prepareSessionProfile(createProfile(candidate));
        const saved = await saveProfile(profile, null);
        applySavedSession(saved, false);
        savedIds.push(candidate.id);
      } catch (error) {
        failures.push({ id: candidate.id, message: `${candidateName(candidate)}: ${formatError(error)}` });
      }
    }
    return { savedIds, failures };
  }

  function applySavedSessionState(saved: SessionSummary, activateWorkspace = true) {
    restoreTerminalInputSession(saved.profile.id);
    if (activateWorkspace) activateSession(saved.profile.id);
    sessionSummaryRefreshGateRef.current.invalidate("summaries");
    setSessions((current) => {
      const nextSessions = mergeSessionSummaries(current, saved);
      saveLocalSessionSummaries(nextSessions);
      return nextSessions;
    });
  }

  function applySavedSession(saved: SessionSummary, activateWorkspace = true) {
    keyManagerProfileMutationGateRef.current.invalidate(saved.profile.id);
    applySavedSessionState(saved, activateWorkspace);
  }

  async function connectSession(
    sessionId = activeIdRef.current,
    sessionOverride?: SessionSummary,
    activateWorkspace = true,
    interaction: ConnectionInteraction = "interactive",
  ) {
    const session = sessionOverride ?? sessionsRef.current.find((item) => item.profile.id === sessionId);
    if (!session || session.runtime.status === "connecting" || session.runtime.status === "reconnecting") return;
    if (connectionCloseGateRef.current.isActive(session.profile.id)) return;
    const attemptToken = connectionAttemptGateRef.current.begin(session.profile.id);
    if (attemptToken === null) return;

    const attemptIsCurrent = () => connectionAttemptGateRef.current.isCurrent(session.profile.id, attemptToken);
    try {
      let consentedShell: ShellConnection | null = null;
      if (shellElevationRequested(session.profile)) {
        if (interaction === "silent") return;
        if (!isBackendAvailable()) {
          setNotice({ title: t("failed-to-open-local-terminal"), message: t("shell-elevation-desktop-only") });
          return;
        }
        const shell = prepareSessionProfile(session.profile).connection;
        if (shell.kind !== "shell" || !(await requestAppConfirm({
          title: t("elevated-local-terminal"),
          message: t("shell-elevation-confirm", [
            session.profile.name,
            JSON.stringify(shell.program || t("system-default-shell")),
            JSON.stringify(shell.args),
            JSON.stringify(shell.cwd || t("current-user-s-directory")),
          ]),
          danger: true,
        }))) return;
        if (!attemptIsCurrent()) return;
        consentedShell = { ...shell, args: [...shell.args] };
      }
      if (interaction === "silent") {
        // Startup uses the saved profile as-is. Re-saving every profile and
        // hydrating every hidden terminal generated serial Store checkpoints,
        // many full-app renders and tab activation during startup.
        sessionSummaryRefreshGateRef.current.invalidate("summaries");
        setSessions(current => mergeSessionSummaries(current, setSessionStatus(session, "connecting")));
        try {
          const saved = isBackendAvailable()
            ? await invokeBackend<SessionSummary>("open_session", { request: { sessionId: session.profile.id, credentialHandle: null } })
            : setSessionStatus(session, "connected");
          if (!attemptIsCurrent()) return;
          setSessions(current => mergeSessionSummaries(current, saved));
          saveLocalSessionSummaries(sessionsRef.current);
          if (workspacePaneLeaves(workspaceRootRef.current).some(pane => workspacePaneActiveView(pane).sessionId === session.profile.id)) {
            void refreshActiveLog(session.profile.id, 160);
          }
        } catch (error) {
          if (!attemptIsCurrent()) return;
          const current = sessionsRef.current.find(item => item.profile.id === session.profile.id) ?? session;
          setSessions(sessions => mergeSessionSummaries(sessions, setSessionStatus(current, "error", formatError(error))));
        }
        return;
      }
      const credentials = await requestSessionCredentials(session.profile);
      if (!attemptIsCurrent() || credentials === null) return;
      let profileForConnect: SessionProfile;
      let createdConnectionSecretRefs: string[] = [];
      try {
        const persistedSecrets = await persistConnectionSecrets(
          applyConnectionCredentials(prepareSessionProfile(session.profile), credentials),
          credentials,
        );
        profileForConnect = persistedSecrets.profile;
        createdConnectionSecretRefs = persistedSecrets.createdSecretRefs;
        if (!attemptIsCurrent()) {
          await deleteUnreferencedSecrets(createdConnectionSecretRefs);
          return;
        }
      } catch (error) {
        const cleanupErrors = await deleteUnreferencedSecrets(createdConnectionSecretRefs);
        if (!attemptIsCurrent()) return;
        const message = cleanupErrors.length
          ? t("failed-to-clean-up-new-credentials", [formatError(error), cleanupErrors.join("；")])
          : formatError(error);
        if (interaction === "interactive") setNotice({ diagnostic: true, title: t("failed-to-save-credentials"), message });
        return;
      }

      const connecting = setSessionStatus({ ...session, profile: profileForConnect }, "connecting");
      sessionSummaryRefreshGateRef.current.invalidate("summaries");
      setSessions((current) => mergeSessionSummaries(current, connecting));
      if (activateWorkspace) activateSession(profileForConnect.id);

      let persistedProfileForConnect: SessionProfile | null = null;
      try {
        const persisted = await saveProfile(profileForConnect, session.profile);
        persistedProfileForConnect = persisted.profile;
        createdConnectionSecretRefs = [];
        if (!attemptIsCurrent()) return;
        applySavedSession({ ...connecting, profile: persisted.profile }, activateWorkspace);
        if (!shellElevationConsentMatches(persisted.profile, consentedShell)) {
          throw new Error(t("shell-elevation-config-changed"));
        }
        const credentialHandle = credentials.oneKeyId || !isBackendAvailable()
          ? null
          : await stageConnectionCredentials(invokeBackend, persisted.profile.id, credentials);
        if (!attemptIsCurrent()) return;
        const saved = isBackendAvailable()
          ? consentedShell
            ? await invokeBackend<SessionSummary>("open_elevated_shell_session", {
              sessionId: persisted.profile.id,
              expectedShell: consentedShell,
            })
            : credentials.oneKeyId
            ? await invokeBackend<SessionSummary>("open_session_with_one_key", {
              sessionId: persisted.profile.id,
              oneKeyId: credentials.oneKeyId,
              expectedConnectedSince: session.runtime.connectedSince ?? null,
            })
            : await invokeBackend<SessionSummary>("open_session", {
              request: { sessionId: persisted.profile.id, credentialHandle },
            })
          : setSessionStatus(persisted, "connected");
        if (!attemptIsCurrent()) return;
        const fallbackLog = [...(logs[persisted.profile.id] ?? []), createLocalSystemEvent(saved.profile, `PortMate: connected to ${describeProfileEndpoint(saved.profile)}`)];
        const nextLog = await callBackend("tail_log", { sessionId: persisted.profile.id, limit: 600 }, fallbackLog);
        if (!attemptIsCurrent()) return;

        replaceSessionLog(persisted.profile.id, nextLog);
        sessionSummaryRefreshGateRef.current.invalidate("summaries");
        setSessions((current) => {
          const nextSessions = mergeSessionSummaries(current, saved);
          saveLocalSessionSummaries(nextSessions);
          return nextSessions;
        });
      } catch (error) {
        const cleanupErrors = await deleteUnreferencedSecrets(createdConnectionSecretRefs);
        if (!attemptIsCurrent()) return;
        const message = cleanupErrors.length
          ? t("failed-to-clean-up-new-credentials", [formatError(error), cleanupErrors.join("；")])
          : formatError(error);
        const failureProfile = persistedProfileForConnect ?? session.profile;
        const failed = setSessionStatus({ ...session, profile: failureProfile }, "error", message);
        const backendLog = await callBackend("tail_log", { sessionId: failureProfile.id, limit: 600 }, []);
        if (!attemptIsCurrent()) return;
        const errorText = `PortMate: connection failed: ${message}`;
        const nextLog = backendLog.length ? backendLog : [...(logs[failureProfile.id] ?? []), createLocalSystemEvent(failureProfile, errorText)];
        replaceSessionLog(failureProfile.id, nextLog);
        sessionSummaryRefreshGateRef.current.invalidate("summaries");
        setSessions((current) => mergeSessionSummaries(current, failed));
        if (isSshLikeProfile(failureProfile) && isHostKeyFailure(message)) {
          void openHostKeyPrompt(failureProfile, message, credentials);
        } else {
          setNotice({ diagnostic: true, title: t("connection-failed"), message });
        }
      }
    } finally {
      connectionAttemptGateRef.current.finish(session.profile.id, attemptToken);
    }
  }

  async function reconnectSession(sessionId: string, activateWorkspace = true) {
    let session = sessionsRef.current.find((item) => item.profile.id === sessionId);
    if (!session) return;
    if (sessionConnectionAction(session.runtime.status) === "disconnect") {
      const disconnected = await disconnectSession(sessionId, false);
      if (!disconnected) return;
      session = disconnected;
    }
    await connectSession(sessionId, session, activateWorkspace);
  }

  async function openHostKeyPrompt(profile: SessionProfile, message: string, credentials?: ConnectionCredentials) {
    const scannedProfile = prepareSessionProfile(profile);
    const profileIsCurrent = () => {
      const current = sessionsRef.current.find((session) => session.profile.id === scannedProfile.id);
      return Boolean(current
        && hostKeyProfileSnapshotMatches(scannedProfile, prepareSessionProfile(current.profile)));
    };
    if (!profileIsCurrent()) return;
    const gate = hostKeyPromptOperationGateRef.current;
    gate.invalidate("decision");
    const token = gate.replace("scan");
    setHostKeyPrompt({ profile: scannedProfile, message, scan: null, scanError: null, busy: true });
    try {
      const credentialHandle = credentials
        ? await stageConnectionCredentials(invokeBackend, scannedProfile.id, credentials)
        : null;
      if (!gate.isCurrent("scan", token)) return;
      if (!profileIsCurrent()) {
        closeHostKeyPrompt();
        return;
      }
      const scan = await invokeBackend<HostKeyScanResult>("scan_ssh_host_key", {
        request: { profile: scannedProfile, credentialHandle },
      });
      if (!gate.isCurrent("scan", token)) return;
      if (profileIsCurrent()) {
        setHostKeyPrompt({ profile: scannedProfile, message, scan, scanError: null, busy: false });
      } else {
        closeHostKeyPrompt();
      }
    } catch (error) {
      if (!gate.isCurrent("scan", token)) return;
      if (profileIsCurrent()) {
        setHostKeyPrompt({ profile: scannedProfile, message, scan: null, scanError: formatError(error), busy: false });
      } else {
        closeHostKeyPrompt();
      }
    } finally {
      gate.finish("scan", token);
    }
  }

  async function applyHostKeyPromptDecision(decision: HostKeyDecisionValue, reconnect: boolean) {
    const prompt = hostKeyPromptRef.current;
    if (!prompt?.scan) return;
    const current = sessionsRef.current.find((session) => session.profile.id === prompt.profile.id);
    if (!current
      || !hostKeyProfileSnapshotMatches(prompt.profile, prepareSessionProfile(current.profile))) {
      closeHostKeyPrompt();
      return;
    }
    const gate = hostKeyPromptOperationGateRef.current;
    const token = gate.begin("decision");
    if (token === null) return;
    const hostKeyMutationToken = beginHostKeyMutation();
    const profile = prepareSessionProfile(prompt.profile);
    setHostKeyPrompt((current) => current ? { ...current, busy: true } : current);
    try {
      await invokeBackend<TrustedHostKey | null>("trust_scanned_host_key", {
        request: { profile, observation: prompt.scan.observation, decision },
      });
      const nextHostKeys = await callBackend("list_host_keys", {}, hostKeys);
      commitHostKeyMutation(nextHostKeys, hostKeyMutationToken);
      if (!gate.isCurrent("decision", token)) return;
      setDraft(profile);
      setHostKeyPrompt(null);
      setNotice({ title: t("host-key-confirmed"), message: reconnect ? t("trust-decision-saved-reconnecting") : t("trust-decision-saved") });
      if (reconnect) {
        void connectSession(profile.id);
      }
    } catch (error) {
      if (gate.isCurrent("decision", token)) {
        setHostKeyPrompt((current) => current ? { ...current, busy: false, scanError: formatError(error) } : current);
      }
    } finally {
      finishHostKeyMutation(hostKeyMutationToken);
      gate.finish("decision", token);
    }
  }

  function closeHostKeyPrompt() {
    hostKeyPromptOperationGateRef.current.invalidateAll();
    setHostKeyPrompt(null);
  }

  function openHostKeySettingsFromPrompt() {
    const prompt = hostKeyPromptRef.current;
    if (!prompt) return;
    const current = sessionsRef.current.find((session) => session.profile.id === prompt.profile.id);
    closeHostKeyPrompt();
    if (!current
      || !hostKeyProfileSnapshotMatches(prompt.profile, prepareSessionProfile(current.profile))) return;
    openSessionProfileDialog(current.profile, current.profile, "verification");
  }

  async function disconnectSession(sessionId = activeIdRef.current, activateWorkspace = true, reportError = true): Promise<SessionSummary | null> {
    startupConnectionsRef.current?.cancel(sessionId);
    pendingStartupRef.current?.delete(sessionId);
    const closeToken = beginSessionDisconnect(sessionId);
    if (closeToken === null) return null;
    // In-flight IPC from the old runtime must not append stale errors or
    // mutate terminal state after a manual reconnect starts.
    advanceTerminalInputEpoch(sessionId);
    directInputPumpRef.current?.reset(sessionId);
    const closeIsCurrent = () => connectionCloseGateRef.current.isCurrent(sessionId, closeToken);
    try {
      connectionAttemptGateRef.current.invalidate(sessionId);
      cancelCredentialRequestsForSession(sessionId);
      const session = sessionsRef.current.find((item) => item.profile.id === sessionId);
      if (!session) return null;
      if (isBackendAvailable() && session.runtime.status === "disconnected") return session;

      const saved = isBackendAvailable()
        ? await invokeBackend<SessionSummary>("close_session", { sessionId })
        : setSessionStatus(session, "disconnected", "user closed session");
      if (!closeIsCurrent()) return null;
      const fallbackLog = [...(logs[sessionId] ?? []), createLocalSystemEvent(saved.profile, "PortMate: session disconnected")];
      const nextLog = await callBackend("tail_log", { sessionId, limit: 160 }, fallbackLog);
      if (!closeIsCurrent()) return null;

      replaceSessionLog(sessionId, nextLog);
      if (activateWorkspace) activateSession(sessionId);
      sessionSummaryRefreshGateRef.current.invalidate("summaries");
      setSessions((current) => {
        const nextSessions = mergeSessionSummaries(current, saved);
        saveLocalSessionSummaries(nextSessions);
        return nextSessions;
      });
      return saved;
    } catch (error) {
      if (!closeIsCurrent()) return null;
      if (reportError) setNotice({ diagnostic: true, title: t("failed-to-disconnect-session"), message: formatError(error) });
      void refreshSessionSummaries();
      return null;
    } finally {
      finishSessionDisconnect(sessionId, closeToken);
    }
  }

  function routeTerminalInput(
    sessionId: string,
    text: string,
    origin: SyncInputOrigin = "interactive",
    options?: TerminalInputSendOptions,
  ): void | Promise<void> {
    const currentSessions = sessionsRef.current;
    const sourceSession = currentSessions.find((session) => session.profile.id === sessionId);
    const rejectStaleInput = () => options?.awaitWrite
      ? Promise.reject(new DOMException("Terminal connection changed before input was sent", "AbortError"))
      : undefined;
    if (!sourceSession) return rejectStaleInput();
    if (options?.expectedConnectedSince !== undefined
      && (sourceSession.runtime.connectedSince ?? null) !== options.expectedConnectedSince) {
      return rejectStaleInput();
    }
    if (options?.expectedInputEpoch !== undefined
      && (options.expectedInputEpoch === null || !terminalInputIsCurrent(sessionId, options.expectedInputEpoch))) return rejectStaleInput();
    const broadcastEnabled = syncInputRef.current;
    // Mouse reports are addressed to the pane that received the pointer
    // event. Keep them source-local even when synchronized input is enabled.
    if (options?.binary) {
      return directInputPumpRef.current?.dispatch(sessionId, text, "atomic", options);
    }
    // Credentials and other explicitly private input must stay on the source
    // session even when synchronized input is enabled.
    if (options?.sensitive) {
      syncCommandTrackersRef.current.set(sessionId,
        trackTerminalCommandInput(emptyTerminalCommandLineTracker(), text, true).state);
      return directInputPumpRef.current?.dispatch(sessionId, formatDirectInput(text, sourceSession.profile.kind), origin, options);
    }
    // When synchronization is disabled, keep each session on its dedicated
    // pump so an external atomic send cannot overtake queued keystrokes or
    // wait behind the broadcast FIFO.
    if (!broadcastEnabled) {
      syncCommandTrackersRef.current.clear();
      return directInputPumpRef.current?.dispatch(sessionId, formatDirectInput(text, sourceSession.profile.kind), origin, options);
    }
    const settings = syncInputSettingsRef.current;
    let candidates = syncInputCandidatesRef.current;
    if (!candidates.some((candidate) => candidate.id === sessionId)) {
      const source = currentSessions.find((session) => session.profile.id === sessionId);
      if (source) {
        candidates = [{
          id: source.profile.id,
          kind: source.profile.kind,
          connected: source.runtime.status === "connected",
        }, ...candidates];
      }
    }
    const targetEpochs: Record<string, number | null> = {};
    for (const candidate of candidates) {
      if (candidate.connected) targetEpochs[candidate.id] = captureTerminalInputEpoch(candidate.id);
    }
    targetEpochs[sessionId] = captureTerminalInputEpoch(sessionId);
    return syncInputDispatcherRef.current.enqueue({
      sourceId: sessionId,
      text,
      broadcastEnabled,
      applyAffixes: origin !== "interactive",
      settings,
      candidates,
      targetEpochs,
    }, async (targetId, payload) => {
      const inputEpoch = captureTerminalInputEpoch(targetId);
      const connectedSince = sessionsRef.current.find(s => s.profile.id === targetId)?.runtime.connectedSince;
      try {
        await directInputPumpRef.current?.dispatch(targetId, payload, origin, options);
      } catch (error) {
        syncCommandTrackersRef.current.set(targetId, { ...emptyTerminalCommandLineTracker(), synchronized: false });
        throw error;
      }
      if (inputEpoch === null || !terminalInputIsCurrent(targetId, inputEpoch)
        || connectedSince !== sessionsRef.current.find(s => s.profile.id === targetId)?.runtime.connectedSince) {
        syncCommandTrackersRef.current.delete(targetId);
        return;
      }
      const tracked = trackTerminalCommandInput(
        syncCommandTrackersRef.current.get(targetId) ?? emptyTerminalCommandLineTracker(),
        origin === "command" ? `${payload}\r` : payload,
      );
      syncCommandTrackersRef.current.set(targetId, tracked.state);
      if (targetId !== sessionId) {
        for (const command of tracked.submitted) recordCommandSubmission(
          terminalPaneOnCommandSubmit, targetId, command, "sync-broadcast",
        );
      }
    }, () => syncInputRef.current, (targetId, expectedEpoch) => (
      expectedEpoch !== null && terminalInputIsCurrent(targetId, expectedEpoch)
    )).then((result) => {
      if (!result.failed.length && !result.skipped.length) return;
      const failedNames = result.failed.map((targetId) => (
        sessionsRef.current.find((session) => session.profile.id === targetId)?.profile.name ?? targetId
      ));
      const details = [
        failedNames.length ? t("failed-to-send-to-targets", [failedNames.length, failedNames.join(", ")]) : "",
        result.skipped.length ? t("cancelled-remaining-targets", [result.skipped.length]) : "",
      ].filter(Boolean).join("；");
      setNotice({
        title: failedNames.length ? t("synchronized-input-failed") : t("synchronized-input-stopped"),
        message: details,
      });
      if (options?.awaitWrite && !result.succeeded.includes(sessionId)) {
        throw new Error(t("the-source-session-did-not-successfully-receive-the-input"));
      }
    });
  }

  async function sendTerminalInput(
    sessionId: string,
    text: string,
    origin: SyncInputOrigin,
    inputEpoch: number,
    options?: TerminalInputSendOptions,
  ) {
    if (!sessionId || !text || !terminalInputIsCurrent(sessionId, inputEpoch)) return;
    let session: SessionSummary | undefined;
    let inputOrder: TerminalInputOrder | undefined;

    try {
      if (isBackendAvailable()) {
        if (options?.binary) {
          const bytes = terminalBinaryStringToBytes(text);
          if (!bytes) throw new Error(t("terminal-binary-input-contains-invalid-bytes"));
          await sendTerminalBytes(sessionId, bytes, inputEpoch, true);
        } else if (origin === "command") {
          await invokeBackend<SessionEvent>("run_command", { sessionId, command: text });
        } else {
          inputOrder = canPipelineTerminalInput(text, origin, options)
            ? await terminalInputStreamsRef.current.prepare(sessionId, inputEpoch)
            : undefined;
          if (!terminalInputIsCurrent(sessionId, inputEpoch)) return;
          await invokeBackend<SessionEvent | null>("send_text", {
            sessionId,
            text,
            interactive: origin === "interactive",
            queued: true,
            ...(options?.expectedConnectedSince !== undefined ? { expectedConnectedSince: options.expectedConnectedSince } : {}),
            ...(inputOrder ? { inputOrder } : {}),
            ...(options?.sensitive ? { sensitive: true } : {}),
            ...(options?.awaitWrite ? { awaitWrite: true } : {}),
          });
        }
        if (!terminalInputIsCurrent(sessionId, inputEpoch)) return;
      } else {
        session = sessionsRef.current.find((item) => item.profile.id === sessionId);
        if (!session) throw new Error(`unknown session: ${sessionId}`);
        const event = createLocalSystemEvent(session.profile, text);
        event.direction = "outbound";
        event.stream = "stdout";
        updateCachedSessionLog(sessionId, (current) => [...current, event]);
      }
    } catch (error) {
      if (!terminalInputIsCurrent(sessionId, inputEpoch)) return;
      if (inputOrder) terminalInputStreamsRef.current.invalidate(sessionId, inputOrder);
      session ??= sessionsRef.current.find((item) => item.profile.id === sessionId);
      if (session) {
        const failedSession = session;
        updateCachedSessionLog(sessionId, (current) => [
          ...current,
          createLocalSystemEvent(failedSession.profile, `PortMate: send failed: ${formatError(error)}`),
        ]);
      }
      throw error;
    }
  }

  async function completeOneKeyPrompt(
    sessionId: string,
    oneKeyId: string,
    field: OneKeyPromptField,
    promptEventId: string,
  ) {
    const inputEpoch = captureTerminalInputEpoch(sessionId);
    if (inputEpoch === null) return;
    await syncInputDispatcherRef.current.enqueueOperation(async () => {
      if (!terminalInputIsCurrent(sessionId, inputEpoch)) return;
      try {
        await invokeBackend<SessionEvent>("send_one_key", {
          request: {
            id: oneKeyId,
            sessionId,
            field,
            source: "prompt-completion",
            promptEventId,
            expectedConnectedSince: sessionsRef.current.find((item) => item.profile.id === sessionId)?.runtime.connectedSince ?? null,
          },
        });
      } catch (error) {
        if (terminalInputIsCurrent(sessionId, inputEpoch)) throw error;
      }
    });
  }

  async function sendTerminalBytes(
    sessionId: string,
    bytes: number[],
    inputEpoch: number,
    queued = false,
  ) {
    if (!sessionId || !bytes.length || !terminalInputIsCurrent(sessionId, inputEpoch)) return;
    const session = sessionsRef.current.find((item) => item.profile.id === sessionId);
    if (!session) throw new Error(`unknown session: ${sessionId}`);

    try {
      if (isBackendAvailable()) {
        await invokeBackend<SessionEvent>("send_bytes", {
          sessionId,
          bytes,
          ...(queued ? { queued: true } : {}),
        });
        if (!terminalInputIsCurrent(sessionId, inputEpoch)) return;
      } else {
        const event = createLocalSystemEvent(session.profile, formatHexBytes(bytes));
        event.direction = "outbound";
        event.stream = "stdout";
        updateCachedSessionLog(sessionId, (current) => [...current, event]);
      }
    } catch (error) {
      if (!terminalInputIsCurrent(sessionId, inputEpoch)) return;
      updateCachedSessionLog(sessionId, (current) => [
        ...current,
        createLocalSystemEvent(session.profile, `PortMate: send failed: ${formatError(error)}`),
      ]);
      throw error;
    }
  }

  async function runSendPanel() {
    if (sendBusy || sendOperationGateRef.current.isActive("send")) return;
    const sendModeSnapshot = sendMode;
    const draftSnapshot = sendText;
    const textPayload = sendModeSnapshot === "text" ? appendSendLineEnding(draftSnapshot, sendLineEnding) : "";
    let bytePayload: number[];
    try {
      bytePayload = sendModeSnapshot === "hex" ? parseHexBytes(draftSnapshot) : [];
      if ((sendModeSnapshot === "hex" ? bytePayload.length : new TextEncoder().encode(textPayload).length) > 4 * 1024 * 1024) {
        throw new Error(t("a-single-payload-cannot-exceed-4-mib"));
      }
    } catch (error) {
      setNotice({ diagnostic: true, title: t("send-failed"), message: formatError(error) });
      return;
    }
    if (sendModeSnapshot === "text" ? !textPayload : !bytePayload.length) return;
    if (sendTarget === "active" && activeId !== activeIdRef.current) return;
    const currentSessions = sessionsRef.current;
    const paneSessionIds = workspacePaneLeaves(workspaceRootRef.current)
      .map((pane) => workspacePaneActiveView(pane).sessionId);
    const currentPaneSessions = paneSessionIds
      .map((id) => currentSessions.find((session) => session.profile.id === id))
      .filter((session): session is SessionSummary => Boolean(session));
    const targets = resolveSendTargets(sendTarget, activeIdRef.current, currentSessions, currentPaneSessions);
    if (!targets.length) {
      setNotice({ title: t("send"), message: t("there-are-no-target-sessions-available") });
      return;
    }
    const inputEpochs = new Map(targets.map((target) => [target, captureTerminalInputEpoch(target)]));
    const sendToken = sendOperationGateRef.current.begin("send");
    if (sendToken === null) return;
    const cancellation = new AbortController();
    sendCancellationRef.current = cancellation;
    sendTargetsRef.current = new Set(targets);
    let jobId: string | null = null;
    const cancelNative = () => {
      if (jobId) void invokeBackend<void>("cancel_paced_send", { jobId }).catch(() => {});
    };
    cancellation.signal.addEventListener("abort", cancelNative, { once: true });
    setSendBusy(true);
    try {
      const countSnapshot = normalizeSendCount(sendCount);
      const intervalSnapshot = normalizeSendInterval(sendIntervalMs);
      if (isBackendAvailable()) {
        jobId = await invokeBackend<string>("begin_paced_send", { sessionIds: targets });
        if (!jobId) throw new Error(t("unable-to-create-a-paced-sending-task"));
      }
      // Only individual writes enter the per-session lane. Interval timers
      // must not occupy the broadcast queue and delay keyboard input/Ctrl+C.
      await dispatchPacedSends(countSnapshot, intervalSnapshot, async () => {
        const results = await Promise.allSettled(targets.map(async (target) => {
          try {
            const inputEpoch = inputEpochs.get(target);
            const validate = () => {
              cancellation.signal.throwIfAborted();
              if (inputEpoch === null || inputEpoch === undefined || !terminalInputIsCurrent(target, inputEpoch)) {
                throw new Error(t("the-connection-changed-paced-sending-stopped"));
              }
            };
            validate();
            await directInputPumpRef.current!.dispatch(target, sendModeSnapshot === "text" ? textPayload : draftSnapshot, "atomic", {
              awaitWrite: true,
              signal: cancellation.signal,
              executeWrite: async () => {
                validate();
                if (jobId) {
                  if (sendModeSnapshot === "hex") {
                    await invokeBackend("send_bytes", { sessionId: target, bytes: bytePayload, pacedSendId: jobId });
                  } else {
                    await invokeBackend("send_text", { sessionId: target, text: textPayload, queued: true,
                      interactive: false, awaitWrite: true, pacedSendId: jobId });
                  }
                } else if (sendModeSnapshot === "hex") {
                  await sendTerminalBytes(target, bytePayload, inputEpoch!);
                } else {
                  await sendTerminalInput(target, textPayload, "atomic", inputEpoch!, { awaitWrite: true });
                }
                validate();
              },
            });
          } catch (error) {
            cancellation.abort(error);
            throw error;
          }
        }));
        const failure = results.find((result) => result.status === "rejected");
        if (failure?.status === "rejected") throw cancellation.signal.reason ?? failure.reason;
      }, undefined, undefined, { signal: cancellation.signal });
      if (sendModeSnapshot === "text" && textPayload.trim()) {
        for (const target of targets) {
          recordCommandSubmission(terminalPaneOnCommandSubmit, target, textPayload, "send-panel");
        }
      }
    } catch (error) {
      if (sendOperationGateRef.current.isCurrent("send", sendToken)) setNotice(cancellation.signal.aborted && cancellation.signal.reason?.name === "AbortError"
        ? { diagnostic: true, title: t("sending-stopped"), message: t("unstarted-repetitions-were-cancelled-the-current-batch-will-finish") }
        : { diagnostic: true, title: t("send-failed"), message: formatError(error) });
    } finally {
      cancellation.signal.removeEventListener("abort", cancelNative);
      cancelNative();
      sendTargetsRef.current = new Set();
      if (sendCancellationRef.current === cancellation) sendCancellationRef.current = null;
      if (sendOperationGateRef.current.finish("send", sendToken)) setSendBusy(false);
    }
  }

  function cancelSendPanel() {
    sendCancellationRef.current?.abort();
  }

  function runQuickCommand(command: QuickCommand) {
    if (!active || active.runtime.status !== "connected") {
      setNotice({ title: t("quick-commands"), message: t("open-a-terminal-session-first") });
      return;
    }
    if (command.appendEnter && command.command.trim()) {
      recordCommandSubmission(terminalPaneOnCommandSubmit, active.profile.id, command.command, "quick-command");
    }
    const dispatch = quickCommandDispatch(command);
    void routeTerminalInput(active.profile.id, dispatch.text, dispatch.origin);
  }

  function rememberCommand(command: string, sessionId: string | null, source: CommandSubmissionSource) {
    if (!commandHistoryEnabledRef.current) return;
    const valid = normalizeCommandHistoryCommand(command);
    if (!valid) return;
    const normalizedSessionId = normalizeCommandHistorySessionId(sessionId);
    const normalized = recordCommandHistory(
      commandHistoryEntriesRef.current,
      valid,
      commandHistoryPolicyRef.current,
      Date.now(),
      normalizedSessionId,
    );
    commandHistoryEntriesRef.current = normalized;
    // History is a presentation aid; committing it at transition priority
    // keeps Enter and the terminal's next prompt ahead of list reconciliation.
    startTransition(() => setCommandHistoryEntries(normalized));
    if (!isBackendAvailable()) return;
    pendingCommandHistoryRef.current = queuePendingCommandHistory(
      pendingCommandHistoryRef.current,
      valid,
      commandHistoryPolicyRef.current,
      Date.now(),
      normalizedSessionId,
      source,
    );
    if (!commandHistoryBackendReadyRef.current) return;
    const pending = { command: valid, sessionId: normalizedSessionId, source };
    enqueueCommandHistoryOperation(
      () => invokeBackend<CommandHistorySnapshot>("record_command_history", {
        command: valid,
        sessionId: normalizedSessionId,
        source,
      }),
      pending,
    );
  }

  function pickCommandHistoryEntry(entry: CommandHistoryEntry) {
    const request = ++historyRecallRequestRef.current;
    const sessionId = entry.sessionId && sessionsRef.current.some(({ profile }) => profile.id === entry.sessionId)
      ? entry.sessionId : activeIdRef.current;
    if (!sessionId) {
      setNotice({ title: t("command-history"), message: t("open-a-terminal-session-first") });
      return;
    }
    const switched = sessionId !== activeIdRef.current;
    if (switched) activateSession(sessionId);
    const target = currentWorkspaceTarget({ sessionId });
    if (!target) return;
    const viewId = target.view.id;
    const recall = () => {
      if (historyRecallRequestRef.current !== request || currentWorkspaceTarget({ sessionId })?.view.id !== viewId) return;
      requestTerminalFreeInput(window, entry.command, { sessionId, viewId });
    };
    if (switched) {
      // Wait for the focused terminal's event listener to be installed.
      window.requestAnimationFrame(() => window.requestAnimationFrame(recall));
    } else {
      recall();
    }
  }

  useEffect(() => {
    if (!pendingSenderFocusToken) return;
    let cancelled = false;
    let frameId: number | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let observer: MutationObserver | null = null;

    const cleanup = () => {
      cancelled = true;
      if (frameId !== null) window.cancelAnimationFrame(frameId);
      if (timeoutId !== null) globalThis.clearTimeout(timeoutId);
      observer?.disconnect();
      window.removeEventListener("pointerdown", cancelOnUserAction, true);
      window.removeEventListener("keydown", cancelOnUserAction, true);
    };

    const cancelOnUserAction = () => {
      cleanup();
      setPendingSenderFocusToken(0);
    };

    const isInteractionLayerSettled = () => (
      !hasActiveInteractionLayer()
      && !document.body.hasAttribute("data-portmate-interaction-layer-open")
      && !document.body.hasAttribute("data-portmate-modal-open")
    );

    const tryFocus = () => {
      if (cancelled) return false;
      const textarea = sendTextareaRef.current;
      if (
        textarea
        && textarea.getClientRects().length > 0
        && !textarea.closest("[inert], [hidden]")
        && isInteractionLayerSettled()
      ) {
        textarea.focus({ preventScroll: true });
        cleanup();
        setPendingSenderFocusToken(0);
        return true;
      }
      return false;
    };

    window.addEventListener("pointerdown", cancelOnUserAction, true);
    window.addEventListener("keydown", cancelOnUserAction, true);

    if (tryFocus()) return;

    const scheduleAttempt = () => {
      if (cancelled || frameId !== null) return;
      frameId = window.requestAnimationFrame(() => {
        frameId = null;
        tryFocus();
      });
    };

    if (typeof MutationObserver !== "undefined" && document.body) {
      observer = new MutationObserver(scheduleAttempt);
      observer.observe(document.body, {
        attributes: true,
        subtree: true,
        attributeFilter: ["inert", "hidden", "data-portmate-interaction-layer-open", "data-portmate-modal-open"],
      });
    }
    scheduleAttempt();
    timeoutId = globalThis.setTimeout(() => {
      cleanup();
      setPendingSenderFocusToken(0);
    }, 600);

    return cleanup;
  }, [pendingSenderFocusToken, workspacePanels.sender, mobileDockDrawer, focusMode]);

  async function insertCommandHistoryEntryToSender(entry: CommandHistoryEntry) {
    if (loadingHistoryIntoSenderRef.current || sendBusy || sendOperationGateRef.current.isActive("send")) return;

    loadingHistoryIntoSenderRef.current = true;
    try {
      const draftBefore = sendDraftSnapshotRef.current;
      if (shouldConfirmHistorySenderReplace(draftBefore, entry.command)) {
        const confirmed = await requestAppConfirm({
          title: t("history-load-in-send-panel"),
          message: t("history-replace-send-draft"),
          confirmLabel: t("history-load-in-send-panel"),
        });
        if (!confirmed) return;
        if (!sendDraftSnapshotsEqual(sendDraftSnapshotRef.current, draftBefore)) return;
      }
      if (sendOperationGateRef.current.isActive("send")) return;

      setSendText(entry.command);
      setSendTextForceLtr(true);
      setSendMode("text");
      setSendTarget("active");
      setSendCount(DEFAULT_SEND_COUNT);
      setSendIntervalMs(DEFAULT_SEND_INTERVAL_MS);
      setSendLineEnding(DEFAULT_SEND_LINE_ENDING);

      setFocusMode(false);
      setWorkspacePanelVisible("sender", true);
      if (window.innerWidth <= 760) {
        const currentLayout = workspaceDockLayoutRef.current;
        const dock = workspaceDockIds.find((id) => currentLayout[id].includes("sender")) ?? "bottom";
        setMobileDockDrawer(dock);
      }

      setPendingSenderFocusToken((token) => token + 1);
    } finally {
      loadingHistoryIntoSenderRef.current = false;
    }
  }

  function clearCommandHistory() {
    historyRecallRequestRef.current += 1;
    const clear = isBackendAvailable() ? {} : null;
    commandHistoryClearRef.current = clear;
    setCommandHistoryClearFailed(false);
    pendingCommandHistoryRef.current = [];
    commandHistoryEntriesRef.current = [];
    setCommandHistoryEntries([]);
    try {
      window.localStorage.removeItem(COMMAND_HISTORY_STORAGE_KEY);
    } catch {
      // Clearing the in-memory list still succeeds when storage is unavailable.
    }
    if (clear && commandHistoryInitializationFinishedRef.current) {
      enqueueCommandHistoryOperation(() => invokeBackend("clear_command_history", {}), undefined, clear);
    }
  }

  function setWorkspacePanelVisible(panel: WorkspacePanelId, visible: boolean) {
    setWorkspacePanels((current) => setWorkspacePanelVisibility(current, panel, visible));
    if (visible && workspaceDockPanelIds.includes(panel as WorkspaceDockPanelId)) {
      setWorkspaceDockLayout((current) => activateWorkspaceDockPanel(current, panel as WorkspaceDockPanelId));
    }
  }

  function startWorkspacePanelDrag(event: ReactDragEvent<HTMLElement>, panel: WorkspaceDockPanelId) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("application/x-portmate-workspace-panel", panel);
    event.dataTransfer.setData("text/plain", panel);
    setDraggedWorkspacePanel(panel);
  }

  function allowWorkspacePanelDrop(event: ReactDragEvent<HTMLElement>) {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }

  function moveWorkspacePanelAtAnchor(panel: WorkspaceDockPanelId, dock: WorkspaceDockId, anchor?: WorkspaceDockDropAnchor) {
    setWorkspacePanels((current) => setWorkspacePanelVisibility(current, panel, true));
    setWorkspaceDockLayout((current) => moveWorkspacePanelToDock(current, panel, dock, workspaceDockInsertionIndex(current, dock, anchor)));
  }

  function dropWorkspacePanel(event: ReactDragEvent<HTMLElement>, dock: WorkspaceDockId, anchor?: WorkspaceDockDropAnchor) {
    event.preventDefault();
    event.stopPropagation();
    const transferred = event.dataTransfer.getData("application/x-portmate-workspace-panel")
      || event.dataTransfer.getData("text/plain")
      || draggedWorkspacePanel
      || "";
    if (!workspaceDockPanelIds.includes(transferred as WorkspaceDockPanelId)) return;
    const panel = transferred as WorkspaceDockPanelId;
    moveWorkspacePanelAtAnchor(panel, dock, anchor);
    setDraggedWorkspacePanel(null);
  }

  function menuToggleState(item: string): boolean | undefined {
    const workspacePanel = workspacePanelMenuItems[item];
    if (workspacePanel) return visibleWorkspacePanels[workspacePanel];
    if (item === "quick-bar") return visibleQuickBar;
    if (item === "focus-mode") return focusMode;
    const terminalKeyMode = terminalKeyModeMenuItems[item];
    if (terminalKeyMode) return activeTerminalKeyMode === terminalKeyMode;
    if (item === "synchronized-input") return syncInput;
    if (item === "block-selection") return blockSelection;
    return undefined;
  }

  function requestSessionCredentials(profile: SessionProfile): Promise<ConnectionCredentials | null> {
    if (!isSshLikeProfile(profile)) {
      return Promise.resolve({ username: null, password: null, passphrase: null, oneKeyId: null, savePassword: false, savePassphrase: false });
    }
    const ssh = profile.connection as Extract<ConnectionConfig, { kind: "ssh" | "tmux" }>;
    if (sshUsesNoneAuthenticationOnly(ssh) && ssh.username.trim()) {
      return Promise.resolve(emptyConnectionCredentials());
    }
    return new Promise((resolve) => {
      credentialQueueRef.current.push({ profile, resolve });
      presentNextCredentialPrompt();
    });
  }

  function presentNextCredentialPrompt() {
    if (credentialResolverRef.current || !credentialQueueRef.current.length) return;
    const next = credentialQueueRef.current.shift()!;
    const ssh = next.profile.connection as Extract<ConnectionConfig, { kind: "ssh" | "tmux" }>;
    const target = describeProfileEndpoint(next.profile) || next.profile.name || "SSH";
    const hasPrivateKey = ssh.identityRefs.some((identity) => Boolean(identity.path) || Boolean(identity.secretRef));
    const requestId = ++credentialRequestIdRef.current;
    const prompt: CredentialPromptState = {
      requestId,
      target,
      initialUsername: ssh.username || "",
      oneKeys: sshOneKeysForSession(oneKeys, next.profile.id),
      hasIdentityFiles: hasPrivateKey && !sshUsesNoneAuthenticationOnly(ssh),
      hasSavedPassword: Boolean(ssh.passwordSecretRef),
      hasSavedPassphrase: Boolean(ssh.passphraseSecretRef),
      needsPassword: !sshUsesNoneAuthenticationOnly(ssh) && (ssh.identityPolicy.authOrder.includes("password") || ssh.identityPolicy.authOrder.includes("keyboard-interactive") || !hasPrivateKey),
      authOrder: ssh.identityPolicy.authOrder,
      strongholdStatus: portableVaultStatus
        ? portableVaultStatus.unlocked ? "unlocked" : portableVaultStatus.exists ? "locked" : "not-created"
        : "unknown",
    };
    credentialResolverRef.current = { requestId, sessionId: next.profile.id, resolve: next.resolve };
    setCredentialPrompt(prompt);
  }

  function cancelCredentialRequestsForSession(sessionId: string) {
    const current = credentialResolverRef.current;
    if (current?.sessionId === sessionId) {
      credentialResolverRef.current = null;
      setCredentialPrompt(null);
      current.resolve(null);
    }
    const queued = credentialQueueRef.current.filter((request) => request.profile.id === sessionId);
    credentialQueueRef.current = credentialQueueRef.current.filter((request) => request.profile.id !== sessionId);
    queued.forEach((request) => request.resolve(null));
    presentNextCredentialPrompt();
  }

  function completeCredentialPrompt(requestId: number, credentials: ConnectionCredentials | null) {
    const credentialRequest = credentialResolverRef.current;
    if (!credentialRequest || credentialRequest.requestId !== requestId) return;
    credentialResolverRef.current = null;
    setCredentialPrompt(null);
    credentialRequest.resolve(credentials);
    presentNextCredentialPrompt();
  }

  async function setSerialLine(sessionId: string, line: "dtr" | "rts", value: boolean) {
    const session = sessionsRef.current.find((item) => item.profile.id === sessionId);
    if (!session || session.profile.connection.kind !== "serial") return;
    const controlToken = beginSerialControl(sessionId);
    if (controlToken === null) return;
    try {
      const saved = await invokeBackend<SessionSummary>("serial_set_lines", {
        request: { sessionId, [line]: value },
      });
      if (!serialControlOperationGateRef.current.isCurrent(sessionId, controlToken)) return;
      sessionSummaryRefreshGateRef.current.invalidate("summaries");
      setSessions((current) => mergeSessionSummaries(current, saved));
    } catch (error) {
      if (!serialControlOperationGateRef.current.isCurrent(sessionId, controlToken)) return;
      setNotice({ diagnostic: true, title: t("serial-control-failed"), message: formatError(error) });
      void refreshSessionSummaries();
    } finally {
      finishSerialControl(sessionId, controlToken);
    }
  }

  async function sendSerialBreak(sessionId: string) {
    const session = sessionsRef.current.find((item) => item.profile.id === sessionId);
    if (!session || session.profile.connection.kind !== "serial") return;
    const controlToken = beginSerialControl(sessionId);
    if (controlToken === null) return;
    try {
      await invokeBackend("serial_send_break", { sessionId });
      if (!serialControlOperationGateRef.current.isCurrent(sessionId, controlToken)) return;
      await refreshActiveLog(sessionId);
    } catch (error) {
      if (!serialControlOperationGateRef.current.isCurrent(sessionId, controlToken)) return;
      setNotice({ diagnostic: true, title: t("break-failed"), message: formatError(error) });
      void refreshActiveLog(sessionId);
    } finally {
      finishSerialControl(sessionId, controlToken);
    }
  }

  function beginSerialControl(sessionId: string) {
    const token = serialControlOperationGateRef.current.begin(sessionId);
    if (token !== null) setSerialControlBusyIds((current) => new Set(current).add(sessionId));
    return token;
  }

  function finishSerialControl(sessionId: string, token: number) {
    if (!serialControlOperationGateRef.current.finish(sessionId, token)) return;
    setSerialControlBusyIds((current) => {
      if (!current.has(sessionId)) return current;
      const next = new Set(current);
      next.delete(sessionId);
      return next;
    });
  }

  function renderWorkspaceDockPanel(panel: WorkspaceDockPanelId) {
    if (panel === "explorer") {
      return (
        <Suspense fallback={null}>
          <LazySessionExplorerPanel
            sessions={sessions}
            activeId={activeId}
            colors={tabColors}
            icons={workspaceUtilityIcons}
            onSelect={activateSession}
            onConnect={(sessionId) => void connectSession(sessionId)}
            onNewSession={openNewSessionDialog}
            onImportSessions={() => setUtilityDialog("session-import")}
            onOpenContextMenu={(event, sessionId, orderedIds) => openAppContextMenu(event, sessionId, orderedIds)}
          />
        </Suspense>
      );
    }
    if (panel === "fileManager") {
      return (
        <Suspense fallback={null}>
          <LazyFileManagerPanel
            active={active}
            transfers={transfers}
            dismissedTransferIds={dismissedTransferIds}
            onTransfer={(task) => updateTransfers((current) => mergeTransfers(current, task))}
            onTransfers={(tasks) => updateTransfers((current) => mergeTransferBatch(current, tasks))}
            onDismissTransfer={dismissTransfer}
            onNotice={setNotice}
          />
        </Suspense>
      );
    }
    if (panel === "history") {
      return (
        <Suspense fallback={null}>
          <LazyCommandHistoryList
            entries={commandHistoryEntries}
            sessions={sessions}
            activeId={activeId}
            icons={workspaceUtilityIcons}
            onPick={pickCommandHistoryEntry}
            onClear={clearCommandHistory}
            canRetryClear={commandHistoryClearFailed}
            onInsertToSender={insertCommandHistoryEntryToSender}
            senderBusy={sendBusy}
          />
        </Suspense>
      );
    }
    if (panel === "sysmon") {
      return (
        <Suspense fallback={null}>
          <LazySysmonSidebar
            session={active ?? null}
            enabled={workspaceDockIds.some((dock) => activeDockPanels[dock] === "sysmon")}
            onOpenDetails={() => active && setUtilityDialog("sysmon")}
          />
        </Suspense>
      );
    }
    const sendAdvancedActive = sendCount !== DEFAULT_SEND_COUNT || sendIntervalMs !== DEFAULT_SEND_INTERVAL_MS || sendTarget !== "active";
    const sendLineEndingLabels: Record<SendLineEnding, string> = {
      none: t("send-line-ending-none"),
      lf: t("send-line-ending-lf"),
      cr: t("send-line-ending-cr"),
      crlf: t("send-line-ending-crlf"),
    };
    return (
      <>
        <textarea
          ref={sendTextareaRef}
          className="send-textarea"
          dir={sendMode === "hex" || sendTextForceLtr ? "ltr" : undefined}
          aria-label={t("send-text")}
          placeholder={t("send-textarea-placeholder")}
          value={sendText}
          onChange={(event) => {
            const next = event.target.value;
            setSendText(next);
            if (!next) setSendTextForceLtr(false);
          }}
          onKeyDown={(event) => {
            if (event.ctrlKey && event.key === "Enter" && active) {
              event.preventDefault();
              void runSendPanel();
            }
          }}
        />
        <div className="send-toolbar" data-advanced-open={sendAdvancedOpen ? "true" : "false"}>
          <div className="send-toolbar-primary">
            <label className="send-mode-label">
              <input type="radio" name="send-panel-mode" checked={sendMode === "text"} onChange={() => setSendMode("text")} />{t("text")}
            </label>
            <label className="send-mode-label">
              <input type="radio" name="send-panel-mode" checked={sendMode === "hex"} onChange={() => setSendMode("hex")} />{t("hex-mode")}
            </label>
            <label className="send-line-ending-control" title={t("send-line-ending-hint")}>
              <span>{t("append-line-ending")}</span>
              <select
                className="send-line-ending-input"
                aria-label={t("append-line-ending")}
                title={sendLineEndingLabels[sendLineEnding]}
                value={sendLineEnding}
                disabled={sendMode === "hex" || sendBusy}
                onChange={(event) => setSendLineEnding(event.target.value as SendLineEnding)}
              >
                <option value="none">{sendLineEndingLabels.none}</option>
                <option value="lf">{sendLineEndingLabels.lf}</option>
                <option value="cr">{sendLineEndingLabels.cr}</option>
                <option value="crlf">{sendLineEndingLabels.crlf}</option>
              </select>
            </label>
            <button
              type="button"
              className="send-advanced-toggle"
              title={sendAdvancedActive ? t("advanced-send-options-configured") : t("advanced-send-options")}
              aria-label={t("advanced-send-options")}
              aria-expanded={sendAdvancedOpen}
              data-active={sendAdvancedActive ? "true" : "false"}
              onClick={() => setSendAdvancedOpen((current) => !current)}
            >
              <SlidersHorizontal size={14} aria-hidden="true" />
            </button>
            {syncInput ? <span className="sync-badge">{t("synchronized-input-targets", [syncInputTargetCount])}</span> : null}
            <button
              type="button"
              className={`send-icon-button send-submit-button${sendBusy ? " busy" : ""}`}
              title={sendBusy ? t("stop-repeated-sending") : `${t("send")} (Ctrl+Enter)`}
              aria-label={sendBusy ? t("stop-repeated-sending") : t("send")}
              onClick={() => sendBusy ? cancelSendPanel() : void runSendPanel()}
            >
              <span className="send-submit-icon" aria-hidden="true">
                {sendBusy ? <Square size={12} /> : <Play size={13} />}
              </span>
              <span className="send-submit-label">
                <span className="send-submit-label-sizer" aria-hidden="true">{t("send")}</span>
                <span className="send-submit-label-sizer" aria-hidden="true">{t("stop")}</span>
                <span className="send-submit-label-text">{sendBusy ? t("stop") : t("send")}</span>
              </span>
            </button>
          </div>
          {sendAdvancedOpen ? (
            <div className="send-advanced-controls" role="group" aria-label={t("advanced-send-options")}>
              <label>
                <span>{t("count")}</span>
                <input type="number" min={1} max={MAX_SEND_COUNT} className="number-input" aria-label={t("number-of-sends")} value={sendCount} onChange={(event) => setSendCount(normalizeSendCount(Number(event.target.value)))} />
              </label>
              <label>
                <span title={t("wait-for-the-specified-interval-after-the-previous-write")}>{t("interval-after-write")}</span>
                <input type="number" min={0} max={MAX_SEND_INTERVAL_MS} className="number-input" aria-label={t("send-interval-milliseconds")} value={sendIntervalMs} onChange={(event) => setSendIntervalMs(normalizeSendInterval(Number(event.target.value)))} />
              </label>
              <label>
                <span>{t("target")}</span>
                <select className="target-input" aria-label={t("send-target")} value={sendTarget} onChange={(event) => setSendTarget(event.target.value as SendTarget)}>
                  <option value="active">{t("current-session")}</option>
                  <option value="panes">{t("open-panes")}</option>
                  <option value="connected">{t("all-connected")}</option>
                </select>
              </label>
            </div>
          ) : null}
        </div>
      </>
    );
  }

  const visibleWorkspacePanels = resolveWorkspacePanelVisibility(workspacePanels, focusMode, syncInput);
  const visibleDockPanels = Object.fromEntries(workspaceDockIds.map((dock) => [
    dock,
    visibleWorkspaceDockPanels(workspaceDockLayout, visibleWorkspacePanels, dock),
  ])) as Record<WorkspaceDockId, WorkspaceDockPanelId[]>;
  const activeDockPanels = Object.fromEntries(workspaceDockIds.map((dock) => [
    dock,
    activeWorkspaceDockPanel(workspaceDockLayout, visibleWorkspacePanels, dock),
  ])) as Record<WorkspaceDockId, WorkspaceDockPanelId | null>;
  const visibleQuickBar = quickBarVisible && !focusMode;
  const isMacPlatform = typeof navigator !== "undefined" && /Mac/i.test(navigator.platform);
  const hasRunningTransfers = transfers.some((task) => task.status === "running");

  function toggleWorkspaceRailPanel(panel: WorkspaceDockPanelId) {
    setOpenMenu(null);
    const isVisible = visibleWorkspacePanels[panel];
    const dock = workspaceDockIds.find((candidate) => workspaceDockLayout[candidate].includes(panel));
    const isActiveTab = Boolean(dock && activeDockPanels[dock] === panel);
    if (isVisible && isActiveTab) setWorkspacePanelVisible(panel, false);
    else setWorkspacePanelVisible(panel, true);
  }

  const workspaceLayoutStyle = {
    ...(activeDockPanels.left && workspaceDockSizes.left !== null
      ? { "--workspace-left-size": `min(${workspaceDockSizes.left}px, 38vw)` }
      : {}),
    ...(activeDockPanels.right && workspaceDockSizes.right !== null
      ? { "--workspace-right-size": `min(${workspaceDockSizes.right}px, 38vw)` }
      : {}),
    ...(activeDockPanels.bottom && workspaceDockSizes.bottom !== null
      ? { "--workspace-bottom-size": `min(${workspaceDockSizes.bottom}px, 45vh)` }
      : {}),
  } as CSSProperties;

  return (
    <main className={["wind-root", visibleQuickBar ? "quick-bar-visible" : "", visibleWorkspacePanels.statusBar ? "" : "status-bar-hidden", focusMode ? "focus-mode" : ""].filter(Boolean).join(" ")} onContextMenu={openAppContextMenu} onClick={() => {
      setContextMenu(null);
      setWorkspaceViewContextMenu(null);
    }}>
      <header className="wind-menu">
        <div className="menu-primary">
          <div className="menu-brand" aria-label="PortMate">
            <span className="menu-brand-mark" aria-hidden="true">
              <PortMateIcon size={20} variant="mark" />
            </span>
            <strong>PortMate</strong>
          </div>
          <div className="menu-row">
            {menuGroups.map((group, groupIndex) => (
              <div key={group.label} className="menu-item">
                <button
                  type="button"
                  className={openMenu === group.label ? "menu-trigger active" : "menu-trigger"}
                  aria-haspopup="true"
                  aria-expanded={openMenu === group.label}
                  aria-controls={`menu-${group.label}`}
                  onMouseEnter={() => {
                    if (openMenu && openMenu !== "__appearance__" && openMenu !== group.label) setOpenMenu(group.label);
                  }}
                  onClick={() => setOpenMenu(openMenu === group.label ? null : group.label)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      event.preventDefault();
                      setOpenMenu(null);
                      return;
                    }
                    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                      event.preventDefault();
                      const rtl = document.documentElement.dir === "rtl";
                      const delta = (event.key === "ArrowRight" ? 1 : -1) * (rtl ? -1 : 1);
                      const nextIndex = (groupIndex + delta + menuGroups.length) % menuGroups.length;
                      const nextGroup = menuGroups[nextIndex];
                      const row = event.currentTarget.closest(".menu-row");
                      const triggers = [...(row?.querySelectorAll<HTMLButtonElement>(".menu-trigger") ?? [])];
                      if (openMenu) setOpenMenu(nextGroup.label);
                      triggers[nextIndex]?.focus();
                      return;
                    }
                    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
                    event.preventDefault();
                    const trigger = event.currentTarget;
                    setOpenMenu(group.label);
                    requestAnimationFrame(() => {
                      const buttons = [...(trigger.parentElement?.querySelectorAll<HTMLButtonElement>(".menu-popover button:not(:disabled)") ?? [])];
                      (event.key === "ArrowUp" ? buttons.at(-1) : buttons[0])?.focus();
                    });
                  }}
                >
                  {t(group.label)}
                  <ChevronDown size={11} className="menu-trigger-caret" aria-hidden="true" />
                </button>
                {openMenu === group.label && (
                  <div
                    className={`menu-popover menu-layout-${menuGroupLayout(group.label)}`}
                    id={`menu-${group.label}`}
                    data-menu-group={group.label}
                    aria-label={t("menu", [t(group.label)])}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") {
                        event.preventDefault();
                        const trigger = event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(".menu-trigger");
                        setOpenMenu(null);
                        requestAnimationFrame(() => trigger?.focus());
                        return;
                      }
                      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                        event.preventDefault();
                        const rtl = document.documentElement.dir === "rtl";
                        const delta = (event.key === "ArrowRight" ? 1 : -1) * (rtl ? -1 : 1);
                        const nextIndex = (groupIndex + delta + menuGroups.length) % menuGroups.length;
                        const nextGroup = menuGroups[nextIndex];
                        const row = event.currentTarget.closest(".menu-row");
                        setOpenMenu(nextGroup.label);
                        requestAnimationFrame(() => {
                          const popover = row?.querySelector<HTMLElement>(`#menu-${nextGroup.label}`);
                          const first = popover?.querySelector<HTMLButtonElement>("button:not(:disabled)");
                          const trigger = row?.querySelectorAll<HTMLButtonElement>(".menu-trigger")[nextIndex];
                          (first ?? trigger)?.focus();
                        });
                        return;
                      }
                      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
                      const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
                      const index = buttons.indexOf(event.target as HTMLButtonElement);
                      if (!buttons.length || index < 0) return;
                      event.preventDefault();
                      const offset = event.key === "ArrowDown" ? 1 : -1;
                      buttons[(index + offset + buttons.length) % buttons.length]?.focus();
                    }}
                  >
                    {menuSectionsForGroup(group.label, group.items).map((section, sectionIndex) => (
                      <div
                        className={`menu-popover-section${section.label ? ` section-${section.label}` : ""}`}
                        key={section.label || `${group.label}-${sectionIndex}`}
                      >
                        {section.label ? <span className="menu-popover-heading">{t(section.label)}</span> : null}
                        <div className="menu-popover-items">
                          {section.items.map((item) => {
                            const toggleState = menuToggleState(item);
                            const shortcut = menuItemShortcut(item, workspaceKeymap);
                            const ItemIcon = menuItemIcons[item];
                            const danger = menuItemIsDanger(item);
                            const disabled = menuItemDisabled(item, menuCapabilityContext)
                              || (disconnectingSessionIds.has(activeId) && (item === "start-session" || item === "reconnect-session" || item === "close-session-2"));
                            return (
                              <button
                                type="button"
                                key={item}
                                className={[
                                  toggleState === undefined ? "" : "menu-toggle",
                                  toggleState ? "checked" : "",
                                  danger ? "menu-item-danger" : "",
                                ].filter(Boolean).join(" ")}
                                aria-label={t(item)}
                                aria-pressed={toggleState}
                                aria-keyshortcuts={shortcut?.aria}
                                data-shortcut={shortcut?.display}
                                disabled={disabled}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  handleMenuAction(item);
                                  setOpenMenu(null);
                                }}
                              >
                                <span className="menu-item-icon" aria-hidden="true">
                                  <ItemIcon size={13} strokeWidth={1.9} />
                                </span>
                                <span className="menu-item-label">{t(item)}</span>
                                {toggleState !== undefined ? (
                                  <span className={toggleState ? "menu-toggle-check active" : "menu-toggle-check"} aria-hidden="true">
                                    {toggleState ? <Check size={12} strokeWidth={2.5} /> : null}
                                  </span>
                                ) : null}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
          <LanguageSelector compact />
        </div>
        <div className="menu-center">
          <button
            type="button"
            className="menu-command-pill"
            title={t("search-sessions-shortcut", [isMacPlatform ? "Cmd+Shift+P" : "Ctrl+Shift+P"])}
            aria-label={t("search-sessions")}
            onClick={() => handleMenuAction("session-search")}
          >
            <Search size={13} aria-hidden="true" />
            <span className="menu-command-pill-text">{t("search-command-placeholder")}</span>
            <kbd className="menu-command-pill-kbd">{isMacPlatform ? "⌘⇧P" : "Ctrl+Shift+P"}</kbd>
          </button>
        </div>
        <div className="menu-tools">
          <McpBridgeQuickStart
            paused={Boolean(utilityDialog || dialog || screenLock)}
            onOpen={() => { setOpenMenu(null); setMcpInitialTab("http"); setUtilityDialog("mcp"); }}
            onError={(message) => setNotice({ diagnostic: true, title: t("failed-to-start-mcp-bridge"), message })}
          />
          <button
            type="button"
            className={`menu-vault-status${portableVaultStatus?.unlocked ? " unlocked" : ""}`}
            title={t("stronghold-vault-click-to-open-the-manager", [portableVaultStatusLabel(portableVaultStatus)])}
            aria-label={t("open-stronghold-vault", [portableVaultStatusLabel(portableVaultStatus)])}
            onClick={() => {
              setOpenMenu(null);
              setDialog(null);
              setUtilityDialog("keys");
            }}
          >
            {portableVaultStatus?.unlocked ? <Unlock size={12} /> : <Lock size={12} />}
            <span>Stronghold</span>
            <small>{portableVaultStatusLabel(portableVaultStatus)}</small>
          </button>
          <span className="menu-tools-divider" aria-hidden="true" />
          <div className="menu-appearance-wrap">
            <button
              type="button"
              className={openMenu === "__appearance__" ? "menu-appearance-trigger active" : "menu-appearance-trigger"}
              title={t("ui-appearance-quick-switch")}
              aria-label={t("ui-appearance-quick-switch")}
              aria-haspopup="dialog"
              aria-expanded={openMenu === "__appearance__"}
              aria-controls="menu-appearance"
              onClick={() => setOpenMenu((current) => current === "__appearance__" ? null : "__appearance__")}
            >
              <Palette size={13} />
            </button>
            {openMenu === "__appearance__" && (
              <div
                className="menu-popover ui-appearance-popover"
                id="menu-appearance"
                role="dialog"
                aria-label={t("ui-appearance-quick-switch")}
                onClick={(event) => event.stopPropagation()}
              >
                <UiAppearancePicker
                  compact
                  value={uiAppearance}
                  onChange={setUiAppearance}
                  onOpenSettings={() => {
                    setOpenMenu(null);
                    setTerminalSettingsInitialPage("appearance");
                    setDialog("terminal");
                  }}
                />
              </div>
            )}
          </div>
          <button type="button" className={focusMode ? "active" : ""} aria-pressed={focusMode} aria-label={focusMode ? t("exit-focus-mode") : t("enter-focus-mode")} title={t("focus-mode-alt-enter")} onClick={() => setFocusMode((current) => !current)}>
            {focusMode ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
          </button>
        </div>
      </header>

      {visibleQuickBar ? (
        <QuickCommandBar
          commands={quickCommands}
          activeSessionName={active?.profile.name ?? ""}
          activeSessionConnected={active?.runtime.status === "connected"}
          onRun={runQuickCommand}
          onManage={() => setUtilityDialog("quick-commands")}
          onClose={() => setQuickBarVisible(false)}
        />
      ) : null}

      <section className={[
        "wind-layout",
        activeDockPanels.left ? "dock-left-visible" : "",
        activeDockPanels.right ? "dock-right-visible" : "",
        activeDockPanels.bottom ? "dock-bottom-visible" : "",
        mobileDockDrawer ? "mobile-dock-drawer" : "",
        draggedWorkspacePanel ? "workspace-panel-dragging" : "",
      ].filter(Boolean).join(" ")} style={workspaceLayoutStyle}>
        <nav className="workspace-rail" aria-label={t("workspace-navigation-rail")}>
          <div className="workspace-rail-group">
            {workspaceDockPanelIds.map((panel) => {
              const metadata = workspaceDockPanelMeta[panel];
              const PanelIcon = metadata.icon;
              const dock = workspaceDockIds.find((candidate) => workspaceDockLayout[candidate].includes(panel));
              const isVisible = visibleWorkspacePanels[panel];
              const isActive = isVisible && Boolean(dock && activeDockPanels[dock] === panel);
              return (
                <button
                  key={panel}
                  type="button"
                  className={`workspace-rail-btn${isActive ? " active" : isVisible ? " open" : ""}`}
                  data-rail-panel={panel}
                  title={t(metadata.label)}
                  aria-label={t("rail-toggle-panel", [t(metadata.label)])}
                  aria-pressed={isActive}
                  onClick={() => toggleWorkspaceRailPanel(panel)}
                >
                  <PanelIcon size={15} strokeWidth={1.85} aria-hidden="true" />
                </button>
              );
            })}
            <span className="workspace-rail-divider" aria-hidden="true" />
            <button
              type="button"
              className="workspace-rail-btn"
              title={t("new-session")}
              aria-label={t("rail-new-session")}
              onClick={() => {
                setOpenMenu(null);
                openNewSessionDialog();
              }}
            >
              <Plus size={15} strokeWidth={2} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`workspace-rail-btn${utilityDialog === "transfer" ? " active" : ""}`}
              title={t("transfer-tasks")}
              aria-label={t("rail-transfers")}
              disabled={!active}
              onClick={() => {
                setOpenMenu(null);
                setUtilityDialog("transfer");
              }}
            >
              <ArrowRightLeft size={15} strokeWidth={1.85} aria-hidden="true" />
              {hasRunningTransfers ? <span className="workspace-rail-dot" aria-hidden="true" /> : null}
            </button>
          </div>
          <div className="workspace-rail-group workspace-rail-bottom">
            <button
              type="button"
              className={visibleQuickBar ? "workspace-rail-btn active" : "workspace-rail-btn"}
              title={t("quick-bar")}
              aria-label={t("rail-quick-bar")}
              aria-pressed={visibleQuickBar}
              onClick={() => {
                setOpenMenu(null);
                setQuickBarVisible((current) => !current);
              }}
            >
              <Zap size={15} strokeWidth={1.85} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={dialog === "terminal" ? "workspace-rail-btn active" : "workspace-rail-btn"}
              title={t("terminal-settings")}
              aria-label={t("rail-app-settings")}
              onClick={() => {
                setOpenMenu(null);
                setTerminalSettingsInitialPage("application");
                setDialog("terminal");
              }}
            >
              <Settings size={15} strokeWidth={1.85} aria-hidden="true" />
            </button>
          </div>
        </nav>
        {mobileDockDrawer && activeDockPanels[mobileDockDrawer] ? (
          <div
            className="mobile-dock-backdrop"
            aria-hidden="true"
            onClick={() => setMobileDockDrawer(null)}
          />
        ) : null}
        {workspaceDockIds.map((dock) => {
          const activePanel = activeDockPanels[dock];
          return activePanel ? (
            <WorkspaceDock
              key={dock}
              dock={dock}
              panels={visibleDockPanels[dock]}
              activePanel={activePanel}
              mobileDrawerOpen={mobileDockDrawer === dock}
              effectiveSize={workspaceDockEffectiveSize(workspaceDockSizes, dock, visibleDockPanels[dock])}
              onActivate={(panel) => setWorkspaceDockLayout((current) => activateWorkspaceDockPanel(current, panel))}
              onClose={(panel) => {
                if (mobileDockDrawer === dock) setMobileDockDrawer(null);
                else setWorkspacePanelVisible(panel, false);
              }}
              onResize={(size) => setWorkspaceDockSizes((current) => setWorkspaceDockSize(current, dock, size))}
              onDragStart={startWorkspacePanelDrag}
              onDragEnd={() => setDraggedWorkspacePanel(null)}
              onDragOver={allowWorkspacePanelDrop}
              onDrop={dropWorkspacePanel}
              renderPanel={renderWorkspaceDockPanel}
            />
          ) : null;
        })}

        {draggedWorkspacePanel ? workspaceDockIds.map((dock) => {
          const DockIcon = workspaceDockMeta[dock].icon;
          return (
            <div
              key={dock}
              className={`workspace-dock-drop-target target-${dock}`}
              data-dock-target={dock}
              title={t("dock-to", [t(workspaceDockMeta[dock].label)])}
              aria-label={t("dock-to", [t(workspaceDockMeta[dock].label)])}
              onDragOver={allowWorkspacePanelDrop}
              onDrop={(event) => dropWorkspacePanel(event, dock)}
            >
              <DockIcon size={18} />
            </div>
          );
        }) : null}

        <section className="center-workspace">
          <MemoizedTerminalPaneGrid
            root={workspaceRoot}
            sessions={sessions}
            activePaneId={activePaneId}
            zoomedPaneId={zoomedPaneId}
            activeId={activeId}
            eventsBySession={logs}
            oneKeys={oneKeys}
            oneKeyCompletionEnabled={terminalPrefs.oneKeyCompletionEnabled}
            completionSettings={terminalPrefs}
            completionHistoryBySession={commandHistoryBySession}
            completionQuickCommands={quickCommands}
            mouseReporting={terminalPrefs.mouseReporting}
            copyOnSelect={terminalPrefs.mouseCopyOnSelect}
            blockSelection={blockSelection}
            connectionBusyIds={disconnectingSessionIds}
            serialControlBusyIds={serialControlBusyIds}
            onInput={terminalPaneOnInput}
            onCommandSubmit={terminalPaneOnCommandSubmit}
            onOneKeyCompletion={terminalPaneOnOneKeyCompletion}
            onKeyModeChange={terminalPaneOnKeyModeChange}
            onConnect={terminalPaneOnConnect}
            onDisconnect={terminalPaneOnDisconnect}
            onSetSerialLine={terminalPaneOnSetSerialLine}
            onSendSerialBreak={terminalPaneOnSendSerialBreak}
            onActivate={terminalPaneOnActivate}
            onCloseView={terminalPaneOnCloseView}
            onRenameView={terminalPaneOnRenameView}
            onOpenViewContextMenu={terminalPaneOnOpenViewContextMenu}
            onMoveViewDrop={terminalPaneOnMoveViewDrop}
            onSplitViewDrop={terminalPaneOnSplitViewDrop}
            onSplitRatioChange={terminalPaneOnSplitRatioChange}
            onNewSession={openNewSessionDialog}
            onOpenLocalTerminal={() => void openLocalTerminal(false)}
            onImportSessions={() => setUtilityDialog("session-import")}
          />
        </section>
      </section>

      {visibleWorkspacePanels.statusBar ? <footer className="status-bar">
        {active ? <SysmonApplet key={active.profile.id} session={active} onOpen={() => setUtilityDialog("sysmon")} /> : <span />}
        <span />
        <button
          type="button"
          className={`sync-status terminal-key-mode-status ${syncInput ? "active" : ""}`}
          data-key-mode={activeTerminalKeyMode}
          title={keyModeShortcutHint}
          aria-label={t("current-mode-switch-insert-normal-mode", [terminalKeyModeLabel(activeTerminalKeyMode)])}
          onClick={() => setActiveWorkspaceViewKeyMode(toggleTerminalInsertNormalMode(activeTerminalKeyMode))}
        >
          {syncInput ? t("sync", [syncInputTargetCount]) : ""}{terminalKeyModeLabel(activeTerminalKeyMode)}
        </button>
        {blockSelection ? <span>{t("block-selection")}</span> : null}
        <button type="button" className="status-lock-button" title={t("lock-screen-ctrl-alt-l")} aria-label={t("lock-screen")} onClick={() => lockScreen("manual")}>
          <Lock size={12} />
        </button>
      </footer> : null}

      {contextMenu?.kind === "session" && (
        <Suspense fallback={null}>
          <LazySessionContextMenu
            state={contextMenu}
            active={contextSession(contextMenu.sessionId)}
            connectionBusy={disconnectingSessionIds.has(contextMenu.sessionId ?? activeId)}
            profileBusy={profileShortcutBusyIds.has(contextMenu.sessionId ?? activeId)}
            syncInput={syncInput}
            colors={tabColorChoices}
            onAction={handleContextMenuAction}
            onColor={(color) => {
              setTabColorFromContext(contextMenu.sessionId, color);
              setContextMenu(null);
            }}
          />
        </Suspense>
      )}

      {contextMenu?.kind === "terminal" && (
        <Suspense fallback={null}>
          <LazyTerminalContextMenu
            state={contextMenu}
            exportBusy={terminalExportBusyViewIds.has(contextMenu.viewId)}
            onAction={(action) => handleTerminalContextMenuAction(action, contextMenu)}
          />
        </Suspense>
      )}

      {workspaceViewContextMenu && workspaceContextPane && workspaceContextView && workspaceContextSession && (
        <Suspense fallback={null}>
          <LazyWorkspaceViewContextMenu
            state={workspaceViewContextMenu}
            view={workspaceContextView}
            sessionStatus={workspaceContextSession.runtime.status}
            syncInput={syncInput}
            connectionBusy={disconnectingSessionIds.has(workspaceContextSession.profile.id)}
            profileBusy={profileShortcutBusyIds.has(workspaceContextSession.profile.id)}
            exportBusy={terminalExportBusyViewIds.has(workspaceContextView.id)}
            hasSelection={workspaceContextView.id === workspaceContextPane.activeViewId && workspacePaneHasTerminalSelection(workspaceContextPane.id)}
            label={workspaceContextView.title || workspaceContextSession.profile.name}
            colors={tabColorChoices}
            canMerge={workspaceContextCanMerge}
            canSwap={workspaceContextCanSwap}
            canZoom={workspacePanes.length > 1}
            {...workspaceContextCapabilities}
            canDetach={workspaceContextCapabilities.canDetach && !detachingWorkspaceViewIds.has(workspaceContextView.id)}
            onColor={(color) => changeWorkspaceViewColor(workspaceContextPane.id, workspaceContextView.id, color)}
            onDuplicate={() => {
              setWorkspaceViewContextMenu(null);
              duplicateActiveWorkspaceView(workspaceContextPane.id, workspaceContextView.id);
            }}
            onRename={() => {
              setWorkspaceViewContextMenu(null);
              openWorkspaceViewRename(workspaceContextPane.id, workspaceContextView.id);
            }}
            onAction={(action) => handleWorkspaceViewContextAction(action, workspaceContextPane.id, workspaceContextView.id)}
          />
        </Suspense>
      )}

      {workspaceGroupMove && (
        <WorkspaceGroupMoveDialog
          root={workspaceRoot}
          sourcePaneId={workspaceGroupMove.paneId}
          mode={workspaceGroupMove.mode}
          sessions={sessions}
          onMove={workspaceGroupMove.mode === "group" ? mergeWorkspaceGroup : moveWorkspaceView}
          onClose={() => setWorkspaceGroupMove(null)}
        />
      )}

      {workspaceViewRename && (
        <Suspense fallback={null}>
          <LazyWorkspaceViewRenameDialog
            state={workspaceViewRename}
            busy={profileShortcutBusyIds.has(workspaceViewRename.sessionId)}
            onChange={(value) => setWorkspaceViewRename((current) => current ? { ...current, value } : null)}
            onUseSessionName={() => commitWorkspaceViewRename(true)}
            onSave={() => commitWorkspaceViewRename(false)}
            onClose={closeWorkspaceViewRename}
          />
        </Suspense>
      )}

      {dialog === "terminal" && (
        <Suspense fallback={null}>
          <LazyTerminalSettingsDialog
            initialPage={terminalSettingsInitialPage}
            initialPrefs={terminalPrefs}
            normalizePrefs={normalizeTerminalPrefs}
            sessions={sessions}
            syncSettings={syncInputSettings}
            workspaceKeymap={workspaceKeymap}
            onPrefsChange={setTerminalPrefs}
            onClearCommandHistory={clearCommandHistory}
            onSyncSettingsChange={setSyncInputSettings}
            onWorkspaceKeymapChange={setWorkspaceKeymap}
            onClose={() => setDialog(null)}
          />
        </Suspense>
      )}
      {dialog === "session" && (
        <Suspense fallback={null}>
          <LazySessionSettingsDialog
            draft={draft}
            semanticHighlighting={terminalPrefs.semanticHighlightingEnabled}
            mode={sessionSettingsMode}
            prepareProfile={prepareSessionProfile}
            serialPorts={serialPorts}
            onRefreshSerialPorts={refreshSerialPorts}
            initialSection={sessionSettingsSection}
            onDraftChange={setDraft}
            onSave={saveDraft}
            onConnect={connectSavedDraft}
            onOpenClientKeyManager={async () => { setUtilityDialog("keys"); }}
            onExportProfile={async () => {
              const json = serializePortMateProfileTransfer([draft]);
              const blob = new Blob([json], { type: "application/json" });
              const url = URL.createObjectURL(blob);
              const anchor = document.createElement("a");
              anchor.href = url;
              anchor.download = (draft.name || "portmate-profile").replace(/[^A-Za-z0-9._-]+/g, "_") + ".portmate.json";
              anchor.click();
              URL.revokeObjectURL(url);
              setNotice({ title: t("profile-exported"), message: t("the-exported-file-contains-no-plaintext-passwords-or-private") });
            }}
            onClose={() => {
              draftExpectedProfileRef.current = null;
              setDialog(null);
            }}
          />
        </Suspense>
      )}
      {utilityDialog === "session-import" && (
        <Suspense fallback={null}>
          <LazySessionImportDialog
            onImportOpenSsh={importOpenSshConfigCandidates}
            onImportPutty={importPuttyConfigCandidates}
            onImportShell={importShellConfigCandidates}
            onImportPortMate={importPortMateProfiles}
            onClose={() => setUtilityDialog(null)}
          />
        </Suspense>
      )}
      {utilityDialog === "transfer" && active && (
        <Suspense fallback={null}>
          <LazyTransferDialog
            key={active.profile.id}
            session={active}
            transfers={transfers}
            dismissedTransferIds={dismissedTransferIds}
            onClose={() => setUtilityDialog(null)}
            onTask={(task) => {
              updateTransfers((current) => mergeTransfers(current, task));
            }}
            onDismissTransfer={dismissTransfer}
            onNotice={(message) => {
              setNotice({ title: t("transfer-tasks"), message });
            }}
          />
        </Suspense>
      )}
      {utilityDialog === "tunnel" && active && (
        <Suspense fallback={null}>
          <LazyTunnelDialog key={active.profile.id} session={active} onClose={() => setUtilityDialog(null)} onDone={(label) => {
            setUtilityDialog(null);
            setNotice({ title: t("port-forwarding"), message: label });
          }} />
        </Suspense>
      )}
      {utilityDialog === "tmux" && active && (
        <Suspense fallback={null}>
          <LazyTmuxDialog key={active.profile.id} session={active} onClose={() => setUtilityDialog(null)} onDone={(message) => {
            setUtilityDialog(null);
            setNotice({ title: t("tmux"), message });
            void refreshActiveLog(active.profile.id);
          }} />
        </Suspense>
      )}
      {utilityDialog === "sysmon" && active && (
        <Suspense fallback={null}>
          <LazySysmonDialog key={active.profile.id} session={active} onClose={() => setUtilityDialog(null)} />
        </Suspense>
      )}
      {utilityDialog === "search" && (
        <Suspense fallback={null}>
          <LazySearchDialog state={searchDialog} sessions={sessions} logs={logs} onChange={setSearchDialog} onSelect={(sessionId) => {
            activateSession(sessionId);
            setUtilityDialog(null);
          }} onClose={() => setUtilityDialog(null)} />
        </Suspense>
      )}
      {utilityDialog === "logs" && (
        <Suspense fallback={null}>
          <LazyLogManagerDialog sessions={sessions} activeId={activeId} onClose={() => setUtilityDialog(null)} onNotice={(message) => setNotice({ title: t("log-manager"), message })} />
        </Suspense>
      )}
      {utilityDialog === "keys" && (
        <Suspense fallback={null}>
          <LazyKeyManagerDialog
            hostKeys={hostKeys}
            sessions={sessions}
            prepareProfile={prepareSessionProfile}
            onHostKeyMutationStart={keyManagerOnHostKeyMutationStart}
            onChange={keyManagerOnChange}
            onHostKeyMutationFinish={keyManagerOnHostKeyMutationFinish}
            onProfileMutationStart={keyManagerOnProfileMutationStart}
            onProfileChange={keyManagerOnProfileChange}
            onProfileMutationCurrent={keyManagerOnProfileMutationCurrent}
            onProfileMutationFinish={keyManagerOnProfileMutationFinish}
            credentialOperationBusy={keyManagerCredentialOperationToken !== null}
            credentialSyncRevision={keyManagerCredentialSyncRevision}
            onCredentialOperationStart={keyManagerOnCredentialOperationStart}
            onCredentialOperationFinish={keyManagerOnCredentialOperationFinish}
            onPortableVaultStatusChange={setPortableVaultStatus}
            onClose={keyManagerOnClose}
          />
        </Suspense>
      )}
      {utilityDialog === "mcp" && (
        <Suspense fallback={null}>
          <LazyMcpDialog
            initialTab={mcpInitialTab}
            grants={grants}
            audit={audit}
            sessions={sessions}
            onClose={mcpOnClose}
            onGrantMutationStart={mcpOnGrantMutationStart}
            onGrantChange={mcpOnGrantChange}
            onGrantMutationFinish={mcpOnGrantMutationFinish}
            onAuditChange={mcpOnAuditChange}
          />
        </Suspense>
      )}
      {utilityDialog === "about" && (
        <Suspense fallback={null}>
          <LazyAboutDialog onClose={() => setUtilityDialog(null)} onCheckUpdates={() => setUtilityDialog("updates")} />
        </Suspense>
      )}
      {utilityDialog === "updates" && (
        <Suspense fallback={null}>
          <LazyUpdateDialog onClose={() => setUtilityDialog(null)} />
        </Suspense>
      )}
      {utilityDialog === "easytier" && (
        <Suspense fallback={null}>
          <LazyEasyTierDialog onClose={() => setUtilityDialog(null)} />
        </Suspense>
      )}
      {utilityDialog === "one-keys" && (
        <Suspense fallback={null}>
          <LazyOneKeyDialog
            oneKeys={oneKeys}
            sessions={sessions}
            activeId={activeId}
            onMutationStart={beginOneKeyMutation}
            onChange={commitOneKeyMutation}
            onMutationFinish={finishOneKeyMutation}
            onClose={() => setUtilityDialog(null)}
          />
        </Suspense>
      )}
      {utilityDialog === "quick-commands" && (
        <Suspense fallback={null}>
          <LazyQuickCommandDialog
            commands={quickCommands}
            onSave={(items) => {
              setQuickCommands(items);
              setUtilityDialog(null);
              if (items.length) setQuickBarVisible(true);
            }}
            onClose={() => setUtilityDialog(null)}
          />
        </Suspense>
      )}
      {utilityDialog === "custom-scripts" && (
        <Suspense fallback={null}>
          <LazyCustomScriptDialog
            onNotice={(message) => setNotice({ title: t("custom-scripts"), message })}
            onClose={() => setUtilityDialog(null)}
          />
        </Suspense>
      )}
      {credentialPrompt && (
        <Suspense fallback={null}>
          <LazyCredentialDialog
            key={credentialPrompt.requestId}
            request={credentialPrompt}
            onCancel={() => completeCredentialPrompt(credentialPrompt.requestId, null)}
            onSubmit={(credentials) => completeCredentialPrompt(credentialPrompt.requestId, credentials)}
            onOpenStronghold={() => setUtilityDialog("keys")}
            onUnlockStronghold={async (password) => {
              if (!isBackendAvailable()) {
                throw new Error(t("browser-preview-is-not-connected-to-the-desktop-credential"));
              }
              const next = await invokeBackend<PortableVaultStatus>("unlock_portable_vault", {
                request: { password },
              });
              setPortableVaultStatus(next);
              if (!next.unlocked) throw new Error(t("portable-vault-is-not-unlocked"));
            }}
          />
        </Suspense>
      )}
      {hostKeyPrompt && (
        <HostKeyConfirmDialog
          state={hostKeyPrompt}
          onDecision={(decision, reconnect) => void applyHostKeyPromptDecision(decision, reconnect)}
          onOpenSettings={openHostKeySettingsFromPrompt}
          onClose={closeHostKeyPrompt}
        />
      )}
      {notice && (
        <Suspense fallback={null}>
          <LazyNoticeDialog title={notice.title} message={notice.message} diagnostic={notice.diagnostic} link={notice.link} onClose={() => setNotice(null)} />
        </Suspense>
      )}
      {!screenLock && activeMcpApproval && (
        <Suspense fallback={null}>
          <LazyMcpApprovalDialog
            key={activeMcpApproval.id}
            request={activeMcpApproval}
            sessionName={approvalSessionName}
            queueCount={mcpApprovals.length}
            onDecision={respondMcpApproval}
            onExpired={expireMcpApproval}
          />
        </Suspense>
      )}
      {screenLock && (
        <ScreenLockOverlay
          state={screenLock}
          onUnlock={unlockScreen}
          onRetry={retryPrepareScreenLock}
        />
      )}
    </main>
  );
}

function ScreenLockOverlay({
  state,
  onUnlock,
  onRetry,
}: {
  state: NonNullable<ScreenLockState>;
  onUnlock: (password?: string) => Promise<void>;
  onRetry: () => void;
}) {
  useLocale();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitPendingRef = useRef(false);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const primaryRef = useRef<HTMLInputElement | HTMLButtonElement | null>(null);

  useEffect(() => {
    setPassword("");
    setShowPassword(false);
    setError("");
    window.requestAnimationFrame(() => primaryRef.current?.focus({ preventScroll: true }));
  }, [state.mode]);

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (submitPendingRef.current || busy || state.mode === "preparing" || state.mode === "error") return;
    submitPendingRef.current = true;
    setBusy(true);
    setError("");
    try {
      await onUnlock(password);
    } catch (unlockError) {
      setError(formatPortableVaultError(unlockError));
      window.requestAnimationFrame(() => {
        const field = primaryRef.current;
        if (field instanceof HTMLInputElement) {
          field.focus({ preventScroll: true });
          field.select();
        } else {
          primaryRef.current?.focus({ preventScroll: true });
        }
      });
    } finally {
      submitPendingRef.current = false;
      setBusy(false);
    }
  }

  function trapFocus(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (event.key !== "Tab") return;
    const controls = [...(overlayRef.current?.querySelectorAll<HTMLElement>("input:not(:disabled), button:not(:disabled)") ?? [])];
    if (!controls.length) {
      event.preventDefault();
      return;
    }
    const currentIndex = controls.indexOf(document.activeElement as HTMLElement);
    const nextIndex = event.shiftKey
      ? (currentIndex <= 0 ? controls.length - 1 : currentIndex - 1)
      : (currentIndex < 0 || currentIndex === controls.length - 1 ? 0 : currentIndex + 1);
    event.preventDefault();
    controls[nextIndex].focus();
  }

  const reasonLabel = state.reason === "idle"
    ? t("idle-timeout")
    : state.reason === "startup" ? t("startup-protection") : state.reason === "restored" ? t("restored-after-refresh") : t("manually-locked");

  return (
    <div
      ref={overlayRef}
      className="screen-lock-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="screen-lock-title"
      onKeyDown={trapFocus}
    >
      <form className="screen-lock-panel" onSubmit={(event) => void submit(event)}>
        <div className="screen-lock-brand">
          <span className="screen-lock-icon"><Lock size={20} /></span>
          <span>PortMate</span>
        </div>
        <div className="screen-lock-heading">
          <h1 id="screen-lock-title">{t("screen-locked")}</h1>
          <span>{reasonLabel} · {new Date(state.lockedAt).toLocaleTimeString()}</span>
        </div>
        <div className="screen-lock-rule" />
        {state.mode === "preparing" ? (
          <div className="screen-lock-progress" role="status">
            <LoaderCircle size={17} />
            <span>{t("protecting-credentials")}</span>
          </div>
        ) : null}
        {state.mode === "vault" ? (
          <>
            <label className="screen-lock-field">
              <span>{t("portable-vault-master-password")}</span>
              <span className="screen-lock-password-row">
                <input
                  ref={(element) => { primaryRef.current = element; }}
                  type={showPassword ? "text" : "password"}
                  value={password}
                  autoComplete="current-password"
                  disabled={busy}
                  aria-invalid={error ? true : undefined}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    if (error) setError("");
                  }}
                />
                <button
                  type="button"
                  className="screen-lock-password-toggle"
                  title={showPassword ? t("hide-master-password") : t("show-master-password")}
                  aria-label={showPassword ? t("hide-master-password") : t("show-master-password")}
                  disabled={busy}
                  onClick={() => setShowPassword((current) => !current)}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </span>
            </label>
            <p className="screen-lock-hint">{t("unlocking-stronghold-may-take-a-few-seconds")}</p>
            <button className={busy ? "screen-lock-primary busy" : "screen-lock-primary"} type="submit" disabled={busy || !password}>
              {busy ? <LoaderCircle size={15} /> : <Unlock size={15} />}
              <span>{busy ? t("verifying") : t("unlock")}</span>
            </button>
          </>
        ) : null}
        {state.mode === "confirm" ? (
          <>
            <p className="screen-lock-message">{state.message}</p>
            <button
              ref={(element) => { primaryRef.current = element; }}
              className="screen-lock-primary"
              type="button"
              disabled={busy}
              onClick={() => void submit()}
            >
              <Unlock size={15} />
              <span>{t("return-to-workspace")}</span>
            </button>
          </>
        ) : null}
        {state.mode === "error" ? (
          <>
            <p className="screen-lock-error" role="alert">{state.message}</p>
            <button
              ref={(element) => { primaryRef.current = element; }}
              className="screen-lock-retry"
              type="button"
              onClick={onRetry}
            >
              <RefreshCw size={15} />
              <span>{t("retry-credential-check")}</span>
            </button>
          </>
        ) : null}
        {error ? <p className="screen-lock-error" role="alert">{localizeDiagnostic(error)}</p> : null}
      </form>
    </div>
  );
}

function WorkspaceDock({
  dock,
  panels,
  activePanel,
  mobileDrawerOpen = false,
  effectiveSize,
  onActivate,
  onClose,
  onResize,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
  renderPanel,
}: {
  dock: WorkspaceDockId;
  panels: WorkspaceDockPanelId[];
  activePanel: WorkspaceDockPanelId;
  mobileDrawerOpen?: boolean;
  effectiveSize: number;
  onActivate: (panel: WorkspaceDockPanelId) => void;
  onClose: (panel: WorkspaceDockPanelId) => void;
  onResize: (size: number | null) => void;
  onDragStart: (event: ReactDragEvent<HTMLElement>, panel: WorkspaceDockPanelId) => void;
  onDragEnd: () => void;
  onDragOver: (event: ReactDragEvent<HTMLElement>) => void;
  onDrop: (event: ReactDragEvent<HTMLElement>, dock: WorkspaceDockId, anchor?: WorkspaceDockDropAnchor) => void;
  renderPanel: (panel: WorkspaceDockPanelId) => React.ReactNode;
}) {
  useLocale();
  const limits = workspaceDockSizeLimits[dock];
  const resizeLabel = dock === "bottom" ? t("resize-bottom-dock-height") : t("resize-dock-width", [dock === "left" ? t("left") : t("right")]);
  const resizePointerRef = useRef<{ pointerId: number; x: number; y: number; size: number; moved: boolean } | null>(null);

  function constrainDockSize(size: number, target: HTMLButtonElement) {
    const viewport = target.ownerDocument.defaultView;
    // Keep keyboard and pointer limits aligned with the grid's 38vw / 45vh caps.
    const viewportLimit = viewport
      ? Math.floor(dock === "bottom" ? viewport.innerHeight * 0.45 : viewport.innerWidth * 0.38)
      : limits.max;
    return clampWorkspaceDockSize(dock, Math.min(size, viewportLimit));
  }

  function updateDockSizeFromPointer(event: ReactPointerEvent<HTMLButtonElement>) {
    const gesture = resizePointerRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const delta = dock === "left"
      ? event.clientX - gesture.x
      : dock === "right"
        ? gesture.x - event.clientX
        : gesture.y - event.clientY;
    if (delta === 0 && !gesture.moved) return;
    gesture.moved = true;
    onResize(constrainDockSize(gesture.size + delta, event.currentTarget));
  }

  function handleDockSizeKey(event: React.KeyboardEvent<HTMLButtonElement>) {
    const decrease = dock === "left"
      ? event.key === "ArrowLeft"
      : dock === "right"
        ? event.key === "ArrowRight"
        : event.key === "ArrowDown";
    const increase = dock === "left"
      ? event.key === "ArrowRight"
      : dock === "right"
        ? event.key === "ArrowLeft"
        : event.key === "ArrowUp";
    const bounds = event.currentTarget.closest(".workspace-dock")?.getBoundingClientRect();
    const visibleSize = bounds ? dock === "bottom" ? bounds.height : bounds.width : effectiveSize;
    let nextSize: number | null = decrease ? visibleSize - 16 : increase ? visibleSize + 16 : null;
    if (event.key === "Home") nextSize = limits.min;
    if (event.key === "End") nextSize = limits.max;
    if (nextSize === null) return;
    event.preventDefault();
    onResize(constrainDockSize(nextSize, event.currentTarget));
  }

  function handleDockTabKey(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex = index;
    if (event.key === "ArrowLeft") nextIndex = (index - 1 + panels.length) % panels.length;
    else if (event.key === "ArrowRight") nextIndex = (index + 1) % panels.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = panels.length - 1;
    else return;

    event.preventDefault();
    onActivate(panels[nextIndex]);
    const tabs = event.currentTarget.closest(".workspace-dock-tabs")?.querySelectorAll<HTMLButtonElement>(".workspace-dock-tab-label");
    tabs?.[nextIndex]?.focus();
  }

  return (
    <aside className={`workspace-dock workspace-dock-${dock}${mobileDrawerOpen ? " mobile-drawer-open" : ""}`} data-dock={dock} data-active-panel={activePanel}>
      <div
        className="workspace-dock-tabs"
        role="tablist"
        aria-label={t("dock-tools", [t(workspaceDockMeta[dock].label)])}
        data-panel-count={panels.length}
        onDragOver={(event) => {
          if (event.target === event.currentTarget) onDragOver(event);
        }}
        onDrop={(event) => {
          if (event.target === event.currentTarget) onDrop(event, dock);
        }}
      >
        {panels.map((panel, index) => {
          const metadata = workspaceDockPanelMeta[panel];
          const PanelIcon = metadata.icon;
          const active = panel === activePanel;
          const tabId = `workspace-dock-${dock}-tab-${panel}`;
          const panelId = `workspace-dock-${dock}-panel-${panel}`;
          return (
            <header
              key={panel}
              className={active ? "workspace-dock-tab active" : "workspace-dock-tab"}
              data-panel={panel}
              draggable={false}
              onDragStart={(event) => onDragStart(event, panel)}
              onDragEnd={(event) => {
                delete event.currentTarget.dataset.panelDropPosition;
                onDragEnd();
              }}
              onDragOver={(event) => {
                event.stopPropagation();
                onDragOver(event);
                const bounds = event.currentTarget.getBoundingClientRect();
                const after = workspacePointerAfter(event.clientX, bounds.left, bounds.width, getComputedStyle(event.currentTarget).direction === "rtl");
                event.currentTarget.dataset.panelDropPosition = after ? "after" : "before";
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  delete event.currentTarget.dataset.panelDropPosition;
                }
              }}
              onDrop={(event) => {
                const after = event.currentTarget.dataset.panelDropPosition === "after";
                delete event.currentTarget.dataset.panelDropPosition;
                onDrop(event, dock, { panel, after });
              }}
            >
              <button
                id={tabId}
                type="button"
                className="workspace-dock-tab-label"
                role="tab"
                aria-selected={active}
                aria-controls={panelId}
                tabIndex={active ? 0 : -1}
                title={t("focus", [t(metadata.label)])}
                onClick={() => onActivate(panel)}
                onKeyDown={(event) => handleDockTabKey(event, index)}
              >
                <PanelIcon size={13} />
                <span>{t(metadata.label)}</span>
              </button>
              <button
                type="button"
                className="workspace-dock-tab-close"
                title={t("hide", [t(metadata.label)])}
                aria-label={t("hide", [t(metadata.label)])}
                onClick={(event) => {
                  event.stopPropagation();
                  onClose(panel);
                }}
              >
                <X size={12} />
              </button>
            </header>
          );
        })}
      </div>
      <div
        className="workspace-dock-panels"
        onDragOver={(event) => {
          if (event.target === event.currentTarget) onDragOver(event);
        }}
        onDrop={(event) => {
          if (event.target === event.currentTarget) onDrop(event, dock);
        }}
      >
        {panels.map((panel) => {
          const active = panel === activePanel;
          const tabId = `workspace-dock-${dock}-tab-${panel}`;
          const panelId = `workspace-dock-${dock}-panel-${panel}`;
          return (
            <section
              key={panel}
              id={panelId}
              className={`workspace-dock-content panel-${panel}`}
              data-panel={panel}
              role="tabpanel"
              aria-labelledby={tabId}
              hidden={!active}
            >
              {renderPanel(panel)}
            </section>
          );
        })}
      </div>
      <button
        type="button"
        className="workspace-dock-resizer"
        role="separator"
        aria-label={resizeLabel}
        aria-orientation={dock === "bottom" ? "horizontal" : "vertical"}
        aria-valuemin={limits.min}
        aria-valuemax={limits.max}
        aria-valuenow={effectiveSize}
        title={t("double-click-to-reset", [resizeLabel])}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          const bounds = event.currentTarget.closest(".workspace-dock")?.getBoundingClientRect();
          if (!bounds) return;
          event.preventDefault();
          event.currentTarget.focus({ preventScroll: true });
          event.currentTarget.setPointerCapture(event.pointerId);
          resizePointerRef.current = {
            pointerId: event.pointerId, x: event.clientX, y: event.clientY,
            size: dock === "bottom" ? bounds.height : bounds.width, moved: false,
          };
        }}
        onPointerMove={(event) => {
          if (resizePointerRef.current?.pointerId !== event.pointerId || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
          if ((event.buttons & 1) === 0) {
            resizePointerRef.current = null;
            event.currentTarget.releasePointerCapture(event.pointerId);
            return;
          }
          updateDockSizeFromPointer(event);
        }}
        onPointerUp={(event) => {
          if (resizePointerRef.current?.pointerId !== event.pointerId) return;
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            updateDockSizeFromPointer(event);
            resizePointerRef.current = null;
            event.currentTarget.releasePointerCapture(event.pointerId);
          } else resizePointerRef.current = null;
        }}
        onPointerCancel={(event) => {
          if (resizePointerRef.current?.pointerId === event.pointerId) resizePointerRef.current = null;
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        }}
        onLostPointerCapture={(event) => {
          if (resizePointerRef.current?.pointerId === event.pointerId) resizePointerRef.current = null;
        }}
        onDoubleClick={() => onResize(null)}
        onKeyDown={handleDockSizeKey}
      />
    </aside>
  );
}

function QuickCommandBar({
  commands,
  activeSessionName,
  activeSessionConnected,
  onRun,
  onManage,
  onClose,
}: {
  commands: QuickCommand[];
  activeSessionName: string;
  activeSessionConnected: boolean;
  onRun: (command: QuickCommand) => void;
  onManage: () => void;
  onClose: () => void;
}) {
  useLocale();
  return (
    <nav className="quick-command-bar" aria-label={t("quick-command-bar")}>
      <strong>{t("quick-commands")}</strong>
      <div className="quick-command-strip">
        {commands.length ? commands.map((command) => (
          <button
            key={command.id}
            type="button"
            className="quick-command-run"
            title={`${command.label} · ${command.appendEnter ? t("run") : t("insert")}\n${command.command}`}
            aria-label={t("quick-command", [command.appendEnter ? t("run") : t("insert"), command.label])}
            disabled={!activeSessionConnected}
            onClick={() => onRun(command)}
          >
            {command.appendEnter ? <Play size={11} /> : <Pencil size={11} />}
            <span>{command.label}</span>
          </button>
        )) : (
          <button type="button" className="quick-command-empty" onClick={onManage}><Plus size={12} /><span>{t("add-command")}</span></button>
        )}
      </div>
      <span className="quick-command-target" title={activeSessionName || t("no-session-open")}>{activeSessionName || t("no-session-open")}</span>
      <button type="button" className="quick-command-tool" title={t("manage-quick-commands")} aria-label={t("manage-quick-commands")} onClick={onManage}><Settings size={14} /></button>
      <button type="button" className="quick-command-tool" title={t("hide-quick-bar")} aria-label={t("hide-quick-bar")} onClick={onClose}><X size={14} /></button>
    </nav>
  );
}

function WorkspaceGroupMoveDialog({
  root,
  sourcePaneId,
  mode,
  sessions,
  onMove,
  onClose,
}: {
  root: WorkspaceNode | null;
  sourcePaneId: string;
  mode: "view" | "group";
  sessions: SessionSummary[];
  onMove: (sourcePaneId: string, targetPaneId: string) => void;
  onClose: () => void;
}) {
  useLocale();
  const groups = workspacePaneLeaves(root);
  const source = groups.find((pane) => pane.id === sourcePaneId);
  const sourceView = source ? workspacePaneActiveView(source) : undefined;
  const sourceSession = sessions.find((session) => session.profile.id === sourceView?.sessionId);
  const targets = groups.filter((pane) => pane.id !== sourcePaneId);
  const title = mode === "group"
    ? t("merge-group-views", [source?.views.length ?? 0])
    : t("move-view", [sourceView?.title || sourceSession?.profile.name || t("session-unavailable")]);
  return (
    <div className="dialog-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div
        className="wind-dialog workspace-group-move-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !event.defaultPrevented && !event.nativeEvent.isComposing) {
            event.preventDefault();
            event.stopPropagation();
            onClose();
          }
        }}
      >
        <header className="dialog-title">
          <span>{title}</span>
          <button type="button" title={t("close")} aria-label={t("close")} onClick={onClose}><X size={18} /></button>
        </header>
        <div className="workspace-group-targets">
          {targets.map((pane) => {
            const index = groups.findIndex((group) => group.id === pane.id);
            const activeView = workspacePaneActiveView(pane);
            const activeSession = sessions.find((session) => session.profile.id === activeView.sessionId);
            const mergedCount = mode === "group"
              ? pane.views.length + (source?.views.length ?? 0)
              : pane.views.length + 1;
            const isFull = mergedCount > MAX_WORKSPACE_GROUP_TABS;
            return (
              <button
                type="button"
                key={pane.id}
                disabled={isFull}
                aria-label={t("group", [mode === "group" ? t("merge-group-into") : t("move-view-into"), index + 1])}
                onClick={() => onMove(sourcePaneId, pane.id)}
              >
                <span className="workspace-group-index">{index + 1}</span>
                <strong>{activeView.title || activeSession?.profile.name || t("session-unavailable")}</strong>
                <small>{pane.views.length}{t("views")}{isFull ? t("limit-exceeded") : mode === "group" ? t("after-merging", [mergedCount]) : ""}</small>
                <ArrowRightLeft size={14} />
              </button>
            );
          })}
          {!targets.length ? <div className="empty-pane top">{t("no-other-groups-available")}</div> : null}
        </div>
      </div>
    </div>
  );
}

function TerminalPaneGrid({
  root,
  sessions,
  activePaneId,
  zoomedPaneId,
  activeId,
  eventsBySession,
  oneKeys,
  oneKeyCompletionEnabled,
  completionSettings,
  completionHistoryBySession,
  completionQuickCommands,
  mouseReporting,
  copyOnSelect,
  blockSelection,
  connectionBusyIds,
  serialControlBusyIds,
  onInput,
  onCommandSubmit,
  onOneKeyCompletion,
  onKeyModeChange,
  onConnect,
  onDisconnect,
  onSetSerialLine,
  onSendSerialBreak,
  onActivate,
  onCloseView,
  onRenameView,
  onOpenViewContextMenu,
  onMoveViewDrop,
  onSplitViewDrop,
  onSplitRatioChange,
  onNewSession,
  onOpenLocalTerminal,
  onImportSessions,
}: {
  root: WorkspaceNode | null;
  sessions: SessionSummary[];
  activePaneId: string;
  zoomedPaneId: string;
  activeId: string;
  eventsBySession: Record<string, SessionEvent[]>;
  oneKeys: readonly OneKeySummary[];
  oneKeyCompletionEnabled: boolean;
  completionSettings: unknown;
  completionHistoryBySession: Readonly<Record<string, readonly string[]>>;
  completionQuickCommands: readonly QuickCommand[];
  mouseReporting: boolean;
  copyOnSelect: boolean;
  blockSelection: boolean;
  connectionBusyIds: ReadonlySet<string>;
  serialControlBusyIds: ReadonlySet<string>;
  onInput: (
    sessionId: string,
    text: string,
    origin: SyncInputOrigin,
    options?: TerminalInputSendOptions,
  ) => void | Promise<void>;
  onCommandSubmit: CommandSubmitHandler;
  onOneKeyCompletion: (
    sessionId: string,
    oneKeyId: string,
    field: OneKeyPromptField,
    promptEventId: string,
  ) => Promise<void>;
  onKeyModeChange: (paneId: string, viewId: string, keyMode: TerminalKeyMode) => void;
  onConnect: (sessionId: string) => void;
  onDisconnect: (sessionId: string) => void;
  onSetSerialLine: (sessionId: string, line: "dtr" | "rts", value: boolean) => void;
  onSendSerialBreak: (sessionId: string) => void;
  onActivate: (paneId: string, viewId: string) => void;
  onCloseView: (paneId: string, viewIds: string[]) => void;
  onRenameView: (paneId: string, viewId?: string) => void;
  onOpenViewContextMenu: (paneId: string, viewId: string, x: number, y: number) => void;
  onMoveViewDrop: (sourcePaneId: string, viewId: string, targetPaneId: string, targetIndex: number) => void;
  onSplitViewDrop: (
    sourcePaneId: string,
    viewId: string,
    targetPaneId: string,
    edge: WorkspacePaneDirection,
  ) => void;
  onSplitRatioChange: (splitId: string, ratio: number) => void;
  onNewSession: () => void;
  onOpenLocalTerminal: () => void;
  onImportSessions: () => void;
}) {
  useLocale();
  if (!root) {
    const active = sessions.find((session) => session.profile.id === activeId);
    return <TerminalCanvas active={active} events={active ? eventsBySession[active.profile.id] ?? [] : []} focused oneKeys={oneKeys} oneKeyCompletionEnabled={oneKeyCompletionEnabled} completionSettings={completionSettings} completionHistory={active ? completionHistoryBySession[active.profile.id] ?? [] : []} completionQuickCommands={completionQuickCommands} mouseReporting={mouseReporting} copyOnSelect={copyOnSelect} blockSelection={blockSelection} onInput={onInput} onCommandSubmit={onCommandSubmit} onOneKeyCompletion={onOneKeyCompletion} onNewSession={onNewSession} onOpenLocalTerminal={onOpenLocalTerminal} onImportSessions={onImportSessions} />;
  }

  return (
    <div className={`terminal-pane-grid recursive ${blockSelection ? "block-selection" : ""}`}>
      <TerminalWorkspaceNode
        node={root}
        sessions={sessions}
        activePaneId={activePaneId}
        zoomedPaneId={zoomedPaneId}
        canMoveView={workspacePaneLeaves(root).length > 1}
        canCloseView={workspacePaneLeaves(root).reduce((count, pane) => count + pane.views.length, 0) > 1}
        eventsBySession={eventsBySession}
        oneKeys={oneKeys}
        oneKeyCompletionEnabled={oneKeyCompletionEnabled}
        completionSettings={completionSettings}
        completionHistoryBySession={completionHistoryBySession}
        completionQuickCommands={completionQuickCommands}
        mouseReporting={mouseReporting}
        copyOnSelect={copyOnSelect}
        blockSelection={blockSelection}
        connectionBusyIds={connectionBusyIds}
        serialControlBusyIds={serialControlBusyIds}
        onInput={onInput}
        onCommandSubmit={onCommandSubmit}
        onOneKeyCompletion={onOneKeyCompletion}
        onKeyModeChange={onKeyModeChange}
        onConnect={onConnect}
        onDisconnect={onDisconnect}
        onSetSerialLine={onSetSerialLine}
        onSendSerialBreak={onSendSerialBreak}
        onActivate={onActivate}
        onCloseView={onCloseView}
        onRenameView={onRenameView}
        onOpenViewContextMenu={onOpenViewContextMenu}
        onMoveViewDrop={onMoveViewDrop}
        onSplitViewDrop={onSplitViewDrop}
        onSplitRatioChange={onSplitRatioChange}
      />
    </div>
  );
}

const MemoizedTerminalPaneGrid = memo(TerminalPaneGrid);

type TerminalWorkspaceNodeProps = {
  node: WorkspaceNode;
  sessions: SessionSummary[];
  activePaneId: string;
  zoomedPaneId: string;
  canMoveView: boolean;
  canCloseView: boolean;
  eventsBySession: Record<string, SessionEvent[]>;
  oneKeys: readonly OneKeySummary[];
  oneKeyCompletionEnabled: boolean;
  completionSettings: unknown;
  completionHistoryBySession: Readonly<Record<string, readonly string[]>>;
  completionQuickCommands: readonly QuickCommand[];
  mouseReporting: boolean;
  copyOnSelect: boolean;
  blockSelection: boolean;
  connectionBusyIds: ReadonlySet<string>;
  serialControlBusyIds: ReadonlySet<string>;
  onInput: (
    sessionId: string,
    text: string,
    origin: SyncInputOrigin,
    options?: TerminalInputSendOptions,
  ) => void | Promise<void>;
  onCommandSubmit: CommandSubmitHandler;
  onOneKeyCompletion: (
    sessionId: string,
    oneKeyId: string,
    field: OneKeyPromptField,
    promptEventId: string,
  ) => Promise<void>;
  onKeyModeChange: (paneId: string, viewId: string, keyMode: TerminalKeyMode) => void;
  onConnect: (sessionId: string) => void;
  onDisconnect: (sessionId: string) => void;
  onSetSerialLine: (sessionId: string, line: "dtr" | "rts", value: boolean) => void;
  onSendSerialBreak: (sessionId: string) => void;
  onActivate: (paneId: string, viewId: string) => void;
  onCloseView: (paneId: string, viewIds: string[]) => void;
  onRenameView: (paneId: string, viewId?: string) => void;
  onOpenViewContextMenu: (paneId: string, viewId: string, x: number, y: number) => void;
  onMoveViewDrop: (sourcePaneId: string, viewId: string, targetPaneId: string, targetIndex: number) => void;
  onSplitViewDrop: (
    sourcePaneId: string,
    viewId: string,
    targetPaneId: string,
    edge: WorkspacePaneDirection,
  ) => void;
  onSplitRatioChange: (splitId: string, ratio: number) => void;
};

function TerminalWorkspaceNode(props: TerminalWorkspaceNodeProps) {
  useLocale();
  const { node } = props;
  if (node.kind === "split") return <TerminalSplitNode {...props} node={node} />;
  const activeView = workspacePaneActiveView(node);
  const session = props.sessions.find((item) => item.profile.id === activeView.sessionId);
  const serialConnection = session?.profile.connection.kind === "serial" ? session.profile.connection : null;
  const connectionAction = session ? sessionConnectionAction(session.runtime.status) : null;
  const connectionBusy = Boolean(session && props.connectionBusyIds.has(session.profile.id));
  const serialControlBusy = Boolean(session && props.serialControlBusyIds.has(session.profile.id));
  const connectionActionLabel = connectionBusy ? t("disconnecting") : connectionAction === "disconnect" ? t("disconnect") : t("connect");
  const connectionHealth = session ? sessionRuntimeHealthDescription(session.runtime) : "";
  const groupViews = node.views.map((view) => ({
    view,
    session: props.sessions.find((item) => item.profile.id === view.sessionId),
  })).filter((item): item is { view: WorkspaceView; session: SessionSummary } => Boolean(item.session));
  return (
    <section
      className={node.id === props.activePaneId ? "terminal-pane active" : "terminal-pane"}
      data-pane-id={node.id}
      onMouseDown={() => props.onActivate(node.id, node.activeViewId)}
      onDragOver={(event) => {
        if (!isWorkspaceViewDrag(event.dataTransfer)) return;
        const target = event.target instanceof Element ? event.target : null;
        if (target?.closest(".workspace-pane-tabs")) return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = "move";
        clearWorkspaceDropIndicators();
        event.currentTarget.dataset.viewDropZone = workspaceViewDropZone(
          event.currentTarget,
          event.clientX,
          event.clientY,
        );
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          delete event.currentTarget.dataset.viewDropZone;
        }
      }}
      onDrop={(event) => {
        const target = event.target instanceof Element ? event.target : null;
        if (target?.closest(".workspace-pane-tabs")) return;
        const source = readWorkspaceViewDrag(event.dataTransfer);
        const zone = readWorkspaceViewDropZone(event.currentTarget.dataset.viewDropZone);
        clearWorkspaceDropIndicators();
        if (!source || !zone) return;
        event.preventDefault();
        event.stopPropagation();
        if (zone === "center") {
          props.onMoveViewDrop(source.paneId, source.viewId, node.id, node.views.length);
        } else {
          props.onSplitViewDrop(source.paneId, source.viewId, node.id, zone);
        }
      }}
    >
      <header>
        <div
          className="workspace-pane-tabs"
          role="tablist"
          aria-label={t("group-views")}
          onDragOver={(event) => {
            if (!isWorkspaceViewDrag(event.dataTransfer) || event.target !== event.currentTarget) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
            markWorkspaceDropTarget(event.currentTarget, "end");
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) clearWorkspaceDropTarget(event.currentTarget);
          }}
          onDrop={(event) => {
            if (event.target !== event.currentTarget) return;
            const source = readWorkspaceViewDrag(event.dataTransfer);
            clearWorkspaceDropIndicators();
            if (!source) return;
            event.preventDefault();
            event.stopPropagation();
            props.onMoveViewDrop(source.paneId, source.viewId, node.id, node.views.length);
          }}
        >
          {groupViews.map(({ view, session: item }, index) => {
            const isActiveView = view.id === node.activeViewId;
            const label = view.title || item.profile.name;
            const health = sessionRuntimeHealthDescription(item.runtime);
            return (
              <div
                className={`workspace-pane-tab status-${item.runtime.status}${isActiveView ? " active" : ""}${view.color ? " has-color" : ""}`}
                role="presentation"
                data-view-id={view.id}
                draggable={false}
                key={view.id}
                style={view.color ? { "--workspace-view-color": view.color } as CSSProperties : undefined}
                onContextMenu={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  props.onOpenViewContextMenu(node.id, view.id, event.clientX, event.clientY);
                }}
                onDragStart={(event) => {
                  event.stopPropagation();
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData(WORKSPACE_VIEW_DRAG_TYPE, JSON.stringify({ paneId: node.id, viewId: view.id }));
                }}
                onDragEnd={clearWorkspaceDropIndicators}
                onDragOver={(event) => {
                  if (!isWorkspaceViewDrag(event.dataTransfer)) return;
                  event.preventDefault();
                  event.stopPropagation();
                  event.dataTransfer.dropEffect = "move";
                  const position = event.clientX < event.currentTarget.getBoundingClientRect().left + event.currentTarget.offsetWidth / 2
                    ? "before"
                    : "after";
                  markWorkspaceDropTarget(event.currentTarget, position);
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) clearWorkspaceDropTarget(event.currentTarget);
                }}
                onDrop={(event) => {
                  const source = readWorkspaceViewDrag(event.dataTransfer);
                  const position = event.currentTarget.dataset.dropPosition;
                  clearWorkspaceDropIndicators();
                  if (!source || (position !== "before" && position !== "after")) return;
                  event.preventDefault();
                  event.stopPropagation();
                  props.onMoveViewDrop(source.paneId, source.viewId, node.id, position === "before" ? index : index + 1);
                }}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActiveView}
                  aria-label={label}
                  aria-description={health}
                  className="workspace-pane-tab-label"
                  title={`${label}\n${health}`}
                  onMouseDown={(event) => event.stopPropagation()}
                  onDoubleClick={(event) => {
                    event.stopPropagation();
                    props.onRenameView(node.id, view.id);
                  }}
                  onAuxClick={(event) => {
                    if (event.button !== 1) return;
                    event.preventDefault();
                    event.stopPropagation();
                    if (props.canCloseView) props.onCloseView(node.id, [view.id]);
                  }}
                  onClick={(event) => {
                    event.stopPropagation();
                    props.onActivate(node.id, view.id);
                  }}
                >
                  <span className="session-status-dot" aria-hidden="true" />
                  {shellElevationRequested(item.profile) ? <ShellElevationIndicator profile={item.profile} /> : null}
                  <span>{label}</span>
                </button>
                <button
                  type="button"
                  className="workspace-pane-tab-close"
                  title={t("close-view-2", [label])}
                  aria-label={t("close-view-2", [label])}
                  disabled={!props.canCloseView}
                  onMouseDown={(event) => event.stopPropagation()}
                  onClick={(event) => {
                    event.stopPropagation();
                    props.onCloseView(node.id, [view.id]);
                  }}
                >
                  <X size={11} />
                </button>
              </div>
            );
          })}
          {!groupViews.length ? <strong>{t("session-unavailable")}</strong> : null}
        </div>
        {session && serialConnection && session.runtime.status === "connected" ? (
          <div className="pane-serial-tools" aria-label={t("serial-line-controls")} aria-busy={serialControlBusy}>
            <button
              type="button"
              className={serialConnection.dtr ? "active" : ""}
              aria-pressed={serialConnection.dtr}
              aria-busy={serialControlBusy}
              disabled={serialControlBusy}
              title={t("toggle-dtr")}
              onClick={(event) => {
                event.stopPropagation();
                props.onSetSerialLine(session.profile.id, "dtr", !serialConnection.dtr);
              }}
            >DTR</button>
            <button
              type="button"
              className={serialConnection.rts ? "active" : ""}
              aria-pressed={serialConnection.rts}
              aria-busy={serialControlBusy}
              disabled={serialControlBusy}
              title={t("toggle-rts")}
              onClick={(event) => {
                event.stopPropagation();
                props.onSetSerialLine(session.profile.id, "rts", !serialConnection.rts);
              }}
            >RTS</button>
            <button
              type="button"
              title={t("send-break")}
              aria-busy={serialControlBusy}
              disabled={serialControlBusy}
              onClick={(event) => {
                event.stopPropagation();
                props.onSendSerialBreak(session.profile.id);
              }}
            >BRK</button>
          </div>
        ) : null}
        {session ? (
          <button
            type="button"
            className={`connection-toggle ${session.runtime.status}`}
            title={`${connectionActionLabel} ${session.profile.name}\n${connectionHealth}`}
            aria-label={`${connectionActionLabel} ${session.profile.name}`}
            aria-description={connectionHealth}
            aria-busy={connectionBusy}
            disabled={connectionBusy}
            onClick={(event) => {
              event.stopPropagation();
              if (connectionAction === "disconnect") props.onDisconnect(session.profile.id);
              else props.onConnect(session.profile.id);
            }}
          >
            {connectionAction === "disconnect" ? <Square size={11} /> : <Play size={12} />}
          </button>
        ) : null}
      </header>
      <TerminalCanvas
        viewId={activeView.id}
        active={session}
        events={session ? props.eventsBySession[activeView.sessionId] ?? [] : []}
        focused={node.id === props.activePaneId}
        oneKeys={props.oneKeys}
        oneKeyCompletionEnabled={props.oneKeyCompletionEnabled}
        completionSettings={props.completionSettings}
        completionHistory={props.completionHistoryBySession[activeView.sessionId] ?? []}
        completionQuickCommands={props.completionQuickCommands}
        mouseReporting={props.mouseReporting}
        copyOnSelect={props.copyOnSelect}
        blockSelection={props.blockSelection}
        keyMode={activeView.keyMode}
        onKeyModeChange={(keyMode) => props.onKeyModeChange(node.id, activeView.id, keyMode)}
        onInput={props.onInput}
        onCommandSubmit={props.onCommandSubmit}
        onOneKeyCompletion={props.onOneKeyCompletion}
      />
    </section>
  );
}

function TerminalSplitNode(props: Omit<TerminalWorkspaceNodeProps, "node"> & { node: WorkspaceSplitNode }) {
  useLocale();
  const { node } = props;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const resizePointerRef = useRef<{ pointerId: number; x: number; y: number; ratio: number; length: number; moved: boolean } | null>(null);
  const firstTrack = `${node.ratio}fr`;
  const secondTrack = `${1 - node.ratio}fr`;
  const zoomFirst = Boolean(props.zoomedPaneId && findWorkspacePane(node.first, props.zoomedPaneId));
  const zoomSecond = Boolean(props.zoomedPaneId && findWorkspacePane(node.second, props.zoomedPaneId));
  const zoomed = zoomFirst || zoomSecond;
  const style: CSSProperties = node.direction === "horizontal"
    ? { gridTemplateRows: zoomed ? "minmax(0, 1fr)" : `minmax(0, ${firstTrack}) 5px minmax(0, ${secondTrack})` }
    : { gridTemplateColumns: zoomed ? "minmax(0, 1fr)" : `minmax(0, ${firstTrack}) 5px minmax(0, ${secondTrack})` };

  function updateFromPointer(event: ReactPointerEvent<HTMLButtonElement>) {
    const gesture = resizePointerRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const delta = node.direction === "horizontal" ? event.clientY - gesture.y : event.clientX - gesture.x;
    if (delta === 0 && !gesture.moved) return;
    gesture.moved = true;
    props.onSplitRatioChange(node.id, gesture.ratio + delta / gesture.length);
  }

  function handleSplitterKey(event: React.KeyboardEvent<HTMLButtonElement>) {
    const decrease = node.direction === "horizontal" ? event.key === "ArrowUp" : event.key === "ArrowLeft";
    const increase = node.direction === "horizontal" ? event.key === "ArrowDown" : event.key === "ArrowRight";
    let ratio: number | null = decrease ? node.ratio - 0.05 : increase ? node.ratio + 0.05 : null;
    if (event.key === "Home") ratio = MIN_WORKSPACE_SPLIT_RATIO;
    if (event.key === "End") ratio = MAX_WORKSPACE_SPLIT_RATIO;
    if (ratio === null) return;
    event.preventDefault();
    props.onSplitRatioChange(node.id, ratio);
  }

  return (
    <div
      ref={containerRef}
      className={`terminal-split ${node.direction}`}
      data-split-id={node.id}
      data-zoom-branch={zoomFirst ? "first" : zoomSecond ? "second" : undefined}
      style={style}
    >
      <div className="terminal-split-child" hidden={zoomSecond}>
        <TerminalWorkspaceNode {...props} node={node.first} />
      </div>
      <button
        type="button"
        className="terminal-splitter"
        hidden={zoomed}
        role="separator"
        aria-label={node.direction === "horizontal" ? t("resize-upper-lower-panes") : t("resize-left-right-panes")}
        aria-orientation={node.direction === "horizontal" ? "horizontal" : "vertical"}
        aria-valuemin={Math.round(MIN_WORKSPACE_SPLIT_RATIO * 100)}
        aria-valuemax={Math.round(MAX_WORKSPACE_SPLIT_RATIO * 100)}
        aria-valuenow={Math.round(node.ratio * 100)}
        title={node.direction === "horizontal" ? t("drag-to-resize-upper-lower-panes-double-click-to") : t("drag-to-resize-left-right-panes-double-click-to")}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          const bounds = containerRef.current?.getBoundingClientRect();
          if (!bounds) return;
          const divider = event.currentTarget.getBoundingClientRect();
          const first = event.currentTarget.previousElementSibling?.getBoundingClientRect();
          const length = Math.max(1, node.direction === "horizontal" ? bounds.height - divider.height : bounds.width - divider.width);
          const ratio = first ? (node.direction === "horizontal" ? first.height : first.width) / length : node.ratio;
          event.preventDefault();
          event.currentTarget.focus({ preventScroll: true });
          event.currentTarget.setPointerCapture(event.pointerId);
          resizePointerRef.current = {
            pointerId: event.pointerId, x: event.clientX, y: event.clientY, ratio, length, moved: false,
          };
        }}
        onPointerMove={(event) => {
          if (resizePointerRef.current?.pointerId !== event.pointerId || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
          if ((event.buttons & 1) === 0) {
            resizePointerRef.current = null;
            event.currentTarget.releasePointerCapture(event.pointerId);
            return;
          }
          updateFromPointer(event);
        }}
        onPointerUp={(event) => {
          if (resizePointerRef.current?.pointerId !== event.pointerId) return;
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            updateFromPointer(event);
            resizePointerRef.current = null;
            event.currentTarget.releasePointerCapture(event.pointerId);
          } else resizePointerRef.current = null;
        }}
        onPointerCancel={(event) => {
          if (resizePointerRef.current?.pointerId === event.pointerId) resizePointerRef.current = null;
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        }}
        onLostPointerCapture={(event) => {
          if (resizePointerRef.current?.pointerId === event.pointerId) resizePointerRef.current = null;
        }}
        onDoubleClick={() => props.onSplitRatioChange(node.id, 0.5)}
        onKeyDown={handleSplitterKey}
      />
      <div className="terminal-split-child" hidden={zoomFirst}>
        <TerminalWorkspaceNode {...props} node={node.second} />
      </div>
    </div>
  );
}

type TerminalCanvasProps = {
  viewId?: string;
  active?: SessionSummary;
  events: SessionEvent[];
  focused?: boolean;
  oneKeys?: readonly OneKeySummary[];
  oneKeyCompletionEnabled?: boolean;
  completionSettings?: unknown;
  completionHistory?: readonly string[];
  completionQuickCommands?: readonly QuickCommand[];
  mouseReporting?: boolean;
  copyOnSelect?: boolean;
  blockSelection?: boolean;
  keyMode?: TerminalKeyMode;
  onKeyModeChange?: (keyMode: TerminalKeyMode) => void;
  onInput: (
    sessionId: string,
    text: string,
    origin: SyncInputOrigin,
    options?: TerminalInputSendOptions,
  ) => void | Promise<void>;
  onCommandSubmit?: CommandSubmitHandler;
  onOneKeyCompletion?: (
    sessionId: string,
    oneKeyId: string,
    field: OneKeyPromptField,
    promptEventId: string,
  ) => Promise<void>;
  onNewSession?: () => void;
  onOpenLocalTerminal?: () => void;
  onImportSessions?: () => void;
};

function TerminalCanvas(props: TerminalCanvasProps) {
  useLocale();
  return (
    <Suspense fallback={<div className="terminal-canvas"><div className="terminal-empty">{t("loading-terminal")}</div></div>}>
      <LazyTerminalCanvas {...props} />
    </Suspense>
  );
}

function isWorkspaceHotkeyTarget(target: EventTarget | null) {
  if (hasActiveInteractionLayer()) return false;
  const element = target instanceof Element ? target : document.activeElement;
  const pane = element?.closest(".terminal-pane");
  if (pane && !pane.classList.contains("active")) return false;
  if (element?.closest(".terminal-search-bar, .terminal-goto-line, .terminal-free-input, .terminal-one-key-completion")) return false;
  return Boolean(element?.closest(".terminal-host, .terminal-pane-grid"));
}

function consumeWorkspaceHotkey(event: KeyboardEvent) {
  event.preventDefault();
  event.stopPropagation();
}

function isModifierKeyEvent(event: KeyboardEvent) {
  return ["Alt", "Control", "Meta", "Shift"].includes(event.key);
}

function isPlainEscape(event: KeyboardEvent) {
  return event.code === "Escape" && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
}

function focusWorkspacePaneInput(paneId: string) {
  window.requestAnimationFrame(() => {
    const pane = [...document.querySelectorAll<HTMLElement>(".terminal-pane")]
      .find((item) => item.dataset.paneId === paneId);
    pane?.querySelector<HTMLTextAreaElement>(".xterm-helper-textarea")?.focus({ preventScroll: true });
  });
}

const WORKSPACE_VIEW_DRAG_TYPE = "application/x-portmate-workspace-view";
type WorkspaceViewDropZone = WorkspacePaneDirection | "center";
const workspaceViewDropZones: readonly WorkspaceViewDropZone[] = ["left", "right", "up", "down", "center"];

function isWorkspaceViewDrag(dataTransfer: DataTransfer) {
  return Array.from(dataTransfer.types).includes(WORKSPACE_VIEW_DRAG_TYPE);
}

function readWorkspaceViewDrag(dataTransfer: DataTransfer): { paneId: string; viewId: string } | null {
  if (!isWorkspaceViewDrag(dataTransfer)) return null;
  try {
    const source = JSON.parse(dataTransfer.getData(WORKSPACE_VIEW_DRAG_TYPE)) as Record<string, unknown>;
    const paneId = typeof source.paneId === "string" ? source.paneId : "";
    const viewId = typeof source.viewId === "string" ? source.viewId : "";
    if (!paneId || !viewId || paneId.length > 128 || viewId.length > 128 || /[\u0000-\u001f\u007f]/.test(`${paneId}${viewId}`)) return null;
    return { paneId, viewId };
  } catch {
    return null;
  }
}

function workspaceViewDropZone(element: HTMLElement, clientX: number, clientY: number): WorkspaceViewDropZone {
  return workspacePointerDropZone(element.getBoundingClientRect(), clientX, clientY);
}

function readWorkspaceViewDropZone(value: string | undefined): WorkspaceViewDropZone | null {
  return workspaceViewDropZones.includes(value as WorkspaceViewDropZone)
    ? value as WorkspaceViewDropZone
    : null;
}

function markWorkspaceDropTarget(element: HTMLElement, position: "before" | "after" | "end") {
  clearWorkspaceDropIndicators();
  element.dataset.dropPosition = position;
}

function clearWorkspaceDropTarget(element: HTMLElement) {
  delete element.dataset.dropPosition;
}

function clearWorkspaceDropIndicators() {
  document.querySelectorAll<HTMLElement>("[data-drop-position]").forEach(clearWorkspaceDropTarget);
  document.querySelectorAll<HTMLElement>("[data-view-drop-zone]").forEach((element) => {
    delete element.dataset.viewDropZone;
  });
}

function SysmonApplet({ session, onOpen }: { session: SessionSummary; onOpen: () => void }) {
  useLocale();
  const [watching, setWatching] = useState(false);
  const remote = isSshLikeProfile(session.profile);
  const canWatch = !remote || session.runtime.status === "connected";
  const live = useSysmonLiveState(session.profile.id);
  useSysmonLivePolling(session.profile.id, watching && canWatch);
  const snapshot = watching ? sysmonSnapshotForDisplay(live.snapshot, canWatch) : null;
  const busy = watching && live.busy;
  const error = watching ? live.error : "";

  useEffect(() => {
    if (!canWatch) setWatching(false);
  }, [canWatch]);

  function toggleWatching() {
    setWatching((current) => !current);
  }

  const title = error
    ? `${t("sysmon")}: ${error}`
    : snapshot
      ? t("cpu-memory-load-rx-kib-s-tx-kib-s", [snapshot.cpuPercent.toFixed(1), snapshot.memoryPercent.toFixed(1), snapshot.loadAverage.map((value) => value.toFixed(2)).join(" / "), snapshot.rxKbps.toFixed(1), snapshot.txKbps.toFixed(1), formatSysmonUptime(snapshot.uptimeSeconds), formatDateTime(snapshot.ts)])
      : remote && !canWatch
        ? t("sysmon-remote-session-disconnected")
        : t("sysmon");

  return (
    <div className={`sysmon-applet${watching ? " active" : ""}${error ? " error" : ""}`} title={title}>
      <button
        type="button"
        className="sysmon-applet-toggle"
        aria-label={watching ? t("stop-sysmon-monitoring") : t("start-sysmon-monitoring")}
        aria-pressed={watching}
        disabled={!canWatch}
        onClick={toggleWatching}
      >
        <Activity size={14} className={busy ? "loading" : ""} />
      </button>
      <button type="button" className="sysmon-applet-summary" aria-label={t("open-sysmon-details")} onClick={onOpen}>
        {snapshot ? (
          <>
            <span>CPU <b className={sysmonPercentLevel(snapshot.cpuPercent)}>{snapshot.cpuPercent.toFixed(1)}%</b></span>
            <span>MEM <b className={sysmonPercentLevel(snapshot.memoryPercent)}>{snapshot.memoryPercent.toFixed(1)}%</b></span>
          </>
        ) : <span>{t("sysmon")}</span>}
      </button>
    </div>
  );
}


function HostKeyConfirmDialog({
  state,
  onDecision,
  onOpenSettings,
  onClose,
}: {
  state: HostKeyPromptState;
  onDecision: (decision: HostKeyDecisionValue, reconnect: boolean) => void;
  onOpenSettings: () => void;
  onClose: () => void;
}) {
  useLocale();
  const evaluation = state.scan?.evaluation;
  const observation = state.scan?.observation;
  const fingerprint = evaluation?.status === "mismatch" ? evaluation.observedFingerprintSha256 : evaluation?.status === "unknown" ? evaluation.fingerprintSha256 : evaluation?.status === "trusted" ? evaluation.fingerprintSha256 : "";
  const statusLabel = evaluation?.status === "mismatch" ? t("host-key-changed") : evaluation?.status === "unknown" ? t("unknown-host-key") : evaluation?.status === "trusted" ? t("trusted-host-key") : t("scanning-host-key");
  const expected = evaluation?.status === "mismatch" ? evaluation.expected.map((key) => key.fingerprintSha256).join(", ") : "";
  const scanLabel = state.scan?.label ?? t("ssh-target");

  return (
    <div className="dialog-backdrop hostkey-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !state.busy) {
        onClose();
      }
    }}>
      <section
        className="wind-dialog hostkey-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-label={statusLabel}
        onKeyDown={(event) => {
          if (!state.busy && event.key === "Escape" && !event.defaultPrevented && !event.nativeEvent.isComposing) {
            event.preventDefault();
            event.stopPropagation();
            onClose();
          }
        }}
      >
        <header className="dialog-title">
          <span className="app-icon" />
          <div>
            <strong>{statusLabel}</strong>
            <small>{scanLabel} · {describeProfileEndpoint(state.profile)}</small>
          </div>
          <button onClick={onClose} disabled={state.busy}><X size={20} /></button>
        </header>
        <section className="hostkey-content">
          <div className="hostkey-warning">{state.message}</div>
          {state.busy && !state.scan ? <div className="hostkey-row"><span>{t("status")}</span><strong>{t("scanning")}</strong></div> : null}
          {observation ? (
            <>
              <div className="hostkey-row"><span>{t("target")}</span><strong>{observation.alias ?? observation.host}:{observation.port}</strong></div>
              <div className="hostkey-row"><span>{t("route")}</span><strong>{scanLabel}</strong></div>
              <div className="hostkey-row"><span>{t("algorithm")}</span><strong>{observation.algorithm}</strong></div>
              <div className="hostkey-fingerprint"><span>SHA-256</span><code>{fingerprint}</code></div>
              {expected ? <div className="hostkey-fingerprint expected"><span>{t("saved-2")}</span><code>{expected}</code></div> : null}
            </>
          ) : null}
          {state.scanError ? <div className="utility-error">{localizeDiagnostic(state.scanError)}</div> : null}
        </section>
        <footer className="hostkey-actions">
          {state.scan ? (
            <>
              <button type="button" onClick={() => onDecision("trust-once", true)} disabled={state.busy}>{t("trust-once-and-reconnect")}</button>
              <button type="button" onClick={() => onDecision("append-to-profile", true)} disabled={state.busy}>{t("add-to-profile-and-reconnect")}</button>
              <button type="button" onClick={() => onDecision("append-to-project", true)} disabled={state.busy}>{t("add-to-project-and-reconnect")}</button>
              <button type="button" onClick={() => onDecision("replace-for-profile", true)} disabled={state.busy}>{t("replace-profile-key-and-reconnect")}</button>
            </>
          ) : (
            <button type="button" onClick={onOpenSettings}>{t("open-verification-settings")}</button>
          )}
          <button type="button" onClick={onClose} disabled={state.busy}>{t("reject")}</button>
        </footer>
      </section>
    </div>
  );
}



function createTerminalPrefs() {
  return {
    startupMode: "last",
    startupSessions: ["", "", "", ""],
    terminalTextExportDirectory: "",
    lockOnIdle: false,
    lockScreenTimeoutMinutes: 30,
    requireMasterPassword: false,
    completionEnabled: true,
    oneKeyCompletionEnabled: true,
    semanticHighlightingEnabled: true,
    completionCommandNames: true,
    completionCommandOptions: true,
    completionCommandArgs: true,
    completionHistory: true,
    completionQuickCommands: true,
    completionTriggerChars: 1,
    completionListHeight: 7,
    completionPreviewMode: "none",
    historyEnabled: true,
    historyRetentionDays: "30",
    historyLimit: "10000",
    mouseReporting: true,
    mouseCopyOnSelect: true,
  };
}

function createSessionDraft(): SessionProfile {
  return {
    id: createSessionId(),
    name: "",
    kind: "serial",
    group: "",
    tags: [],
    connection: createSerialConnection(),
    terminal: {
      term: "xterm-256color",
      rows: 32,
      cols: 120,
      scrollback: 20000,
      fontFamily: DEFAULT_TERMINAL_FONT_FAMILY,
      fontSize: 13,
      theme: "portmate-dark",
      backgroundOpacity: 100,
    },
    logging: {
      enabled: false,
      raw: false,
      text: true,
      jsonl: true,
      redactSecrets: true,
      pathTemplate: "{profile}/{date}/{session}.jsonl",
      retentionDays: 0,
    },
    triggers: [],
    transfer: { sftp: true, scp: true, tftp: true, xmodem: true, ymodem: true, zmodem: true, rateLimitBytesPerSecond: null, defaultLocalDir: null },
  };
}

function createOpenSshImportedProfile(candidate: OpenSshImportCandidate): SessionProfile {
  const profile = createSessionDraft();
  return {
    ...profile,
    name: candidate.hostAlias,
    kind: "ssh",
    connection: createOpenSshImportConnection(candidate),
  };
}

function createPuttyImportedProfile(candidate: PuttySessionImportCandidate): SessionProfile {
  const profile = createSessionDraft();
  return {
    ...profile,
    name: candidate.name,
    kind: candidate.kind,
    connection: createPuttyImportConnection(candidate),
    terminal: applyPuttyImportTerminal(profile.terminal, candidate),
  };
}

function createShellImportedProfile(candidate: ShellSessionImportCandidate): SessionProfile {
  const profile = createSessionDraft();
  return {
    ...profile,
    name: candidate.name,
    kind: "shell",
    connection: createShellImportConnection(candidate),
  };
}

function prepareSessionProfile(profile: SessionProfile): SessionProfile {
  const id = profile.id && profile.id !== "draft" ? profile.id : createSessionId();
  const name = profile.name.trim() || defaultSessionName(profile);
  const metadata = normalizeSessionProfileMetadata({ ...profile, name }, name);
  const connection = normalizeConnectionConfig(profile.connection, id);
  return {
    ...profile,
    id,
    name: metadata.name,
    kind: connection.kind,
    connection,
    group: metadata.group,
    tags: metadata.tags,
    terminal: {
      ...normalizeTerminalProfileSettings(profile.terminal),
      theme: normalizeTerminalTheme(profile.terminal.theme),
    },
    logging: {
      ...profile.logging,
      pathTemplate: profile.logging.pathTemplate.trim() || "{profile}/{date}/{session}.jsonl",
      retentionDays: Math.min(3650, Math.max(0, Math.trunc(profile.logging.retentionDays ?? 0))),
    },
  };
}

function normalizeConnectionConfig(connection: ConnectionConfig, profileId: string): ConnectionConfig {
  if (connection.kind === "shell") {
    return { ...connection, program: connection.program.trim() ? connection.program : "", elevated: connection.elevated === true };
  }
  if (connection.kind === "tcp" || connection.kind === "telnet") {
    return normalizeTcpConnectionSettings({
      ...connection,
      host: connection.host.trim(),
      port: Number.isFinite(connection.port) ? Math.min(65535, Math.max(0, Math.trunc(connection.port))) : 0,
      proxy: normalizeProxyConfig(connection.proxy),
    });
  }
  if (connection.kind === "serial") {
    return normalizeSerialConnectionSettings({
      ...connection,
    });
  }
  if (connection.kind !== "ssh" && connection.kind !== "tmux") {
    return connection;
  }
  const normalized = normalizeSshConnectionSettings({
    ...connection,
    proxy: normalizeProxyConfig(connection.proxy),
  });
  const alias = normalized.hostKeyPolicy.alias?.trim();
  return {
    ...normalized,
    jumps: normalized.jumps
      .map((jump) => ({
        host: jump.host.trim(),
        port: Number.isFinite(jump.port) && jump.port > 0 ? Math.min(65535, Math.trunc(jump.port)) : 22,
        username: jump.username.trim() || normalized.username.trim(),
        passwordSecretRef: jump.passwordSecretRef?.trim() || null,
        passphraseSecretRef: jump.passphraseSecretRef?.trim() || null,
        identityRef: jump.identityRef?.trim() || null,
        hostKeyPolicy: normalizeOptionalHostKeyPolicy(jump.hostKeyPolicy),
      }))
      .filter((jump) => jump.host),
    hostKeyPolicy: {
      ...normalized.hostKeyPolicy,
      alias: alias || profileId,
    },
    trustedHostKeys: normalized.trustedHostKeys.filter((key) => key.scope !== "profile" || !key.profileId || key.profileId === profileId),
  };
}

function normalizeOptionalHostKeyPolicy(policy?: HostKeyPolicy | null): HostKeyPolicy | null {
  if (!policy) return null;
  const alias = policy.alias?.trim();
  return {
    ...policy,
    alias: alias || null,
  };
}


function isolateDuplicatedConnection(profileId: string, connection: ConnectionConfig): ConnectionConfig {
  if (connection.kind !== "ssh" && connection.kind !== "tmux") {
    return connection;
  }
  return {
    ...connection,
    hostKeyPolicy: {
      ...connection.hostKeyPolicy,
      alias: profileId,
      trustScope: "profile",
    },
    trustedHostKeys: [],
    identityPolicy: {
      ...connection.identityPolicy,
      lastSuccessful: null,
    },
  };
}

function defaultSessionName(profile: SessionProfile) {
  const connection = profile.connection;
  switch (connection.kind) {
    case "shell":
      return connection.program || "Shell";
    case "ssh":
    case "tmux":
      return formatSshTarget(connection) || "SSH";
    case "telnet":
    case "tcp":
      return formatTcpConnectionTarget(connection.kind, connection)
        || (connection.kind === "telnet" ? "Telnet" : "Tcp");
    case "serial":
      return connection.port || "Serial";
  }
}

function createSessionId() {
  const random = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `session-${random}`;
}

function createSessionSummary(profile: SessionProfile): SessionSummary {
  const now = new Date().toISOString();
  return {
    profile,
    runtime: {
      sessionId: profile.id,
      paneId: `${profile.id}:main`,
      status: "disconnected",
      title: profile.name,
      cwd: null,
      connectedSince: null,
      lastActivity: now,
      lastDisconnect: null,
      lastDisconnectReason: null,
      activeTransport: profile.kind,
    },
    logLines: 0,
    lastLine: null,
  };
}


async function playTriggerSound(name: string) {
  const AudioContextClass = window.AudioContext;
  if (!AudioContextClass) return;
  const context = new AudioContextClass();
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const frequency = name === "alert" ? 880 : name === "chime" ? 660 : 440;
  oscillator.frequency.value = frequency;
  oscillator.type = name === "alert" ? "square" : "sine";
  gain.gain.setValueAtTime(0.0001, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.12, context.currentTime + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.22);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + 0.24);
  oscillator.addEventListener("ended", () => void context.close(), { once: true });
  await context.resume();
}

function setSessionStatus(session: SessionSummary, status: SessionStatus, reason?: string): SessionSummary {
  const now = new Date().toISOString();
  return {
    ...session,
    runtime: {
      ...transitionSessionRuntimeStatus(session.runtime, status, now, reason),
      title: session.profile.name,
      activeTransport: session.profile.kind,
    },
  };
}

function createLocalSystemEvent(profile: SessionProfile, text: string): SessionEvent {
  const now = new Date().toISOString();
  return {
    id: `event-${now}-${Math.random().toString(16).slice(2)}`,
    sessionId: profile.id,
    paneId: `${profile.id}:main`,
    ts: now,
    direction: "system",
    stream: "control",
    bytesRef: null,
    text,
    annotations: {},
  };
}

function applyConnectionCredentials(profile: SessionProfile, credentials: ConnectionCredentials): SessionProfile {
  if (!credentials.username || !isSshLikeProfile(profile)) {
    return profile;
  }
  return {
    ...profile,
    connection: {
      ...profile.connection,
      username: credentials.username,
    },
  };
}

function emptyConnectionCredentials(): ConnectionCredentials {
  return {
    username: null,
    password: null,
    passphrase: null,
    oneKeyId: null,
    savePassword: false,
    savePassphrase: false,
  };
}

function portableVaultStatusLabel(status: PortableVaultStatus | null): string {
  if (!status) return t("loading");
  if (status.unlocked) return t("unlocked");
  if (status.exists) return t("locked");
  return t("not-created");
}

async function persistConnectionSecrets(
  profile: SessionProfile,
  credentials: ConnectionCredentials,
): Promise<{ profile: SessionProfile; createdSecretRefs: string[] }> {
  if (!isBackendAvailable() || !isSshLikeProfile(profile)) {
    return { profile, createdSecretRefs: [] };
  }
  let connection = profile.connection;
  const createdSecretRefs: string[] = [];
  try {
    if (credentials.savePassword && credentials.password) {
      const response = await invokeBackend<{ secretRef: string }>("save_secret", {
        request: { secretRef: null, secret: credentials.password, storage: "portable" },
      });
      createdSecretRefs.push(response.secretRef);
      connection = { ...connection, passwordSecretRef: response.secretRef };
    }
    if (credentials.savePassphrase && credentials.passphrase) {
      const response = await invokeBackend<{ secretRef: string }>("save_secret", {
        request: { secretRef: null, secret: credentials.passphrase, storage: "portable" },
      });
      createdSecretRefs.push(response.secretRef);
      connection = { ...connection, passphraseSecretRef: response.secretRef };
    }
  } catch (error) {
    const cleanupErrors = await deleteUnreferencedSecrets(createdSecretRefs);
    if (cleanupErrors.length) {
      throw new Error(t("failed-to-clean-up-saved-credentials", [formatError(error), cleanupErrors.join("；")]));
    }
    throw error;
  }
  return { profile: { ...profile, connection }, createdSecretRefs };
}

async function deleteUnreferencedSecrets(secretRefs: readonly string[]): Promise<string[]> {
  const errors: string[] = [];
  for (const secretRef of [...new Set(secretRefs)].reverse()) {
    try {
      await invokeBackend("delete_secret", { secretRef });
    } catch (error) {
      errors.push(formatError(error));
    }
  }
  return errors;
}


function isSshLikeProfile(profile: SessionProfile): profile is SessionProfile & { connection: Extract<ConnectionConfig, { kind: "ssh" | "tmux" }> } {
  return profile.connection.kind === "ssh" || profile.connection.kind === "tmux";
}

function workspacePaneHasTerminalSelection(paneId?: string | null): boolean {
  if (!paneId || typeof document === "undefined") return false;
  const pane = document.querySelector(`.terminal-pane[data-pane-id="${CSS.escape(paneId)}"]`);
  return pane?.querySelector<HTMLElement>(".terminal-host")?.dataset.terminalHasSelection === "true";
}

function isHostKeyFailure(message: string) {
  const lower = message.toLowerCase();
  return lower.includes("host key") || message.includes("fingerprint") || message.includes("untrusted") || message.includes("changed");
}

function formatError(error: unknown) {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

function logSignature(events: SessionEvent[]) {
  const last = events[events.length - 1];
  // Background shard persistence can fill bytesRef/loggingError on an older
  // event without changing the tail id or timestamp. Include lightweight
  // metadata for every event so the UI refreshes those updates.
  const metadata = events.map((event) => (
    event.id + ":" + (event.bytesRef ?? "") + ":" + (event.annotations.loggingError ?? "")
  )).join("|");
  return events.length + ":" + (last?.id ?? "") + ":" + (last?.ts ?? "") + ":" + metadata;
}

function sessionsSignature(sessions: SessionSummary[]) {
  return JSON.stringify(sessions);
}

function cloneSessionSummaries(sessions: readonly SessionSummary[]): SessionSummary[] {
  if (typeof structuredClone === "function") return structuredClone(sessions) as SessionSummary[];
  return JSON.parse(JSON.stringify(sessions)) as SessionSummary[];
}

function mergeSessionSummaries(current: SessionSummary[], saved: SessionSummary) {
  const index = current.findIndex((session) => session.profile.id === saved.profile.id);
  if (index < 0) return [...current, saved];
  return current.map((session, itemIndex) => itemIndex === index ? saved : session);
}

function saveLocalSessionSummaries(sessions: SessionSummary[]) {
  pendingSessionSummaryCache = sessions;
  if (sessionSummaryCacheTimer !== null) return;
  sessionSummaryCacheTimer = window.setTimeout(flushLocalSessionSummaries, 100);
}

let pendingSessionSummaryCache: SessionSummary[] | null = null;
let sessionSummaryCacheTimer: number | null = null;
function flushLocalSessionSummaries() {
  if (sessionSummaryCacheTimer !== null) window.clearTimeout(sessionSummaryCacheTimer);
  sessionSummaryCacheTimer = null;
  const sessions = pendingSessionSummaryCache;
  pendingSessionSummaryCache = null;
  if (!sessions) return;
  try {
    window.localStorage.setItem("portmate.sessions", JSON.stringify({ version: 1, sessions }));
  } catch {
    // This cache is only a detached-window fallback.
  }
}

async function openWorkspaceWindow(windowId: string): Promise<void> {
  flushLocalSessionSummaries();
  const path = buildWorkspaceWindowPath({ windowId });
  if (!isBackendAvailable()) {
    const popup = window.open(
      path,
      windowId,
      `popup,width=${WORKSPACE_WINDOW_WIDTH},height=${WORKSPACE_WINDOW_HEIGHT},resizable=yes`,
    );
    if (!popup) throw new Error(t("the-browser-blocked-the-workspace-window-allow-portmate-to"));
    popup.focus();
    return;
  }
  const child = new WebviewWindow(windowId, {
    url: path,
    title: "PortMate",
    center: true,
    visible: false,
    width: WORKSPACE_WINDOW_WIDTH,
    height: WORKSPACE_WINDOW_HEIGHT,
    minWidth: WORKSPACE_WINDOW_MIN_WIDTH,
    minHeight: WORKSPACE_WINDOW_MIN_HEIGHT,
    preventOverflow: true,
  });
  await waitForChildWindowReady(child, async () => {
    await placeAndTrackChildWindow(child, {
      storageKey: null,
      width: WORKSPACE_WINDOW_WIDTH,
      height: WORKSPACE_WINDOW_HEIGHT,
      minWidth: WORKSPACE_WINDOW_MIN_WIDTH,
      minHeight: WORKSPACE_WINDOW_MIN_HEIGHT,
    });
    void child.setFocus().catch(() => {});
  }, t("workspace-window-creation-timed-out"));
}

type DetachedPaneWindowController = {
  close: () => Promise<void>;
};

async function openDetachedPaneWindow(
  request: DetachedPaneRequest,
  sessionName: string,
): Promise<DetachedPaneWindowController> {
  flushLocalSessionSummaries();
  const path = buildDetachedPanePath(request);
  if (!isBackendAvailable()) {
    const popup = window.open(path, request.windowId, "popup,width=960,height=680,resizable=yes");
    if (!popup) throw new Error(t("the-browser-blocked-the-detached-window-allow-portmate-to"));
    return { close: async () => popup.close() };
  }
  const child = new WebviewWindow(request.windowId, {
    url: path,
    title: `${sessionName} - PortMate`,
    center: true,
    visible: false,
    width: 960,
    height: 680,
    minWidth: 640,
    minHeight: 400,
    preventOverflow: true,
  });
  await waitForChildWindowReady(child, () => placeAndTrackChildWindow(child, {
    storageKey: detachedPaneWindowGeometryKey(request.viewId),
    width: 960,
    height: 680,
    minWidth: 640,
    minHeight: 400,
  }), t("detached-window-creation-timed-out"));
  return { close: () => child.destroy() };
}

function loadClosedWorkspaceViews(): ClosedWorkspaceView[] {
  const stored = loadLocalValue<unknown>(CLOSED_WORKSPACE_VIEWS_STORAGE_KEY, []);
  if (!Array.isArray(stored)) return [];
  const normalized: ClosedWorkspaceView[] = [];
  for (const entry of stored.slice(-MAX_CLOSED_WORKSPACE_VIEWS)) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const source = entry as Record<string, unknown>;
    const rawView = source.view;
    if (!rawView || typeof rawView !== "object" || Array.isArray(rawView)) continue;
    const view = rawView as Record<string, unknown>;
    const id = typeof view.id === "string" ? view.id.trim() : "";
    const sessionId = typeof view.sessionId === "string" ? view.sessionId.trim() : "";
    if (!id || !sessionId || id.length > 128 || sessionId.length > 256
      || /[\u0000-\u001f\u007f]/u.test(id + sessionId)) continue;
    const pane = sanitizeWorkspaceSnapshot({
      version: 4,
      root: {
        kind: "pane",
        id: "closed-history-pane",
        activeViewId: id,
        views: [{
          id,
          sessionId,
          title: typeof view.title === "string" ? view.title : "",
          color: typeof view.color === "string" ? view.color : "",
          keyMode: view.keyMode,
        }],
      },
      activePaneId: "closed-history-pane",
      activeId: sessionId,
      tabColors: {},
    }).root;
    const normalizedView = pane?.kind === "pane" ? pane.views[0] : undefined;
    if (!normalizedView) continue;
    const paneId = typeof source.paneId === "string" && source.paneId.length <= 128
      && !/[\u0000-\u001f\u007f]/u.test(source.paneId)
      ? source.paneId
      : "";
    const index = typeof source.index === "number" && Number.isFinite(source.index)
      ? Math.max(0, Math.min(100_000, Math.trunc(source.index)))
      : 0;
    normalized.push({ view: normalizedView, paneId, index });
  }
  return normalized;
}

function loadWorkspaceSnapshot(storageKey: string | null = WORKSPACE_STORAGE_KEY): WorkspaceSnapshot {
  const stored = storageKey ? loadLocalValue<unknown>(storageKey, null) : null;
  if (stored) return resetWorkspaceTerminalKeyModes(sanitizeWorkspaceSnapshot(stored));
  if (!storageKey) return { ...emptyWorkspaceSnapshot };
  return sanitizeWorkspaceSnapshot({
    version: 1,
    layout: loadLocalValue<unknown>("portmate.workspaceLayout", "single"),
    paneIds: loadLocalValue<unknown>("portmate.paneIds", []),
    activeId: loadLocalValue<unknown>("portmate.activeId", ""),
    tabColors: loadLocalValue<unknown>("portmate.tabColors", {}),
  });
}

function normalizeTerminalPrefs(value: unknown): TerminalPrefs {
  const defaults = createTerminalPrefs();
  const source = value && typeof value === "object" && !Array.isArray(value)
    ? value as Partial<TerminalPrefs>
    : {};
  const historyLimit = normalizeCommandHistoryInteger(source.historyLimit, 1, MAX_COMMAND_HISTORY_LIMIT, MAX_COMMAND_HISTORY_LIMIT);
  const historyRetentionDays = normalizeCommandHistoryInteger(source.historyRetentionDays, 0, MAX_COMMAND_HISTORY_RETENTION_DAYS, 30);
  return {
    startupMode: source.startupMode === "none" || source.startupMode === "specific" || source.startupMode === "last"
      ? source.startupMode
      : defaults.startupMode,
    startupSessions: normalizeTerminalStartupSessionIds(source.startupSessions),
    terminalTextExportDirectory: normalizeTerminalExportDirectory(source.terminalTextExportDirectory),
    lockOnIdle: booleanPreference(source.lockOnIdle, defaults.lockOnIdle),
    lockScreenTimeoutMinutes: normalizeScreenLockTimeoutMinutes(source.lockScreenTimeoutMinutes),
    requireMasterPassword: booleanPreference(source.requireMasterPassword, defaults.requireMasterPassword),
    completionEnabled: booleanPreference(source.completionEnabled, defaults.completionEnabled),
    oneKeyCompletionEnabled: booleanPreference(source.oneKeyCompletionEnabled, defaults.oneKeyCompletionEnabled),
    semanticHighlightingEnabled: booleanPreference(source.semanticHighlightingEnabled, defaults.semanticHighlightingEnabled),
    completionCommandNames: booleanPreference(source.completionCommandNames, defaults.completionCommandNames),
    completionCommandOptions: booleanPreference(source.completionCommandOptions, defaults.completionCommandOptions),
    completionCommandArgs: booleanPreference(source.completionCommandArgs, defaults.completionCommandArgs),
    completionHistory: booleanPreference(source.completionHistory, defaults.completionHistory),
    completionQuickCommands: booleanPreference(source.completionQuickCommands, defaults.completionQuickCommands),
    completionTriggerChars: [1, 2, 3].includes(source.completionTriggerChars!) ? source.completionTriggerChars! : defaults.completionTriggerChars,
    completionListHeight: [5, 7, 10].includes(source.completionListHeight!) ? source.completionListHeight! : defaults.completionListHeight,
    completionPreviewMode: stringPreference(source.completionPreviewMode, ["none", "input", "top"], defaults.completionPreviewMode),
    historyEnabled: booleanPreference(source.historyEnabled, defaults.historyEnabled),
    historyRetentionDays: String(historyRetentionDays),
    historyLimit: String(historyLimit),
    mouseReporting: booleanPreference(source.mouseReporting, defaults.mouseReporting),
    mouseCopyOnSelect: booleanPreference(source.mouseCopyOnSelect, defaults.mouseCopyOnSelect),
  };
}

function booleanPreference(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function stringPreference(value: unknown, allowed: readonly string[], fallback: string): string {
  return typeof value === "string" && allowed.includes(value) ? value : fallback;
}

function normalizeCommandHistoryInteger(
  value: unknown,
  minimum: number,
  maximum: number,
  fallback: number,
): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(maximum, Math.max(minimum, Math.trunc(parsed)));
}

function loadTerminalPrefs(): TerminalPrefs {
  return normalizeTerminalPrefs(loadLocalValue<unknown>("portmate.terminalPrefs", null));
}

function loadInitialScreenLockState(lockOnStartup = false): ScreenLockState {
  const stored = readStoredScreenLockState();
  return stored ?? (lockOnStartup ? createStartupScreenLockState() : null);
}

function readStoredScreenLockState(fallbackLockedAt = Date.now()): ScreenLockState | null | undefined {
  try {
    const raw = window.localStorage.getItem(SCREEN_LOCK_STORAGE_KEY);
    const decoded = decodeStoredScreenLockMarker(raw, fallbackLockedAt);
    if (!decoded) return null;
    return {
      reason: "restored",
      lockedAt: decoded.marker.lockedAt,
      mode: "preparing",
      restoreVaultLocked: loadScreenLockVaultRestoreState(),
      repairMarker: decoded.recovered,
      message: "",
    };
  } catch {
    return undefined;
  }
}

function createStartupScreenLockState(): NonNullable<ScreenLockState> {
  return {
    reason: "startup",
    lockedAt: Date.now(),
    mode: "preparing",
    restoreVaultLocked: null,
    repairMarker: false,
    message: "",
  };
}

const SCREEN_LOCK_VAULT_RESTORE_STORAGE_KEY = "portmate.screenLock.vaultRestore.v1";

function loadScreenLockVaultRestoreState(): boolean | null {
  try {
    const value = window.sessionStorage.getItem(SCREEN_LOCK_VAULT_RESTORE_STORAGE_KEY);
    if (value === "locked") return true;
    if (value === "unlocked") return false;
  } catch {
    // The current lock can still use its in-memory restore state.
  }
  return null;
}

function saveScreenLockVaultRestoreState(restoreLocked: boolean) {
  try {
    window.sessionStorage.setItem(SCREEN_LOCK_VAULT_RESTORE_STORAGE_KEY, restoreLocked ? "locked" : "unlocked");
  } catch {
    // Reload restoration is unavailable, but the current lock remains protected.
  }
}

function clearScreenLockVaultRestoreState() {
  try {
    window.sessionStorage.removeItem(SCREEN_LOCK_VAULT_RESTORE_STORAGE_KEY);
  } catch {
    // A stale session-only hint cannot unlock the workspace or the vault.
  }
}

function loadLocalValue<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : fallback;
  } catch {
    return fallback;
  }
}

function saveLocalValue<T>(key: string, value: T) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Local preferences remain available in memory when browser storage is unavailable.
  }
}

function cloneSessionProfile(profile: SessionProfile): SessionProfile {
  return JSON.parse(JSON.stringify(profile)) as SessionProfile;
}


function describeProfileEndpoint(profile: SessionProfile) {
  const connection = profile.connection;
  switch (connection.kind) {
    case "ssh":
    case "tmux":
      return connection.username ? `${connection.username}@${connection.endpoint.host}:${connection.endpoint.port}` : `${connection.endpoint.host}:${connection.endpoint.port}`;
    case "serial":
      return connection.port || "serial";
    case "shell":
      return connection.program || "shell";
    case "telnet":
    case "tcp":
      return `${connection.host}:${connection.port}`;
  }
}


function formatSysmonUptime(seconds: number) {
  const wholeSeconds = Math.max(0, Math.trunc(seconds));
  const days = Math.floor(wholeSeconds / 86_400);
  const hours = Math.floor((wholeSeconds % 86_400) / 3_600);
  const minutes = Math.floor((wholeSeconds % 3_600) / 60);
  if (days) return `${days}d ${hours}h`;
  if (hours) return `${hours}h ${minutes}m`;
  if (minutes) return `${minutes}m ${wholeSeconds % 60}s`;
  return `${wholeSeconds}s`;
}

function sysmonPercentLevel(percent: number) {
  if (percent >= 80) return "critical";
  if (percent >= 60) return "warning";
  return "normal";
}

function formatDateTime(value?: string | null) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

function formatHexBytes(bytes: number[]) {
  return bytes.map((byte) => byte.toString(16).padStart(2, "0").toUpperCase()).join(" ");
}
