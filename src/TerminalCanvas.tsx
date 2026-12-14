import { t, useLocale, localizeDiagnostic } from "./i18n";
import { memo, startTransition, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties } from "react";
import { AlignLeft, ArrowDownToLine, Binary, CaseSensitive, ChevronDown, ChevronUp, Columns2, CornerDownLeft, KeyRound, ListOrdered, Lock, Minus, Plus, Regex, Search, SendHorizontal, Trash2, WholeWord, X } from "lucide-react";
import { ClipboardAddon } from "@xterm/addon-clipboard";
import { FitAddon } from "@xterm/addon-fit";
import { SearchAddon } from "@xterm/addon-search";
import type { ISearchOptions } from "@xterm/addon-search";
import { SerializeAddon } from "@xterm/addon-serialize";
import { Unicode11Addon } from "@xterm/addon-unicode11";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { Terminal as XTerm } from "@xterm/xterm";
import type { IMarker } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { listen } from "@tauri-apps/api/event";
import { invokeBackend, isBackendAvailable } from "./api";
import { formatBytes } from "./display-formatters";
import { emptyOneKeyPromptDetectionState, oneKeyPromptCandidates, oneKeyPromptStateFromEvents, reduceOneKeyPromptDetection } from "./one-key-completion-state";
import type { OneKeyPromptDetectionState, OneKeyPromptField, OneKeyTerminalPrompt } from "./one-key-completion-state";
import type { SyncInputOrigin } from "./sync-input-state";
import type { TerminalInputSendOptions } from "./terminal-input-pump";
import { createWriteOnlyClipboardProvider, registerTerminalPasteTarget } from "./terminal-clipboard";
import {
  emptyTerminalCompletionInputState,
  indexTerminalCompletionHistory,
  reduceTerminalCompletionInput,
  terminalCompletionAppendText,
  terminalCompletionSourceLabel,
  terminalCompletionNeedsImmediateRefresh,
  terminalCompletionSuggestions,
  terminalCompletionSupported,
  terminalCompletionUsageHint,
  terminalPrivateInputEndsLine,
} from "./terminal-completion-state";
import type {
  TerminalCompletionInputState,
  TerminalCompletionSuggestion,
} from "./terminal-completion-state";
import { defaultTerminalCompletionPreferences, terminalCompletionPreferencesFromSettings } from "./terminal-completion-prefs";
import type { TerminalCompletionPreferences, TerminalCompletionQuickCommand } from "./terminal-completion-prefs";
import { createTerminalFreeInputPayload, cutTerminalFreeInputRange, MAX_TERMINAL_FREE_INPUT_CHARACTERS, normalizeTerminalFreeInput, terminalFreeInputCharacterCount, TERMINAL_FREE_INPUT_REQUEST_EVENT } from "./terminal-free-input";
import type { TerminalFreeInputRequestDetail } from "./terminal-free-input";
import { TERMINAL_TEXT_EXPORT_REQUEST_EVENT } from "./terminal-export-event";
import type { TerminalTextExportRequestDetail } from "./terminal-export-event";
import { extractTerminalBufferText, extractTerminalSelectionText, MAX_TERMINAL_EXPORT_BYTES } from "./terminal-export-state";
import { resolveTerminalBufferAction, terminalBufferShortcut, TERMINAL_BUFFER_ACTION_REQUEST_EVENT } from "./terminal-buffer-event";
import type { TerminalBufferActionRequestDetail, TerminalBufferType } from "./terminal-buffer-event";
import { terminalBlockSelectionMouseEventInit, terminalSelectionShortcut, TERMINAL_SELECTION_REQUEST_EVENT } from "./terminal-selection-event";
import type { TerminalSelectionRequestDetail } from "./terminal-selection-event";
import { MAX_TERMINAL_GOTO_LINE_QUERY_LENGTH, resolveTerminalGotoLine, terminalGotoCurrentLine, terminalGotoLineStatus, terminalGotoViewportLine } from "./terminal-goto-line";
import type { TerminalGotoLineResolution } from "./terminal-goto-line";
import { TERMINAL_GOTO_LINE_REQUEST_EVENT } from "./terminal-goto-line-event";
import { emptyTerminalKeySequenceState, resolveTerminalKeyModeEvent, setTerminalViewAlternate, terminalKeyModeCursorStyle, terminalLocalNavigationStartRow } from "./terminal-key-mode";
import type { TerminalKeyMode, TerminalKeySequenceState, TerminalLocalCommand } from "./terminal-key-mode";
import { isTerminalFindShortcut, MAX_TERMINAL_SEARCH_QUERY_LENGTH, terminalSearchResultLabel, terminalSearchSeed, TERMINAL_SEARCH_REQUEST_EVENT } from "./terminal-search";
import type { TerminalSearchResult } from "./terminal-search";
import { normalizeTerminalProfileSettings, shouldEnableTerminalWebgl } from "./terminal-settings-state";
import { boundedTerminalFontSize, nextTerminalFontSize, readTerminalFontZoom, subscribeTerminalFontZoom, terminalFontZoomShortcut, writeTerminalFontZoom } from "./terminal-font-zoom";
import type { TerminalFontZoomAction } from "./terminal-font-zoom";
import { SerialColumnDetector } from "./terminal-serial-columns";
import { TerminalInputController } from "./terminal-input-controller";
import { commitTerminalInputAfterWrite, pasteTerminalClipboard, TerminalInputBoundary } from "./terminal-input-boundary";
import type { TerminalInputSnapshot } from "./terminal-input-boundary";
import { recordCommandSubmission } from "./command-submission";
import type { CommandSubmitHandler, CommandSubmissionSource } from "./command-submission";
import {
  terminalSemanticHighlightingEnabled,
  terminalSemanticHighlightingSupported,
  terminalSemanticTokens,
} from "./terminal-semantic-highlighting";
import { terminalSemanticPalettes } from "./terminal-semantic-palette";
import type { TerminalSemanticToken } from "./terminal-semantic-highlighting";
import { visibleSemanticLines, semanticLineCells } from "./terminal-semantic-viewport";
import { terminalSemanticCellSegments } from "./terminal-semantic-cells";
import { rememberTerminalEventId, settleTerminalEventId, terminalEventSnapshotIds, terminalStateCache, terminalStateCacheKey } from "./terminal-state-cache";
import { TerminalReplayBoundary, terminalHistorySuffix } from "./terminal-event-replay";
import { TerminalRawCorrelator } from "./terminal-raw-correlator";
import { TerminalTaskScheduler } from "./terminal-task-scheduler";
import {
  isStandaloneLineErase,
  isTerminalCursorMotionOnly,
  terminalPayloadMayMoveRows,
  terminalPayloadMayOverwriteCursorLine,
  terminalWriteHasOutput,
} from "./terminal-write-state";
import { alternateTerminalScreenSnapshot } from "./terminal-screen-snapshot";
import { inspectTerminalWebglCanvases } from "./terminal-renderer";
import { TerminalRendererController } from "./terminal-renderer-controller";
import { TerminalTimestampIndex } from "./terminal-timestamp-index";
import TerminalTimestampGutter from "./TerminalTimestampGutter";
import { TerminalTimestampViewportStore } from "./terminal-timestamp-viewport";
import type { TerminalTimestampViewport } from "./terminal-timestamp-viewport";
import { trackTerminalCommandInput } from "./terminal-command-line-tracker";
import { useTerminalEditorSubmission } from "./use-terminal-editor-submission";
import { activeModalLayer, MODAL_LAYER_ACTIVATED_EVENT } from "./modal-interaction-boundary";
import type { ModalLayerActivatedDetail } from "./modal-interaction-boundary";
import {
  MAX_TERMINAL_TIMESTAMPS,
  changedAlternateTerminalRows,
  normalizeTerminalTimestamps,
  normalizeTerminalTimestampValue,
  placeTerminalTimestampLabels,
  rebaseTerminalTimestamps,
  resizeAlternateTerminalTimestamps,
  updateAlternateTerminalTimestamps,
  visibleTerminalTimestamps,
} from "./terminal-timestamp-state";
import type { TerminalTimestampEntry } from "./terminal-timestamp-state";
import {
  clearTerminalByteCache,
  readTerminalDisplayMode,
  subscribeTerminalBytePresentation,
  terminalByteBufferStats,
  terminalBytePresentationSnapshot,
  writeTerminalDisplayMode,
} from "./terminal-byte-state";
import type { TerminalByteSelection, TerminalDisplayMode } from "./terminal-byte-state";
import TerminalByteInspector from "./TerminalByteInspector";
import { isTerminalMouseReport, reduceTerminalMouseEncoding, terminalBinaryStringToBytes, terminalMouseEncodingSequence } from "./terminal-mouse";
import type { TerminalMouseEncoding } from "./terminal-mouse";
import { applyTerminalPresentation, normalizeTerminalTheme, terminalTheme } from "./terminal-theme";
import { openTerminalWebLink } from "./terminal-web-link";
import { flushTerminalByteEvents, subscribeTerminalByteEvents, subscribeTerminalLiveEvents } from "./terminal-byte-events";
import type { OneKeySummary, SessionEvent, SessionSummary, TerminalBytesEvent, TerminalLiveEvent } from "./types";

type TerminalCanvasProps = {
  viewId?: string;
  active?: SessionSummary;
  events: SessionEvent[];
  focused?: boolean;
  oneKeys?: readonly OneKeySummary[];
  oneKeyCompletionEnabled?: boolean;
  completionSettings?: unknown;
  completionHistory?: readonly string[];
  completionQuickCommands?: readonly TerminalCompletionQuickCommand[];
  mouseReporting?: boolean;
  copyOnSelect?: boolean;
  blockSelection?: boolean;
  keyMode?: TerminalKeyMode;
  onKeyModeChange?: (mode: TerminalKeyMode) => void;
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

const MAX_SERIALIZED_SCROLLBACK = 2000;
const TERMINAL_RESIZE_SETTLE_MS = 64;
const TERMINAL_SEMANTIC_SETTLE_MS = 180;
const TERMINAL_SEMANTIC_INPUT_IDLE_MS = 220;
const TERMINAL_COMPLETION_INPUT_DEBOUNCE_MS = 80;
const TERMINAL_ALTERNATE_SNAPSHOT_MIN_CHARACTERS = 256;
// Canonical live packets are emitted before the legacy session-event fallback.
// Keep only a short cross-channel grace period so a late raw packet cannot
// stall the terminal write queue for hundreds of milliseconds.
const TERMINAL_RAW_EVENT_CORRELATION_WAIT_MS = 32;
const TERMINAL_PRIVATE_INPUT_TIMEOUT_MS = 60_000;
// Keep an Enter-triggered output-follow transaction alive long enough for a
// slow serial/SSH prompt and the corresponding event reconciliation to land.
// A wheel event releases it immediately so manual scrolling always wins.
const TERMINAL_OUTPUT_FOLLOW_WINDOW_MS = 1_500;
const TERMINAL_WRITE_BATCH_MAX_BYTES = 64 * 1024;
const TERMINAL_WRITE_BATCH_MAX_FRAMES = 64;
const TERMINAL_SENSITIVE_INPUT_PATTERN = /\b(?:password|passphrase|secret|token|pin|otp|verification\s+code)\b[^\r\n]{0,80}[:?]\s*\S*$/i;
const EMPTY_ONE_KEYS: readonly OneKeySummary[] = [];
const EMPTY_COMPLETION_HISTORY: readonly string[] = [];
const EMPTY_COMPLETION_QUICK_COMMANDS: readonly TerminalCompletionQuickCommand[] = [];
let terminalInstanceSequence = 0;
type WebglAddonInstance = import("@xterm/addon-webgl").WebglAddon;
type WebglAddonModule = typeof import("@xterm/addon-webgl");
let webglAddonModulePromise: Promise<WebglAddonModule> | null = null;
type LocalNavigationPosition = { row: number; column: number };
type LocalNavigationState = LocalNavigationPosition & {
  anchor: LocalNavigationPosition | null;
  lineSelection: boolean;
};
type TerminalGotoLineContext = {
  currentLine: number;
  lineCount: number;
  originViewport: number;
  resumeFreeInputSource: "manual" | "normal" | null;
  resumeFreeInputValue: string;
  resumeFreeInputSensitive: boolean;
};
type TerminalTimestampMarker = {
  marker: IMarker;
  ts: string;
};
type TerminalSemanticDecorationLine = {
  marker: IMarker;
  text: string;
  tokens: TerminalSemanticToken[];
  fingerprint: string;
  decorations: Array<{ dispose: () => void }>;
  markers: IMarker[];
};
type PendingTerminalWrite = {
  event: SessionEvent;
  rawBytes?: Uint8Array;
  waitingForRaw?: boolean;
  serialDetectionKey?: string;
};

const terminalSearchDecorations: NonNullable<ISearchOptions["decorations"]> = {
  matchBackground: "#1c2c3c",
  matchBorder: "#68a7ff",
  matchOverviewRuler: "#68a7ff",
  activeMatchBackground: "#45321d",
  activeMatchBorder: "#ffffff",
  activeMatchColorOverviewRuler: "#f4b860",
};
const lightSearchDecorations: NonNullable<ISearchOptions["decorations"]> = {
  matchBackground: "#dee8f5", matchBorder: "#6481a7", matchOverviewRuler: "#6481a7",
  activeMatchBackground: "#ffe6b1", activeMatchBorder: "#815515", activeMatchColorOverviewRuler: "#815515",
};
const emptyTerminalTimestampViewport: TerminalTimestampViewport = {
  bufferType: "normal",
  screenTop: 0,
  cellHeight: 0,
  entries: [],
};

function loadTerminalWebglAddon(): Promise<WebglAddonModule> {
  if (!webglAddonModulePromise) {
    webglAddonModulePromise = import("@xterm/addon-webgl").catch((error) => {
      webglAddonModulePromise = null;
      throw error;
    });
  }
  return webglAddonModulePromise;
}

function TerminalCanvas({
  viewId = "",
  active,
  events,
  focused = false,
  oneKeys = EMPTY_ONE_KEYS,
  oneKeyCompletionEnabled = true,
  completionSettings,
  completionHistory = EMPTY_COMPLETION_HISTORY,
  completionQuickCommands = EMPTY_COMPLETION_QUICK_COMMANDS,
  mouseReporting = true,
  copyOnSelect = true,
  blockSelection = false,
  keyMode = "remote",
  onKeyModeChange = () => {},
  onInput,
  onCommandSubmit,
  onOneKeyCompletion,
  onNewSession,
  onOpenLocalTerminal,
  onImportSessions,
}: TerminalCanvasProps) {
  const { locale } = useLocale();
  const themeId = normalizeTerminalTheme(active?.profile.terminal.theme);
  const backgroundOpacity = active?.profile.terminal.backgroundOpacity ?? 100;
  const activeTerminalTheme = terminalTheme(themeId, backgroundOpacity);
  const canvasBackground = backgroundOpacity >= 100 ? activeTerminalTheme.background : "transparent";
  const sessionId = active?.profile.id ?? "";
  const inputBoundaryRef = useRef<TerminalInputBoundary | null>(null);
  if (!inputBoundaryRef.current) inputBoundaryRef.current = new TerminalInputBoundary(active);
  else inputBoundaryRef.current.update(active);
  const stateCacheKey = terminalStateCacheKey(sessionId, viewId);
  const baseFontSize = boundedTerminalFontSize(active?.profile.terminal.fontSize ?? 13);
  const subscribeFontZoom = useCallback((notify: () => void) => subscribeTerminalFontZoom(stateCacheKey, notify), [stateCacheKey]);
  const fontSnapshot = useCallback(() => readTerminalFontZoom(stateCacheKey, baseFontSize), [stateCacheKey, baseFontSize]);
  const fontSize = useSyncExternalStore(subscribeFontZoom, fontSnapshot, () => baseFontSize);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const displayModeKey = viewId || sessionId;
  const [displayMode, setDisplayMode] = useState<TerminalDisplayMode>(() => (
    typeof window === "undefined" ? "text" : readTerminalDisplayMode(window.localStorage, displayModeKey)
  ));
  const displayModeRef = useRef(displayMode);
  const [byteFollow, setByteFollow] = useState(true);
  const [byteSelection, setByteSelection] = useState<TerminalByteSelection | null>(null);
  const [manualPrivateInput, setManualPrivateInput] = useState(false);
  const [detectedPrivateInput, setDetectedPrivateInput] = useState(false);
  const manualPrivateInputRef = useRef(false);
  const detectedPrivateInputRef = useRef(false);
  const privateInputLineRef = useRef(false);
  const [privateInputLine, setPrivateInputLine] = useState(false);
  const privateInputTimerRef = useRef<number | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<XTerm | null>(null);
  const configureWebglRef = useRef<(enabled: boolean) => void>(() => {});
  const refreshSemanticHighlightingRef = useRef<() => void>(() => {});
  const refreshTimestampGutterRef = useRef<() => void>(() => {});
  const exportTimestampSnapshotRef = useRef<() => TerminalTimestampEntry[]>(() => []);
  const refreshCompletionAnchorRef = useRef<() => void>(() => {});
  const writeEventRef = useRef<(event: SessionEvent, awaitRaw?: boolean, replay?: boolean) => boolean>(() => false);
  const writeTerminalBytesRef = useRef<((event: TerminalBytesEvent, replay?: boolean) => boolean) | null>(null);
  const writeTerminalLiveRef = useRef<((event: TerminalLiveEvent, replay?: boolean) => boolean) | null>(null);
  const deferredTerminalBytesRef = useRef<Array<{ event: TerminalBytesEvent; replay?: boolean }>>([]);
  const deferredTerminalLiveRef = useRef<Array<{ packet: TerminalLiveEvent; replay?: boolean }>>([]);
  const polledEventIdsRef = useRef(new Map<string, string[]>());
  const searchRef = useRef<SearchAddon | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const gotoLineInputRef = useRef<HTMLInputElement | null>(null);
  const freeInputRef = useRef<HTMLTextAreaElement | null>(null);
  const seenEventsRef = useRef<Set<string>>(new Set());
  const lastSizeRef = useRef("");
  const resizeRetryRef = useRef(0);
  const focusedRef = useRef(focused);
  const fitAndReportRef = useRef<() => void>(() => {});
  const mouseReportingRef = useRef(mouseReporting);
  const copyOnSelectRef = useRef(copyOnSelect);
  const blockSelectionRef = useRef(blockSelection);
  const lastCopiedSelectionRef = useRef("");
  const onInputRef = useRef(onInput);
  const onCommandSubmitRef = useRef(onCommandSubmit);
  const terminalInputControllerRef = useRef<TerminalInputController | null>(null);
  if (!terminalInputControllerRef.current) terminalInputControllerRef.current = new TerminalInputController();
  const keyModeRef = useRef(keyMode);
  const serialKeyModeRef = useRef(false);
  serialKeyModeRef.current = active?.profile.connection.kind === "serial";
  const configuredSerialColumns = active ? normalizeTerminalProfileSettings(active.profile.terminal).cols : 120;
  const serialContextKey = JSON.stringify([
    sessionId, viewId, active?.profile.connection.kind, active?.runtime.status,
    active?.runtime.connectedSince, configuredSerialColumns,
  ]);
  const serialContextRef = useRef({ key: serialContextKey, connectedSince: NaN, enabled: false });
  serialContextRef.current = {
    key: serialContextKey,
    connectedSince: Date.parse(active?.runtime.connectedSince ?? ""),
    enabled: serialKeyModeRef.current && active?.runtime.status === "connected",
  };
  const [serialColumnsOverride, setSerialColumnsOverride] = useState<{ key: string; columns: number } | null>(null);
  const [serialSuggestion, setSerialSuggestion] = useState<{ key: string; columns: number } | null>(null);
  const serialSuggestionRef = useRef<{ key: string; columns: number } | null>(null);
  const [dismissedSerialSuggestion, setDismissedSerialSuggestion] = useState<{ key: string; columns: number } | null>(null);
  const serialColumnDetectorRef = useRef<SerialColumnDetector | null>(null);
  const serialColumns = serialColumnsOverride?.key === serialContextKey
    ? serialColumnsOverride.columns : configuredSerialColumns;
  const serialColumnSuggestion = serialSuggestion?.key === serialContextKey
    && serialSuggestion.columns !== serialColumns
    && !(dismissedSerialSuggestion?.key === serialContextKey && dismissedSerialSuggestion.columns === serialSuggestion.columns)
    ? serialSuggestion.columns : null;
  const serialColumnsRef = useRef(120);
  serialColumnsRef.current = serialColumns;
  const previousKeyModeRef = useRef(keyMode);
  const onKeyModeChangeRef = useRef(onKeyModeChange);
  const keySequenceRef = useRef<TerminalKeySequenceState>(emptyTerminalKeySequenceState());
  const semanticHighlightingEnabledRef = useRef(terminalSemanticHighlightingEnabled(completionSettings));
  const semanticHighlightingSupportedRef = useRef(false);
  const semanticThemeRef = useRef(themeId);
  const localNavigationRef = useRef<LocalNavigationState | null>(null);
  const openSearchRef = useRef<() => void>(() => {});
  const openFreeInputRef = useRef<(value?: string) => void>(() => {});
  const openGotoLineRef = useRef<() => void>(() => {});
  const runSearchRef = useRef<(direction: "next" | "previous") => void>(() => {});
  const oneKeyPromptStateRef = useRef<OneKeyPromptDetectionState>(emptyOneKeyPromptDetectionState());
  const oneKeyPromptSessionRef = useRef("");
  const dismissedOneKeyPromptEventsRef = useRef<Set<string>>(new Set());
  const completionInputRef = useRef<TerminalCompletionInputState>(emptyTerminalCompletionInputState);
  const completionEnabledRef = useRef(false);
  const completionInputTimerRef = useRef<number | null>(null);
  const pendingCompletionInputRef = useRef<TerminalCompletionInputState | null>(null);
  const completionSuggestionsRef = useRef<readonly TerminalCompletionSuggestion[]>([]);
  const completionSurfaceOpenRef = useRef(false);
  const completionAnchorRowRef = useRef("");
  const completionSelectionRef = useRef(0);
  const acceptCompletionRef = useRef<(suggestion: TerminalCompletionSuggestion) => void>(() => {});
  const dismissCompletionRef = useRef<() => void>(() => {});
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchCaseSensitive, setSearchCaseSensitive] = useState(false);
  const [searchRegex, setSearchRegex] = useState(false);
  const [searchWholeWord, setSearchWholeWord] = useState(false);
  const [searchResult, setSearchResult] = useState<TerminalSearchResult | null>(null);
  const [searchInvalid, setSearchInvalid] = useState(false);
  const [gotoLineContext, setGotoLineContext] = useState<TerminalGotoLineContext | null>(null);
  const [gotoLineQuery, setGotoLineQuery] = useState("");
  const [freeInputSource, setFreeInputSource] = useState<"manual" | "normal" | null>(null);
  const [freeInputValue, setFreeInputValueState] = useState("");
  const freeInputValueRef = useRef("");
  const freeInputSensitiveRef = useRef(false);
  const freeInputSubmission = useTerminalEditorSubmission(JSON.stringify([
    sessionId, viewId, active?.runtime.connectedSince, active?.runtime.status,
  ]));
  const [oneKeyPrompt, setOneKeyPrompt] = useState<OneKeyTerminalPrompt | null>(null);
  // The native prompt validator needs the newest event id, but rendering the
  // completion panel for every byte of a prompt creates avoidable React work.
  // Keep detection state current in the ref and only publish visual changes.
  const [oneKeyCompletionId, setOneKeyCompletionId] = useState("");
  const [oneKeyCompletionBusy, setOneKeyCompletionBusy] = useState(false);
  const [oneKeyCompletionError, setOneKeyCompletionError] = useState("");
  const [completionInput, setCompletionInput] = useState<TerminalCompletionInputState>(emptyTerminalCompletionInputState);
  const [completionDismissedLine, setCompletionDismissedLine] = useState("");
  const completionDismissedLineRef = useRef("");
  const [completionSelection, setCompletionSelection] = useState(0);
  const [completionAnchor, setCompletionAnchor] = useState({ top: 8, cursorBottom: 0, shift: 0 });
  const timestampStoreRef = useRef<TerminalTimestampViewportStore | null>(null);
  timestampStoreRef.current ??= new TerminalTimestampViewportStore();
  const [timestampBufferType, setTimestampBufferType] = useState<"normal" | "alternate">("normal");
  const privateInputRetained = privateInputLine || (freeInputSource !== null && freeInputSensitiveRef.current);
  const privateInputActive = manualPrivateInput || detectedPrivateInput || privateInputRetained;
  const changeFontSize = useCallback((action: TerminalFontZoomAction) => {
    if (!sessionId || !focused || displayModeRef.current === "hex" || modalBlocksTerminalCommand(hostRef.current)) return;
    writeTerminalFontZoom(stateCacheKey, baseFontSize, nextTerminalFontSize(readTerminalFontZoom(stateCacheKey, baseFontSize), baseFontSize, action));
    termRef.current?.focus();
  }, [sessionId, focused, stateCacheKey, baseFontSize]);
  displayModeRef.current = displayMode;
  completionDismissedLineRef.current = completionDismissedLine;

  function commitDetectedPrivateInput(value: boolean) {
    if (detectedPrivateInputRef.current === value) return;
    detectedPrivateInputRef.current = value;
    if (value) {
      resetCompletionInput(false);
      if (freeInputValueRef.current) freeInputSensitiveRef.current = true;
    }
    setDetectedPrivateInput(value);
  }

  function commitPrivateInputLine(value: boolean) {
    if (privateInputLineRef.current === value) return;
    privateInputLineRef.current = value;
    setPrivateInputLine(value);
  }

  function setFreeInputValue(value: string) {
    freeInputValueRef.current = value;
    freeInputSensitiveRef.current = Boolean(value) && (freeInputSensitiveRef.current
      || manualPrivateInputRef.current || detectedPrivateInputRef.current || privateInputLineRef.current);
    setFreeInputValueState(value);
  }

  function clearPrivateInput() {
    if (privateInputTimerRef.current !== null) {
      window.clearTimeout(privateInputTimerRef.current);
      privateInputTimerRef.current = null;
    }
    if (manualPrivateInputRef.current) {
      manualPrivateInputRef.current = false;
      setManualPrivateInput(false);
    }
    commitDetectedPrivateInput(false);
  }

  function toggleManualPrivateInput() {
    const next = !manualPrivateInputRef.current;
    manualPrivateInputRef.current = next;
    if (next) {
      resetCompletionInput(false);
      if (freeInputValueRef.current) freeInputSensitiveRef.current = true;
    }
    setManualPrivateInput(next);
    if (privateInputTimerRef.current !== null) window.clearTimeout(privateInputTimerRef.current);
    privateInputTimerRef.current = next
      ? window.setTimeout(clearPrivateInput, TERMINAL_PRIVATE_INPUT_TIMEOUT_MS)
      : null;
  }
  const gotoLineOpen = gotoLineContext !== null;
  const gotoLineResolution: TerminalGotoLineResolution = gotoLineContext
    ? resolveTerminalGotoLine(
      gotoLineQuery,
      gotoLineContext.currentLine,
      gotoLineContext.lineCount,
    )
    : { kind: "empty" };
  const completionPreferences: TerminalCompletionPreferences = useMemo(
    () => completionSettings === undefined
      ? defaultTerminalCompletionPreferences
      : terminalCompletionPreferencesFromSettings(completionSettings),
    [completionSettings],
  );
  const completionHistoryIndex = useMemo(
    () => indexTerminalCompletionHistory(completionHistory),
    [completionHistory],
  );
  const oneKeyCompletionCandidates = useMemo(
    () => oneKeyCompletionEnabled && active && oneKeyPrompt
      ? oneKeyPromptCandidates(oneKeys, active.profile.id, oneKeyPrompt)
      : [],
    [active?.profile.id, oneKeyCompletionEnabled, oneKeyPrompt, oneKeys],
  );
  const selectedOneKeyCompletion = oneKeyCompletionCandidates.find((oneKey) => oneKey.id === oneKeyCompletionId)
    ?? oneKeyCompletionCandidates[0]
    ?? null;
  const completionSupported = terminalCompletionSupported(active?.profile.kind);
  const semanticHighlightingSupported = terminalSemanticHighlightingSupported(active?.profile.kind);
  semanticHighlightingEnabledRef.current = terminalSemanticHighlightingEnabled(completionSettings);
  semanticHighlightingSupportedRef.current = semanticHighlightingSupported;
  semanticThemeRef.current = themeId;
  completionEnabledRef.current = completionSupported && completionPreferences.enabled;
  const completionContextActive = focused
    && displayMode !== "hex"
    && timestampBufferType === "normal"
    && completionSupported
    && keyMode === "remote"
    && !searchOpen
    && !gotoLineOpen
    && !freeInputSource
    && !oneKeyPrompt
    && !privateInputActive
    && completionInput.synchronized
    && completionInput.line !== completionDismissedLine;
  const completionCandidates = useMemo(() => (
    completionContextActive
      ? terminalCompletionSuggestions({
        line: completionInput.line,
        preferences: completionPreferences,
        history: completionHistory,
        historyIndex: completionHistoryIndex,
        quickCommands: completionQuickCommands,
      }).slice(0, completionPreferences.listRows)
      : []
  ), [
    locale,
    completionDismissedLine,
    completionHistoryIndex,
    completionInput,
    completionPreferences,
    completionQuickCommands,
    completionContextActive,
  ]);
  const completionUsageHint = useMemo(() => (
    completionContextActive
      ? terminalCompletionUsageHint({
        line: completionInput.line,
        preferences: completionPreferences,
      })
      : null
  ), [locale, completionContextActive, completionInput.line, completionPreferences]);
  const activeCompletionIndex = completionCandidates.length
    ? Math.min(completionSelection, completionCandidates.length - 1)
    : 0;
  const selectedCompletion = completionCandidates[activeCompletionIndex] ?? null;
  const completionSurfaceOpen = Boolean(completionCandidates.length || completionUsageHint);
  completionSurfaceOpenRef.current = completionSurfaceOpen;
  const completionPanelHeight = completionSurfaceOpen
    ? completionCandidates.length * 30
      + (completionUsageHint ? 30 : 0)
      + (completionPreferences.previewMode === "input" && selectedCompletion ? 28 : 0)
      + 16
    : 0;
  const completionShiftTransform = completionSurfaceOpen && completionAnchor.shift > 0
    ? `translateY(-${completionAnchor.shift}px)`
    : undefined;
  refreshCompletionAnchorRef.current = () => {
    if (!completionSurfaceOpenRef.current) return;
    const term = termRef.current;
    const host = hostRef.current;
    const terminalRegion = host?.closest<HTMLElement>(".terminal-terminal-region");
    const screen = host?.querySelector<HTMLElement>(".xterm-screen");
    if (!term || !host || !terminalRegion || !screen) return;
    const canvasRect = terminalRegion.getBoundingClientRect();
    const hostRect = host.getBoundingClientRect();
    const screenRect = screen.getBoundingClientRect();
    const cellHeight = screenRect.height / Math.max(1, term.rows);
    const naturalCursorBottom = host.offsetTop + screenRect.top - hostRect.top
      + (term.buffer.active.cursorY + 1) * cellHeight;
    const reservedHeight = Math.min(completionPanelHeight, canvasRect.height * 0.45);
    const requiredShift = Math.max(
      0,
      naturalCursorBottom + reservedHeight + 10 - canvasRect.height,
    );
    const shift = Math.min(requiredShift, Math.max(0, naturalCursorBottom - 8));
    const cursorBottom = naturalCursorBottom - shift;
    const top = Math.max(8, Math.min(cursorBottom + 2, canvasRect.height - reservedHeight - 8));
    completionAnchorRowRef.current = `${term.buffer.active.type}:${term.buffer.active.cursorY}:${term.rows}`;
    setCompletionAnchor((current) => (
      Math.abs(current.top - top) < 0.5
        && Math.abs(current.cursorBottom - cursorBottom) < 0.5
        && Math.abs(current.shift - shift) < 0.5
        ? current
        : { top, cursorBottom, shift }
    ));
  };
  onInputRef.current = onInput;
  onCommandSubmitRef.current = onCommandSubmit;
  focusedRef.current = focused;
  mouseReportingRef.current = mouseReporting;
  copyOnSelectRef.current = copyOnSelect;
  blockSelectionRef.current = blockSelection;
  keyModeRef.current = keyMode;
  onKeyModeChangeRef.current = onKeyModeChange;
  completionSuggestionsRef.current = completionCandidates;
  completionSelectionRef.current = activeCompletionIndex;
  const freeInputOpen = freeInputSource !== null;
  const focusTerminalSurface = () => {
    if (!focusedRef.current) return;
    const gotoLineInput = gotoLineInputRef.current;
    if (gotoLineInput?.isConnected) {
      gotoLineInput.focus({ preventScroll: true });
      return;
    }
    const freeInput = freeInputRef.current;
    if (freeInput?.isConnected) {
      freeInput.focus({ preventScroll: true });
      return;
    }
    const searchInput = searchInputRef.current;
    if (searchInput?.isConnected) {
      searchInput.focus({ preventScroll: true });
      return;
    }
    if (displayModeRef.current !== "hex") termRef.current?.focus();
  };
  const scheduleTerminalSurfaceFocus = () => {
    window.requestAnimationFrame(focusTerminalSurface);
  };
  openSearchRef.current = () => {
    if (!focusedRef.current || displayModeRef.current === "hex" || freeInputSubmission.isBusy()) return;
    closeTerminalGotoLine(true, false);
    setFreeInputSource(null);
    setFreeInputValue("");
    const selection = terminalSearchSeed(termRef.current?.getSelection() ?? "");
    if (!searchOpen && selection) setSearchQuery(selection);
    setSearchInvalid(false);
    setSearchOpen(true);
    window.requestAnimationFrame(() => {
      if (!focusedRef.current) return;
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    });
  };
  openFreeInputRef.current = (value = "") => {
    if (!focusedRef.current || displayModeRef.current === "hex" || freeInputSubmission.isBusy()) return;
    freeInputSubmission.clearError();
    closeTerminalGotoLine(true, false);
    dismissOneKeyPrompt();
    searchRef.current?.clearDecorations();
    setSearchOpen(false);
    setSearchResult(null);
    setSearchInvalid(false);
    if (value || (!freeInputOpen && !gotoLineContext?.resumeFreeInputSource)) {
      // Only replacing the draft starts a new boundary. Refocusing an editor
      // or resuming it from goto-line must keep its existing protection.
      freeInputSensitiveRef.current = false;
      setFreeInputValue(normalizeTerminalFreeInput(value));
    }
    setFreeInputSource("manual");
    scheduleTerminalSurfaceFocus();
  };
  openGotoLineRef.current = () => {
    if (!focusedRef.current || displayModeRef.current === "hex" || freeInputSubmission.isBusy()) return;
    const term = termRef.current;
    if (!term) return;
    if (gotoLineContext) {
      scheduleTerminalSurfaceFocus();
      return;
    }
    searchRef.current?.clearDecorations();
    setSearchOpen(false);
    setSearchResult(null);
    setSearchInvalid(false);
    setFreeInputSource(null);
    const buffer = term.buffer.active;
    const lineCount = Math.max(1, buffer.length);
    const currentLine = localNavigationRef.current
      ? Math.min(lineCount, localNavigationRef.current.row + 1)
      : terminalGotoCurrentLine(buffer.viewportY, term.rows, lineCount);
    setGotoLineQuery("");
    setGotoLineContext({
      currentLine,
      lineCount,
      originViewport: buffer.viewportY,
      resumeFreeInputSource: freeInputSource,
      resumeFreeInputValue: freeInputValue,
      resumeFreeInputSensitive: freeInputSensitiveRef.current,
    });
    scheduleTerminalSurfaceFocus();
  };
  runSearchRef.current = (direction) => runTerminalSearch(direction);

  function storeCompletionInput(next: TerminalCompletionInputState) {
    cancelScheduledCompletionInput();
    completionInputRef.current = next;
    setCompletionInput((current) => current.line === next.line && current.synchronized === next.synchronized ? current : next);
  }

  function cancelScheduledCompletionInput() {
    if (completionInputTimerRef.current !== null) {
      window.clearTimeout(completionInputTimerRef.current);
      completionInputTimerRef.current = null;
    }
    pendingCompletionInputRef.current = null;
  }

  function storeCompletionInputDeferred(next: TerminalCompletionInputState) {
    completionInputRef.current = next;
    pendingCompletionInputRef.current = next;
    if (completionInputTimerRef.current !== null) {
      window.clearTimeout(completionInputTimerRef.current);
    }
    completionInputTimerRef.current = window.setTimeout(() => {
      completionInputTimerRef.current = null;
      const pending = pendingCompletionInputRef.current;
      pendingCompletionInputRef.current = null;
      if (!pending) return;
      startTransition(() => setCompletionInput(pending));
    }, TERMINAL_COMPLETION_INPUT_DEBOUNCE_MS);
  }

  function resetCompletionInput(synchronized = true) {
    storeCompletionInput({ line: "", synchronized });
    completionSuggestionsRef.current = [];
    completionSurfaceOpenRef.current = false;
    setCompletionDismissedLine((current) => current ? "" : current);
    if (completionSelectionRef.current !== 0) {
      completionSelectionRef.current = 0;
      setCompletionSelection(0);
    }
  }

  function trackCommandSubmission(text: string, source: CommandSubmissionSource, sensitive = false) {
    const eligible = termRef.current?.buffer.active.type === "normal";
    const submitted = terminalInputControllerRef.current!.track(text, sensitive || !eligible);
    if (!active || !onCommandSubmitRef.current) return;
    for (const command of submitted) {
      recordCommandSubmission(onCommandSubmitRef.current, active.profile.id, command, source);
    }
  }

  function invalidateExternalInputState() {
    terminalInputControllerRef.current?.invalidate();
    resetCompletionInput(false);
  }

  function updateCompletionInput(text: string, sensitive = false): void {
    // Editor/TUI text is not a shell command. Do not schedule completion UI
    // work (or intercept its Tab/arrows) for the alternate screen.
    if (termRef.current?.buffer.active.type !== "normal") return;
    const current = oneKeyPromptStateRef.current.prompt
      ? { line: "", synchronized: false }
      : completionInputRef.current;
    const next = reduceTerminalCompletionInput(current, text, sensitive);
    if (sensitive) {
      resetCompletionInput(next.synchronized);
      return;
    }
    if (!completionEnabledRef.current) {
      cancelScheduledCompletionInput();
      completionInputRef.current = next;
      return;
    }
    if (terminalCompletionNeedsImmediateRefresh(text)) storeCompletionInput(next);
    else storeCompletionInputDeferred(next);
    if (completionDismissedLineRef.current) setCompletionDismissedLine("");
    if (completionSelectionRef.current !== 0) {
      completionSelectionRef.current = 0;
      setCompletionSelection(0);
    }
  }

  acceptCompletionRef.current = (suggestion) => {
    if (!active) return;
    if (termRef.current?.buffer.active.type !== "normal"
      || manualPrivateInputRef.current || detectedPrivateInputRef.current || privateInputLineRef.current) {
      resetCompletionInput(false);
      scheduleTerminalSurfaceFocus();
      return;
    }
    const appendText = terminalCompletionAppendText(completionInputRef.current, suggestion);
    if (!appendText) {
      dismissCompletionRef.current();
      scheduleTerminalSurfaceFocus();
      return;
    }
    const next = reduceTerminalCompletionInput(completionInputRef.current, appendText);
    storeCompletionInput(next);
    setCompletionDismissedLine(suggestion.source === "history" || suggestion.source === "quick" ? next.line : "");
    completionSelectionRef.current = 0;
    setCompletionSelection(0);
    void onInputRef.current(
      active.profile.id,
      appendText,
      "interactive",
      privateInputActive ? { sensitive: true } : undefined,
    );
    trackCommandSubmission(appendText, "interactive", privateInputActive);
    scheduleTerminalSurfaceFocus();
  };
  dismissCompletionRef.current = () => {
    setCompletionDismissedLine(completionInputRef.current.line);
    completionSelectionRef.current = 0;
    setCompletionSelection(0);
  };

  function applyOneKeyPromptState(state: OneKeyPromptDetectionState) {
    const previousPrompt = oneKeyPromptStateRef.current.prompt;
    oneKeyPromptStateRef.current = state;
    const prompt = state.prompt && !dismissedOneKeyPromptEventsRef.current.has(state.prompt.eventId)
      ? state.prompt
      : null;
    if (!previousPrompt && !prompt) return;
    const previousSignature = previousPrompt
      ? `${previousPrompt.field}\u0000${previousPrompt.line}`
      : "";
    const nextSignature = prompt
      ? `${prompt.field}\u0000${prompt.line}`
      : "";
    const requestChanged = previousPrompt?.eventId !== prompt?.eventId;
    if (requestChanged) {
      setOneKeyCompletionBusy(false);
      setOneKeyCompletionError("");
    }
    if (!requestChanged && previousSignature === nextSignature) return;
    if (prompt) resetCompletionInput(false);
    setOneKeyPrompt(prompt);
  }

  function dismissOneKeyPrompt() {
    const state = oneKeyPromptStateRef.current;
    const prompt = state.prompt;
    if (!prompt) {
      if (state.raw) oneKeyPromptStateRef.current = emptyOneKeyPromptDetectionState();
      return;
    }
    if (prompt) {
      if (dismissedOneKeyPromptEventsRef.current.size >= 256) {
        dismissedOneKeyPromptEventsRef.current.clear();
      }
      dismissedOneKeyPromptEventsRef.current.add(prompt.eventId);
    }
    oneKeyPromptStateRef.current = emptyOneKeyPromptDetectionState();
    setOneKeyPrompt(null);
    setOneKeyCompletionBusy(false);
    setOneKeyCompletionError("");
  }

  async function submitOneKeyCompletion() {
    if (!active || !oneKeyPrompt || !selectedOneKeyCompletion || !onOneKeyCompletion) return;
    // Detection can advance through multiple transport chunks without a
    // corresponding React render. Use the latest validated event id.
    const promptEventId = oneKeyPromptStateRef.current.prompt?.eventId ?? oneKeyPrompt.eventId;
    setOneKeyCompletionBusy(true);
    setOneKeyCompletionError("");
    try {
      await onOneKeyCompletion(
        active.profile.id,
        selectedOneKeyCompletion.id,
        oneKeyPrompt.field,
        promptEventId,
      );
      if (oneKeyPromptStateRef.current.prompt?.eventId === promptEventId) {
        dismissOneKeyPrompt();
      }
    } catch (error) {
      if (oneKeyPromptStateRef.current.prompt?.eventId === promptEventId) {
        setOneKeyCompletionBusy(false);
        setOneKeyCompletionError(formatTerminalCanvasError(error));
      }
    }
  }

  function runTerminalSearch(direction: "next" | "previous", incremental = false) {
    const search = searchRef.current;
    if (!search || !searchQuery) {
      search?.clearDecorations();
      setSearchResult(null);
      setSearchInvalid(false);
      return;
    }
    if (searchRegex) {
      try {
        new RegExp(searchQuery);
      } catch {
        search.clearDecorations();
        setSearchResult(null);
        setSearchInvalid(true);
        return;
      }
    }
    const options: ISearchOptions = {
      caseSensitive: searchCaseSensitive,
      decorations: themeId === "portmate-light" ? lightSearchDecorations : terminalSearchDecorations,
      incremental,
      regex: searchRegex,
      wholeWord: searchWholeWord,
    };
    try {
      if (direction === "previous") search.findPrevious(searchQuery, options);
      else search.findNext(searchQuery, options);
      setSearchInvalid(false);
    } catch {
      search.clearDecorations();
      setSearchResult(null);
      setSearchInvalid(true);
    }
  }

  function closeTerminalSearch() {
    setSearchOpen(false);
    searchRef.current?.clearDecorations();
    setSearchResult(null);
    setSearchInvalid(false);
    window.requestAnimationFrame(() => termRef.current?.focus());
  }

  function scrollToTerminalGotoLine(targetLine: number) {
    const term = termRef.current;
    if (!term || !gotoLineContext) return;
    term.scrollToLine(terminalGotoViewportLine(
      targetLine,
      term.rows,
      gotoLineContext.lineCount,
    ));
  }

  function previewTerminalGotoLine(query: string) {
    setGotoLineQuery(query);
    if (!gotoLineContext) return;
    const resolution = resolveTerminalGotoLine(
      query,
      gotoLineContext.currentLine,
      gotoLineContext.lineCount,
    );
    if (resolution.kind === "valid") scrollToTerminalGotoLine(resolution.targetLine);
    else termRef.current?.scrollToLine(gotoLineContext.originViewport);
  }

  function closeTerminalGotoLine(restoreViewport: boolean, focusTerminal = true) {
    if (restoreViewport && gotoLineContext) {
      termRef.current?.scrollToLine(gotoLineContext.originViewport);
    }
    const resumeFreeInputSource = gotoLineContext?.resumeFreeInputSource ?? null;
    const resumeFreeInputValue = gotoLineContext?.resumeFreeInputValue ?? "";
    const resumeFreeInputSensitive = gotoLineContext?.resumeFreeInputSensitive ?? false;
    setGotoLineContext(null);
    setGotoLineQuery("");
    if (resumeFreeInputSource) {
      // Protection may have been enabled while goto-line hid the draft.
      freeInputSensitiveRef.current ||= resumeFreeInputSensitive;
      setFreeInputSource(resumeFreeInputSource);
      setFreeInputValue(resumeFreeInputValue);
      if (focusTerminal) {
        scheduleTerminalSurfaceFocus();
      }
    } else if (focusTerminal) {
      scheduleTerminalSurfaceFocus();
    }
  }

  function submitTerminalGotoLine() {
    if (gotoLineResolution.kind !== "valid") return;
    scrollToTerminalGotoLine(gotoLineResolution.targetLine);
    closeTerminalGotoLine(false);
  }

  function closeTerminalFreeInput() {
    if (freeInputSubmission.isBusy()) return;
    finishTerminalFreeInput();
  }

  function finishTerminalFreeInput() {
    const wasNormalMode = freeInputSource === "normal";
    setFreeInputSource(null);
    setFreeInputValue("");
    if (wasNormalMode) {
      keyModeRef.current = "remote";
      onKeyModeChangeRef.current("remote");
    }
    scheduleTerminalSurfaceFocus();
  }

  function submitTerminalFreeInput() {
    if (!active || freeInputSubmission.isBusy()) return;
    const payload = createTerminalFreeInputPayload(freeInputValue);
    if (!payload) return;
    const term = termRef.current;
    const sensitive = freeInputSensitiveRef.current || manualPrivateInputRef.current
      || detectedPrivateInputRef.current || privateInputLineRef.current
      || Boolean(term && terminalInputLooksSensitive(term, oneKeyPromptStateRef.current.prompt));
    // Snapshot semantics before outbound events invalidate the interactive
    // tracker; publish history only after transport acknowledgement succeeds.
    const submission = trackTerminalCommandInput(terminalInputControllerRef.current!.snapshot(), payload,
      sensitive || term?.buffer.active.type !== "normal");
    void freeInputSubmission.submit(signal => onInputRef.current(
      active.profile.id, payload, "atomic", { awaitWrite: true, signal, ...(sensitive ? { sensitive: true } : {}) },
    ), () => {
      const submit = onCommandSubmitRef.current;
      if (submit) for (const command of submission.submitted) recordCommandSubmission(submit, active.profile.id, command, "free-input");
      terminalInputControllerRef.current?.reset();
      resetCompletionInput();
      commitPrivateInputLine(false);
      if (sensitive) clearPrivateInput();
      finishTerminalFreeInput();
    });
  }

  function changeTerminalDisplayMode(next: TerminalDisplayMode) {
    setDisplayMode(next);
    displayModeRef.current = next;
    if (typeof window !== "undefined" && displayModeKey) {
      writeTerminalDisplayMode(window.localStorage, displayModeKey, next);
    }
    window.requestAnimationFrame(() => {
      fitAndReportRef.current();
      if (next !== "hex" && focused && !freeInputOpen && !gotoLineOpen && !searchOpen) {
        termRef.current?.focus();
      }
    });
  }

  useEffect(() => {
    const next = typeof window === "undefined"
      ? "text"
      : readTerminalDisplayMode(window.localStorage, displayModeKey);
    setDisplayMode(next);
    displayModeRef.current = next;
    setByteFollow(true);
    setByteSelection(null);
  }, [displayModeKey, sessionId]);

  useEffect(() => {
    if (!active || !hostRef.current) return;
    inputBoundaryRef.current!.update(active);
    const host = hostRef.current;
    const terminalInstanceId = String(++terminalInstanceSequence);
    host.dataset.terminalInstanceId = terminalInstanceId;
    host.dataset.terminalReady = "false";
    const cachedState = terminalStateCache.get(stateCacheKey);
    const replayBoundary = new TerminalReplayBoundary(cachedState?.replayTimestamp);
    const terminalSettings = normalizeTerminalProfileSettings(active.profile.terminal);
    // A new XTerm instance must replay the current polled snapshot even when
    // the same session was already mounted in another view instance.
    polledEventIdsRef.current.delete(active.profile.id);
    seenEventsRef.current = new Set(cachedState?.seenEventIds ?? []);
    lastSizeRef.current = "";
    lastCopiedSelectionRef.current = "";
    const term = new XTerm({
      allowProposedApi: true,
      allowTransparency: true,
      cols: cachedState?.cols ?? terminalSettings.cols,
      rows: cachedState?.rows ?? terminalSettings.rows,
      cursorBlink: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      cursorStyle: terminalKeyModeCursorStyle(keyModeRef.current),
      convertEol: false,
      drawBoldTextInBrightColors: true,
      fontFamily: terminalSettings.fontFamily,
      fontSize: readTerminalFontZoom(stateCacheKey, terminalSettings.fontSize),
      minimumContrastRatio: 1,
      scrollOnUserInput: true,
      scrollback: terminalSettings.scrollback,
      theme: terminalTheme(active.profile.terminal.theme, terminalSettings.backgroundOpacity),
    });
    const fit = new FitAddon();
    const search = new SearchAddon();
    const serialize = new SerializeAddon();
    term.loadAddon(fit);
    term.loadAddon(search);
    searchRef.current = search;
    const searchResultDisposable = search.onDidChangeResults((result) => {
      setSearchResult({ resultCount: result.resultCount, resultIndex: result.resultIndex });
      setSearchInvalid(false);
    });
    term.loadAddon(serialize);
    term.loadAddon(new Unicode11Addon());
    term.unicode.activeVersion = "11";
    term.loadAddon(new WebLinksAddon((event, uri) => {
      openTerminalWebLink(event, uri);
    }));
    term.loadAddon(new ClipboardAddon(undefined, createWriteOnlyClipboardProvider(navigator.clipboard)));
    term.attachCustomKeyEventHandler((event) => {
      if (event.type !== "keydown") return true;
      if (!focusedRef.current) {
        event.preventDefault();
        return false;
      }
      const mode = keyModeRef.current;
      const selectionAction = terminalSelectionShortcut(event, mode);
      if (selectionAction) {
        event.preventDefault();
        if (!event.repeat) {
          if (selectionAction === "select-all") term.selectAll();
          else {
            const selected = term.getSelection();
            if (selected) void navigator.clipboard?.writeText(selected).catch(() => {});
          }
        }
        return false;
      }
      if (freeInputSubmission.isBusy()) {
        event.preventDefault();
        return false;
      }
      const bufferAction = terminalBufferShortcut(event, mode);
      if (bufferAction) {
        event.preventDefault();
        if (!event.repeat) {
          const resolution = resolveTerminalBufferAction(bufferAction, terminalBufferType(term));
          if (resolution.ok) term.write(resolution.sequence, () => {
            if (focusedRef.current) term.focus();
          });
        }
        return false;
      }
      if (mode === "remote" && term.buffer.active.type === "normal" && completionSurfaceOpenRef.current
        && !manualPrivateInputRef.current && !detectedPrivateInputRef.current && !privateInputLineRef.current
        && !event.altKey && !event.ctrlKey && !event.metaKey) {
        if (event.key === "Tab" || event.key === "ArrowDown" || event.key === "ArrowUp") {
          const completions = completionSuggestionsRef.current;
          // Preserve rendered indices when a deferred snapshot contains stale
          // entries. Filtering into a new index space would highlight one row
          // while Tab accepts a different candidate. Do no work on normal keys.
          const usableIndices = completions.flatMap((suggestion, index) => (
            terminalCompletionAppendText(completionInputRef.current, suggestion) !== null ? [index] : []
          ));
          if (usableIndices.length) {
            event.preventDefault();
            const selected = usableIndices.indexOf(completionSelectionRef.current);
            if (event.key === "Tab" && !event.shiftKey) {
              acceptCompletionRef.current(completions[usableIndices[Math.max(0, selected)]]);
            } else {
              const offset = event.key === "ArrowDown" ? 1 : -1;
              const next = selected < 0
                ? (offset > 0 ? 0 : usableIndices.length - 1)
                : (selected + offset + usableIndices.length) % usableIndices.length;
              completionSelectionRef.current = usableIndices[next];
              setCompletionSelection(usableIndices[next]);
            }
            return false;
          }
        }
        if (event.key === "Escape") {
          event.preventDefault();
          dismissCompletionRef.current();
        }
      }
      if (isTerminalFindShortcut(event) && mode !== "command") {
        event.preventDefault();
        openSearchRef.current();
        return false;
      }
      const resolution = resolveTerminalKeyModeEvent(mode, event, keySequenceRef.current, {
        serial: serialKeyModeRef.current,
        alternate: term.buffer.active.type === "alternate",
      });
      keySequenceRef.current = resolution.state;
      if (!resolution.handled) return true;
      event.preventDefault();
      if (resolution.nextMode) {
        keyModeRef.current = resolution.nextMode;
        onKeyModeChangeRef.current(resolution.nextMode);
      }
      if (resolution.command) {
        const result = runTerminalLocalCommand(
          term,
          localNavigationRef.current,
          resolution.command,
          resolution.count,
        );
        localNavigationRef.current = result.state;
        if (result.copyText) void navigator.clipboard?.writeText(result.copyText).catch(() => {});
        if (result.search === "open") {
          term.clearSelection();
          openSearchRef.current();
        }
        else if (result.search) runSearchRef.current(result.search);
      }
      return false;
    });
    host.dataset.terminalUnicodeVersion = term.unicode.activeVersion;
    host.dataset.terminalClipboard = "write-only";
    host.dataset.terminalSerialization = "active";
    host.dataset.terminalRenderer = "dom";
    host.dataset.terminalWebgl = "loading";
    host.dataset.terminalKeyMode = keyModeRef.current;
    host.dataset.terminalCursorStyle = terminalKeyModeCursorStyle(keyModeRef.current);
    host.dataset.terminalCursorColor = term.options.theme?.cursor ?? "#5eead4";
    host.dataset.terminalMouseReporting = mouseReportingRef.current ? "enabled" : "disabled";
    host.dataset.terminalRestored = cachedState ? "true" : "false";
    let mouseEncoding: TerminalMouseEncoding = cachedState?.mouseEncoding ?? "default";
    host.dataset.terminalMouseEncoding = mouseEncoding;
    const mouseEncodingSetDisposable = term.parser.registerCsiHandler({ prefix: "?", final: "h" }, (params) => {
      mouseEncoding = reduceTerminalMouseEncoding(mouseEncoding, params, true);
      host.dataset.terminalMouseEncoding = mouseEncoding;
      return false;
    });
    const mouseEncodingResetDisposable = term.parser.registerCsiHandler({ prefix: "?", final: "l" }, (params) => {
      mouseEncoding = reduceTerminalMouseEncoding(mouseEncoding, params, false);
      host.dataset.terminalMouseEncoding = mouseEncoding;
      return false;
    });
    let terminalDisposed = false;
    const serialColumnDetector = new SerialColumnDetector();
    serialColumnDetectorRef.current = serialColumnDetector;
    let serialDetectorKey = serialContextRef.current.key;
    let timestampFrame: number | null = null;
    let timestampGeometry: { screenTop: number; cellHeight: number } | null = null;
    let resizeReportTimer: number | null = null;
    let enterScrollFrame: number | null = null;
    let outputFollowDeadline = 0;
    const timestampMarkerLimit = Math.min(
      MAX_TERMINAL_TIMESTAMPS,
      terminalSettings.scrollback + Math.max(term.rows, terminalSettings.rows) + 1,
    );
    const timestampIndex = new TerminalTimestampIndex(timestampMarkerLimit);
    let standaloneEraseWrite = false;
    let activeWriteStartMarker: IMarker | null = null;
    let normalRedrawSnapshot: {
      marker: IMarker;
      lines: string[];
      cursorLineOnly: boolean;
      preCsiEndMarker: IMarker | null;
      preCsiOverflow: boolean;
    } | null = null;
    let restorePending = Boolean(cachedState);
    const cachedAlternateTimestamp = normalizeTerminalTimestamps([
      { line: 0, ts: cachedState?.alternateTimestamp },
    ], 1)[0]?.ts ?? null;
    let alternateTimestamps = resizeAlternateTerminalTimestamps(
      cachedState?.alternateTimestamps,
      term.rows,
      cachedAlternateTimestamp,
    );
    let alternateLatestTimestamp: string | null = cachedAlternateTimestamp
      ?? alternateTimestamps.reduce<string | null>((latest, entry) => (
      !latest || entry.ts > latest ? entry.ts : latest
      ), null);
    let pendingRestoredTimestamps = normalizeTerminalTimestamps(cachedState?.timestamps);
    let drainEventWrites = () => {};
    let scheduleSemanticHighlighting = () => {};
    let sensitiveProbeRow = -1;
    let sensitiveProbeLine = "";
    let sensitiveProbeResult = false;

    const detectSensitiveInput = () => {
      if (oneKeyPromptStateRef.current.prompt) return true;
      const buffer = term.buffer.active;
      const row = buffer.type === "normal" ? buffer.baseY + buffer.cursorY : buffer.cursorY;
      const line = buffer.getLine(row)?.translateToString(true) ?? "";
      if (row === sensitiveProbeRow && line === sensitiveProbeLine) return sensitiveProbeResult;
      sensitiveProbeRow = row;
      sensitiveProbeLine = line;
      sensitiveProbeResult = terminalInputLineLooksSensitive(line);
      return sensitiveProbeResult;
    };

    const followTerminalOutput = () => {
      if (terminalDisposed || termRef.current !== term) return;
      const buffer = term.buffer.active;
      if (buffer.viewportY !== buffer.baseY) {
        term.scrollToBottom();
        scheduleTimestampGutter();
      }
      recordTerminalViewport();
    };

    const releaseOutputFollow = () => {
      outputFollowDeadline = 0;
      if (enterScrollFrame !== null) {
        window.cancelAnimationFrame(enterScrollFrame);
        enterScrollFrame = null;
      }
    };

    const keepTerminalAtOutput = () => {
      outputFollowDeadline = performance.now() + TERMINAL_OUTPUT_FOLLOW_WINDOW_MS;
      followTerminalOutput();
      // React completion state and xterm parser/layout work can both run after
      // the key event. Re-apply the explicit Enter boundary after those jobs,
      // without taking control away from a later user scroll.
      queueMicrotask(() => {
        if (outputFollowDeadline > performance.now()) followTerminalOutput();
      });
      if (enterScrollFrame !== null) return;
      enterScrollFrame = window.requestAnimationFrame(() => {
        enterScrollFrame = null;
        if (outputFollowDeadline > performance.now()) followTerminalOutput();
      });
    };

    const registerTimestampLine = (line: number, ts: string): boolean => {
      if (term.buffer.active.type !== "normal") return false;
      if (!Number.isSafeInteger(line) || line < 0) return false;
      const normalized = normalizeTerminalTimestampValue(ts);
      if (!normalized || timestampIndex.has(line)) return false;
      const normal = term.buffer.normal;
      const cursorLine = normal.baseY + normal.cursorY;
      const marker = term.registerMarker(line - cursorLine);
      if (!marker || marker.line < 0) return false;
      return timestampIndex.add(marker, normalized);
    };
    const trackTimestampLine = (line: number, ts: string): TerminalTimestampMarker | null => {
      if (term.buffer.active.type !== "normal") return null;
      if (!Number.isSafeInteger(line) || line < 0) return null;
      const normalized = normalizeTerminalTimestampValue(ts);
      if (!normalized) return null;
      const normal = term.buffer.normal;
      const cursorLine = normal.baseY + normal.cursorY;
      const marker = term.registerMarker(line - cursorLine);
      return marker ? { marker, ts: normalized } : null;
    };
    const normalTimestampAt = (line: number): string | null => timestampIndex.timestampAt(line);
    const findNonEmptyNormalLineBounds = (firstLine: number, lastLine: number): [number, number] | null => {
      const normal = term.buffer.normal;
      const start = Math.max(0, firstLine);
      const end = Math.min(normal.length - 1, lastLine);
      if (start > end) return null;
      let firstNonEmpty = -1;
      for (let line = start; line <= end; line += 1) {
        if (normal.getLine(line)?.translateToString(true)) {
          firstNonEmpty = line;
          break;
        }
      }
      if (firstNonEmpty < 0) return null;
      let lastNonEmpty = firstNonEmpty;
      for (let line = end; line > firstNonEmpty; line -= 1) {
        if (normal.getLine(line)?.translateToString(true)) {
          lastNonEmpty = line;
          break;
        }
      }
      return [firstNonEmpty, lastNonEmpty];
    };
    const replaceTimestampRange = (firstLine: number, lastLine: number, ts: string): boolean => {
      if (term.buffer.active.type !== "normal") return false;
      const normalized = normalizeTerminalTimestampValue(ts);
      if (!normalized) return false;
      const end = Math.max(0, Math.max(firstLine, lastLine));
      const start = Math.max(0, Math.min(firstLine, lastLine), end - timestampMarkerLimit + 1);
      const normal = term.buffer.normal;
      const following = normalTimestampAt(end + 1);
      const beforeFirst = normalTimestampAt(start);
      const removed = timestampIndex.removeRange(start, end);
      let changed = removed || beforeFirst !== normalized;
      const preceding = start > 0 ? normalTimestampAt(start - 1) : timestampIndex.anchor;
      if (preceding !== normalized) {
        changed = registerTimestampLine(start, normalized) || changed;
      }
      if (following && following !== normalized && end + 1 < normal.length) {
        const scanLimit = Math.min(normal.length, end + 1 + term.rows);
        for (let line = end + 1; line < scanLimit; line += 1) {
          if (timestampIndex.has(line)) break;
          if (normal.getLine(line)?.translateToString(true)) {
            registerTimestampLine(line, following);
            break;
          }
        }
      }
      return changed;
    };
    const commitTrackedTimestamp = (
      tracked: TerminalTimestampMarker,
      cursorLine: number,
      beforeCursorText: string,
      mayOverwriteCursorLine: boolean,
    ): boolean => {
      const trackedLine = tracked.marker.line;
      if (tracked.marker.isDisposed || trackedLine < 0) {
        const changed = timestampIndex.timestampAt(0) !== tracked.ts;
        timestampIndex.anchor = tracked.ts;
        return changed;
      }
      const normal = term.buffer.normal;
      const hadContent = beforeCursorText.length > 0;
      const afterTrackedText = normal.getLine(trackedLine)?.translateToString(true) ?? "";
      const overwrittenInPlace = hadContent
        && mayOverwriteCursorLine
        && afterTrackedText.length > 0
        && afterTrackedText !== beforeCursorText
        && !afterTrackedText.startsWith(beforeCursorText);
      let changed = false;
      if (!afterTrackedText) {
        tracked.marker.dispose();
      } else if (overwrittenInPlace) {
        tracked.marker.dispose();
        changed = replaceTimestampRange(trackedLine, trackedLine, tracked.ts);
      } else if (hadContent && (timestampIndex.has(trackedLine) || normalTimestampAt(trackedLine))) {
        tracked.marker.dispose();
      } else {
        // Erase/clear controls may leave an interval on a blank row. Its next
        // real content must get the arrival time of that content and redraw the
        // gutter immediately, even if the timestamp matches the cleared interval.
        tracked.marker.dispose();
        replaceTimestampRange(trackedLine, trackedLine, tracked.ts);
        changed = true;
      }
      if (cursorLine > trackedLine) {
        const bounds = findNonEmptyNormalLineBounds(trackedLine + 1, cursorLine);
        if (bounds) {
          replaceTimestampRange(bounds[0], bounds[1], tracked.ts);
          changed = true;
        }
      } else if (cursorLine < trackedLine && normal.getLine(cursorLine)?.translateToString(true)) {
        replaceTimestampRange(cursorLine, cursorLine, tracked.ts);
        changed = true;
      }
      return changed;
    };
    const captureNormalRedraw = (cursorLineOnly: boolean) => {
      if (restorePending || normalRedrawSnapshot || term.buffer.active.type !== "normal") return false;
      const normal = term.buffer.normal;
      // Readline emits BS + EL for Backspace, or just EL for Delete. The
      // cursor could have reverse-wrapped on BS: take its position *here*,
      // when xterm parses EL, not where the write began.
      const marker = term.registerMarker(cursorLineOnly ? 0 : -normal.cursorY);
      if (marker) {
        const currentLine = normal.baseY + normal.cursorY;
        const preCsiOverflow = !cursorLineOnly && Boolean(activeWriteStartMarker?.isDisposed);
        const preCsiEndMarker = !cursorLineOnly
          && activeWriteStartMarker
          && (preCsiOverflow || currentLine > activeWriteStartMarker.line)
          ? term.registerMarker(0)
          : null;
        normalRedrawSnapshot = {
          marker,
          cursorLineOnly,
          preCsiEndMarker,
          preCsiOverflow,
          lines: Array.from({ length: cursorLineOnly ? 1 : term.rows }, (_, row) =>
            normal.getLine(marker.line + row)?.translateToString(true) ?? ""),
        };
      }
      return false;
    };
    // Observe parsed controls, including sequences split across transport frames.
    // Ordinary typing and line feeds never scan the screen.
    const timestampRedrawDisposables = ["H", "f", "A", "B", "E", "F", "d", "e", "J", "K", "L", "M", "S", "T", "u"].map((final) => (
      term.parser.registerCsiHandler({ final }, () => captureNormalRedraw(final === "K" && standaloneEraseWrite))
    ));
    timestampRedrawDisposables.push(
      term.parser.registerEscHandler({ final: "8" }, () => captureNormalRedraw(false)),
      term.parser.registerEscHandler({ final: "M" }, () => captureNormalRedraw(false)),
    );
    const commitNormalRedraw = (ts: string, trackedStartLine: number | null = null) => {
      const snapshot = normalRedrawSnapshot;
      normalRedrawSnapshot = null;
      if (!snapshot) return false;
      const markerDisposed = snapshot.marker.isDisposed;
      const firstLine = markerDisposed ? term.buffer.normal.baseY : snapshot.marker.line;
      snapshot.marker.dispose();
      const preCsiEndDisposed = Boolean(snapshot.preCsiEndMarker?.isDisposed);
      const preCsiEndLine = snapshot.preCsiEndMarker && !preCsiEndDisposed ? snapshot.preCsiEndMarker.line : -1;
      snapshot.preCsiEndMarker?.dispose();
      // A discarded cursor row cannot be compared with the top of a new viewport.
      if (snapshot.cursorLineOnly && markerDisposed) return false;
      if (firstLine < 0 || term.buffer.active.type !== "normal") return false;
      const normal = term.buffer.normal;
      if (!snapshot.cursorLineOnly && markerDisposed) {
        const normalized = normalizeTerminalTimestampValue(ts);
        const bounds = findNonEmptyNormalLineBounds(0, normal.length - 1);
        if (normalized) timestampIndex.anchor = normalized;
        if (!bounds) return false;
        replaceTimestampRange(bounds[0], bounds[1], ts);
        return true;
      }
      let updated = false;
      if (!snapshot.cursorLineOnly && (snapshot.preCsiOverflow || preCsiEndLine >= 0 || preCsiEndDisposed)) {
        const preFirst = snapshot.preCsiOverflow || trackedStartLine === null || trackedStartLine < 0
          ? 0
          : trackedStartLine + 1;
        const preLast = preCsiEndDisposed ? normal.length - 1 : preCsiEndLine;
        const preBounds = findNonEmptyNormalLineBounds(preFirst, preLast);
        if (preBounds) {
          replaceTimestampRange(preBounds[0], preBounds[1], ts);
          updated = true;
        }
      }
      const changed: number[] = [];
      for (let row = 0; row < snapshot.lines.length; row += 1) {
        const line = firstLine + row;
        const after = normal.getLine(line)?.translateToString(true);
        if (after !== undefined && after !== snapshot.lines[row]) changed.push(line);
      }
      for (let index = 0; index < changed.length; index += 1) {
        const first = changed[index];
        let last = first;
        while (changed[index + 1] === last + 1) last = changed[++index];
        replaceTimestampRange(first, last, ts);
        updated = true;
      }
      if (!snapshot.cursorLineOnly) {
        const snapshotEnd = firstLine + snapshot.lines.length;
        if (snapshotEnd < normal.length) {
          const scrollBounds = findNonEmptyNormalLineBounds(snapshotEnd, normal.length - 1);
          if (scrollBounds) {
            replaceTimestampRange(scrollBounds[0], scrollBounds[1], ts);
            updated = true;
          }
        }
      }
      return updated;
    };
    const restoreTimestampMarkers = () => {
      if (term.buffer.active.type !== "normal" || !pendingRestoredTimestamps.length) return;
      const restored = pendingRestoredTimestamps;
      pendingRestoredTimestamps = [];
      for (const entry of restored) registerTimestampLine(entry.line, entry.ts);
    };
    const timestampSnapshot = (firstSerializedLine: number): TerminalTimestampEntry[] => {
      return rebaseTerminalTimestamps([
        ...pendingRestoredTimestamps,
        ...timestampIndex.snapshot(),
        ...(timestampIndex.anchor ? [{ line: 0, ts: timestampIndex.anchor }] : []),
      ], firstSerializedLine);
    };
    const exportTimestampSnapshot = (): TerminalTimestampEntry[] => (
      term.buffer.active.type === "alternate"
        ? normalizeTerminalTimestamps(alternateTimestamps, Math.max(1, alternateTimestamps.length))
        : timestampSnapshot(0)
    );
    exportTimestampSnapshotRef.current = exportTimestampSnapshot;
    const renderTimestampGutter = () => {
      timestampFrame = null;
      if (terminalDisposed) return;
      const buffer = term.buffer.active;
      const bufferType = buffer.type === "alternate" ? "alternate" : "normal";
      if (!timestampGeometry) {
        const screen = host.querySelector<HTMLElement>(".xterm-screen");
        if (!screen || !host.parentElement) return;
        const hostRect = host.getBoundingClientRect();
        const screenRect = screen.getBoundingClientRect();
        const cellHeight = screenRect.height / Math.max(1, term.rows);
        if (cellHeight <= 0) return;
        timestampGeometry = { screenTop: host.offsetTop + screenRect.top - hostRect.top, cellHeight };
      }
      const { screenTop, cellHeight } = timestampGeometry;
      const intervals = bufferType === "normal"
        ? timestampIndex.visible(buffer.viewportY, term.rows)
        : visibleTerminalTimestamps(alternateTimestamps, 0, term.rows);
      const entries = bufferType === "normal"
        ? placeTerminalTimestampLabels(intervals, buffer.viewportY, term.rows, (line) => (
          Boolean(buffer.getLine(line)?.translateToString(true))
        ))
        : intervals;
      host.dataset.terminalTimestampBuffer = bufferType;
      host.dataset.terminalTimestampCount = String(entries.length);
      host.dataset.terminalTimestampMarkerCount = String(timestampIndex.size);
      host.dataset.terminalTimestampRows = String(term.rows);
      recordTerminalViewport();
      timestampStoreRef.current!.publish({ bufferType, screenTop, cellHeight, entries });
      setTimestampBufferType(current => current === bufferType ? current : bufferType);
    };
    const scheduleTimestampGutter = () => {
      if (terminalDisposed || timestampFrame !== null) return;
      timestampFrame = window.requestAnimationFrame(renderTimestampGutter);
    };
    const refreshTimestampGeometry = () => {
      timestampGeometry = null;
      scheduleTimestampGutter();
    };
    refreshTimestampGutterRef.current = refreshTimestampGeometry;

    if (cachedState) {
      term.write(cachedState.serialized + terminalMouseEncodingSequence(mouseEncoding), () => {
        restorePending = false;
        restoreTimestampMarkers();
        fitAndReportRef.current();
        scheduleTimestampGutter();
        drainEventWrites();
      });
    }
    term.open(host);
    const recordTerminalViewport = () => {
      const buffer = term.buffer.active;
      const viewportY = String(buffer.viewportY);
      const baseY = String(buffer.baseY);
      if (host.dataset.terminalViewportY !== viewportY) host.dataset.terminalViewportY = viewportY;
      if (host.dataset.terminalBaseY !== baseY) host.dataset.terminalBaseY = baseY;
    };
    recordTerminalViewport();
    host.dataset.terminalBuffer = terminalBufferType(term);
    setTerminalViewAlternate(viewId, host.dataset.terminalBuffer === "alternate");
    host.dataset.terminalHasSelection = "false";
    const bufferChangeDisposable = term.buffer.onBufferChange((buffer) => {
      host.dataset.terminalBuffer = buffer.type === "alternate" ? "alternate" : "normal";
      setTerminalViewAlternate(viewId, buffer.type === "alternate");
      // Clear live candidates and pending previews synchronously. React's
      // buffer-type update may arrive after another key/click in this task.
      resetCompletionInput(buffer.type === "normal");
      if (buffer.type === "alternate" && !restorePending) {
        alternateTimestamps = [];
        alternateLatestTimestamp = null;
      }
      recordTerminalViewport();
      restoreTimestampMarkers();
      scheduleSemanticHighlighting();
      scheduleTimestampGutter();
    });
    const pendingEventIds = new Set<string>();
    const pendingEventWrites: PendingTerminalWrite[] = [];
    let fastPathTextDecoder = new TextDecoder();
    let pendingEventWriteHead = 0;
    let eventWriteActive = false;
    let eventWriteDraining = false;
    const synchronousDrain = new TerminalTaskScheduler(() => drainEventWrites());
    let eventWriteDrainQueued = false;
    let scheduleEventWriteDrain = () => {};
    let lastParsedTimestamp: string | null = null;
    const pendingTextEvents = new TerminalRawCorrelator<PendingTerminalWrite>(
      TERMINAL_RAW_EVENT_CORRELATION_WAIT_MS,
      expired => {
        for (const pending of expired) pending.waitingForRaw = false;
        fastPathTextDecoder = new TextDecoder();
        scheduleEventWriteDrain();
      },
    );

    const compactPendingEventWrites = () => {
      if (pendingEventWriteHead === 0) return;
      if (pendingEventWriteHead < 256 && pendingEventWriteHead * 2 < pendingEventWrites.length) return;
      pendingEventWrites.splice(0, pendingEventWriteHead);
      pendingEventWriteHead = 0;
    };
    const queueEventWrite = (pending: PendingTerminalWrite, replay = false) => {
      const context = serialContextRef.current;
      if (context.enabled && !replay) {
        const timestamp = Date.parse(pending.event.ts);
        if (Number.isFinite(timestamp) && Number.isFinite(context.connectedSince)
          && timestamp >= context.connectedSince && pending.event.annotations?.terminalBytesTruncated !== "true") {
          pending.serialDetectionKey = context.key;
        }
      }
      // Raw bytes are the canonical renderer input. Keeping the decoded text
      // beside every raw frame doubles retained payload memory during bursts.
      if (pending.rawBytes && pending.event.text) {
        pending.event = { ...pending.event, text: undefined };
      }
      pendingEventWrites.push(pending);
    };
    const nextEventWriteBatch = (): PendingTerminalWrite[] | null => {
      const first = pendingEventWrites[pendingEventWriteHead];
      if (!first || first.waitingForRaw) return null;
      pendingEventWriteHead += 1;
      if (!first.rawBytes) return [first];

      const batch = [first];
      let byteLength = first.rawBytes.byteLength;
      while (batch.length < TERMINAL_WRITE_BATCH_MAX_FRAMES
        && byteLength < TERMINAL_WRITE_BATCH_MAX_BYTES) {
        const next = pendingEventWrites[pendingEventWriteHead];
        if (!next || next.waitingForRaw || !next.rawBytes || next.event.direction !== "inbound") break;
        // Do not assign the first packet's timestamp to later packets. xterm
        // already drains successive write callbacks in its 12ms time slices,
        // so distinct timestamp boundaries need not introduce a timer per frame.
        if (next.event.ts !== first.event.ts || next.event.stream !== first.event.stream) break;
        if (byteLength + next.rawBytes.byteLength > TERMINAL_WRITE_BATCH_MAX_BYTES) break;
        pendingEventWriteHead += 1;
        batch.push(next);
        byteLength += next.rawBytes.byteLength;
      }
      return batch;
    };
    const writeNextEventBatch = (): boolean => {
      const batch = nextEventWriteBatch();
      if (!batch) return false;
      compactPendingEventWrites();
      const first = batch[0];
      const last = batch.at(-1) ?? first;
      const rawBytes = first.rawBytes
        ? concatTerminalWriteBytes(batch.map((pending) => pending.rawBytes!))
        : undefined;
      if (!terminalWriteHasOutput(first.event, rawBytes)) {
        // TX payloads are captured and deduplicated but cannot affect xterm.
        // In a TUI they previously took a full-screen cell snapshot anyway.
        for (const pending of batch) settleTerminalEventId(seenEventsRef.current, pendingEventIds, pending.event.id);
        return true;
      }
      const eventText = first.rawBytes ? "" : batch.map((pending) => pending.event.text ?? "").join("");
      // Consume each admitted inbound packet once, in render order. Historical
      // replays, truncated frames and old-connection packets are not evidence.
      const context = serialContextRef.current;
      if (serialDetectorKey !== context.key) {
        serialColumnDetector.reset();
        serialDetectorKey = context.key;
      }
      let observedColumns: number | null | undefined;
      if (context.enabled) for (const pending of batch) {
        if (pending.event.direction !== "inbound") continue;
        if (pending.serialDetectionKey === context.key
          && term.buffer.active.type === "normal"
          && (pending.event.stream === "stdout" || pending.event.stream === "stderr")) {
          observedColumns = serialColumnDetector.observe(
            pending.rawBytes ?? pending.event.text ?? "", performance.now(),
          )?.columns ?? null;
        } else {
          serialColumnDetector.reset();
          observedColumns = null;
        }
      }
      if (observedColumns !== undefined) {
        const current = serialSuggestionRef.current;
        if (observedColumns === null ? current !== null
          : current?.key !== context.key || current.columns !== observedColumns) {
          const next = observedColumns === null ? null : { key: context.key, columns: observedColumns };
          serialSuggestionRef.current = next;
          setSerialSuggestion(next);
        }
      }
      const event = { ...last.event, text: eventText };
      eventWriteActive = true;
      const beforeBuffer = term.buffer.active;
      const beforeBufferType = beforeBuffer.type === "alternate" ? "alternate" : "normal";
      const beforeLine = beforeBufferType === "normal"
        ? term.buffer.normal.baseY + term.buffer.normal.cursorY
        : beforeBuffer.cursorY;
      const beforeColumn = beforeBuffer.cursorX;
      const inspectAlternateRows = beforeBufferType === "alternate"
        && (eventText.length || rawBytes?.byteLength || 0) >= TERMINAL_ALTERNATE_SNAPSHOT_MIN_CHARACTERS;
      const beforeAlternateSnapshot = inspectAlternateRows
        ? alternateTerminalScreenSnapshot(term)
        : [];
      const isSystemWrite = !rawBytes
        && (event.direction === "system" || event.stream === "control" || event.stream === "audit");
      const hasTimestampPayload = isSystemWrite || !isTerminalCursorMotionOnly(eventText, rawBytes);
      const mayMoveRows = hasTimestampPayload && (isSystemWrite || terminalPayloadMayMoveRows(eventText, rawBytes));
      const mayOverwriteCursorLine = mayMoveRows && terminalPayloadMayOverwriteCursorLine(eventText, rawBytes);
      const trackedNormalStart = beforeBufferType === "normal" && mayMoveRows
        ? trackTimestampLine(beforeLine, first.event.ts)
        : null;
      const beforeNormalCursorText = hasTimestampPayload && beforeBufferType === "normal"
        ? term.buffer.normal.getLine(beforeLine)?.translateToString(true) ?? ""
        : "";
      let callbackCompleted = false;
      let writeReturned = false;
      standaloneEraseWrite = event.direction === "inbound" && (event.stream === "stdout" || event.stream === "stderr")
        && isStandaloneLineErase(eventText, rawBytes);
      activeWriteStartMarker = trackedNormalStart?.marker ?? null;
      writeTerminalEvent(term, event, rawBytes, () => {
        standaloneEraseWrite = false;
        activeWriteStartMarker = null;
        lastParsedTimestamp = first.event.ts;
        let timestampChanged = false;
        let trackedStartLine: number | null = null;
        if (hasTimestampPayload) {
          const afterBuffer = term.buffer.active;
          if (afterBuffer.type === "normal") {
            const afterLine = term.buffer.normal.baseY + term.buffer.normal.cursorY;
            const afterCursorText = term.buffer.normal.getLine(afterLine)?.translateToString(true) ?? "";
            trackedStartLine = trackedNormalStart && !trackedNormalStart.marker.isDisposed
              ? trackedNormalStart.marker.line
              : null;
            const unchangedCursorRow = trackedNormalStart && !trackedNormalStart.marker.isDisposed
              && trackedNormalStart.marker.line === afterLine
              && beforeNormalCursorText === afterCursorText;
            if (unchangedCursorRow) {
              trackedNormalStart.marker.dispose();
            } else if (trackedNormalStart) {
              timestampChanged = commitTrackedTimestamp(
                trackedNormalStart,
                normalRedrawSnapshot ? trackedNormalStart.marker.line : afterLine,
                beforeNormalCursorText,
                mayOverwriteCursorLine,
              );
            } else if (!normalRedrawSnapshot) {
              const afterBeforeLineText = beforeBufferType === "normal"
                ? (afterLine === beforeLine ? afterCursorText : term.buffer.normal.getLine(beforeLine)?.translateToString(true) ?? "")
                : "";
              const becameNonEmpty = beforeBufferType === "normal"
                && beforeNormalCursorText.length === 0
                && (afterBeforeLineText.length > 0 || afterCursorText.length > 0);
              const firstChangedLine = beforeBufferType !== "normal"
                ? afterLine
                : afterLine > beforeLine
                  ? (beforeNormalCursorText.length === 0 ? beforeLine : beforeLine + 1)
                  : afterLine;
              if (becameNonEmpty) {
                replaceTimestampRange(firstChangedLine, afterLine, first.event.ts);
                timestampChanged = true;
              } else if (beforeBufferType !== "normal" || beforeColumn === 0 || afterLine !== beforeLine || !normalTimestampAt(afterLine)) {
                if (afterCursorText.length > 0 || (afterLine > beforeLine && findNonEmptyNormalLineBounds(firstChangedLine, afterLine))) {
                  timestampChanged = replaceTimestampRange(firstChangedLine, afterLine, first.event.ts);
                }
              }
            }
          } else {
            trackedNormalStart?.marker.dispose();
            const normalizedTimestamp = normalizeTerminalTimestampValue(first.event.ts);
            alternateLatestTimestamp = normalizedTimestamp ?? alternateLatestTimestamp;
            if (beforeBufferType === "alternate") {
              const changedRows = inspectAlternateRows
                ? changedAlternateTerminalRows(
                  beforeAlternateSnapshot,
                  alternateTerminalScreenSnapshot(term),
                  beforeLine,
                  afterBuffer.cursorY,
                )
                : beforeLine === afterBuffer.cursorY && !mayMoveRows
                  ? []
                  : [...new Set([beforeLine, afterBuffer.cursorY])];
              alternateTimestamps = updateAlternateTerminalTimestamps(
                alternateTimestamps,
                term.rows,
                changedRows,
                first.event.ts,
              );
              timestampChanged = changedRows.length > 0;
            } else {
              alternateTimestamps = resizeAlternateTerminalTimestamps([], term.rows, first.event.ts);
              timestampChanged = alternateTimestamps.length > 0;
            }
          }
        }
        timestampChanged = commitNormalRedraw(first.event.ts, trackedStartLine) || timestampChanged;
        for (const pending of batch) {
          settleTerminalEventId(seenEventsRef.current, pendingEventIds, pending.event.id);
        }
        eventWriteActive = false;
        callbackCompleted = true;
        if (timestampChanged) scheduleTimestampGutter();
        if (writeReturned) drainEventWrites();
      });
      writeReturned = true;
      return callbackCompleted;
    };
    drainEventWrites = () => {
      if (terminalDisposed || restorePending || eventWriteActive || eventWriteDraining || synchronousDrain.pending) return;
      eventWriteDraining = true;
      try {
        let synchronousBatches = 0;
        while (!terminalDisposed && !restorePending && !eventWriteActive) {
          if (!writeNextEventBatch()) return;
          // Empty/control acknowledgements can complete synchronously. Recursing
          // once per event overflowed the stack on a large backlog and permanently
          // stopped the queue. Drain iteratively, yielding after a bounded burst.
          if (++synchronousBatches >= 128) {
            synchronousDrain.schedule();
            return;
          }
        }
      } finally {
        eventWriteDraining = false;
      }
    };
    scheduleEventWriteDrain = () => {
      if (terminalDisposed || eventWriteDrainQueued) return;
      eventWriteDrainQueued = true;
      // A Tauri event burst often arrives as several callbacks in one task.
      // Move only queue admission to a microtask so those callbacks share one
      // xterm write, while parser callbacks still drain synchronously.
      queueMicrotask(() => {
        eventWriteDrainQueued = false;
        drainEventWrites();
      });
    };
    const enqueueFallback = (pending: PendingTerminalWrite, rawMatched = false) => {
      pending.waitingForRaw = false;
      if (pending.rawBytes && pending.event.text) {
        pending.event = { ...pending.event, text: undefined };
      }
      if (!rawMatched) fastPathTextDecoder = new TextDecoder();
      scheduleEventWriteDrain();
    };
    const writeEvent = (event: SessionEvent, awaitRaw = false, replay = false) => {
      if (!event.id) return false;
      if (event.direction === "outbound"
        && event.annotations.origin !== "interactive"
        && event.annotations.origin !== "interactive-write-worker") {
        invalidateExternalInputState();
      }
      if (seenEventsRef.current.has(event.id)) return false;
      if (!replayBoundary.accept(event, replay)) return false;
      const isLiveInboundText = event.direction === "inbound"
        && Boolean(event.text)
        && (event.stream === "stdout" || event.stream === "stderr");
      if (!rememberTerminalEventId(seenEventsRef.current, pendingEventIds, event.id)) return false;
      if (isLiveInboundText && awaitRaw) {
        const pending: PendingTerminalWrite = { event, waitingForRaw: true };
        pendingTextEvents.add(event.id, pending);
        queueEventWrite(pending, replay);
      } else {
        queueEventWrite({ event }, replay);
      }
      scheduleEventWriteDrain();
      return true;
    };
    writeEventRef.current = writeEvent;
    const writeTerminalBytes = (bytesEvent: TerminalBytesEvent, replay = false) => {
      if (bytesEvent.canonical) return false;
      if (bytesEvent.sessionId !== active.profile.id || bytesEvent.direction !== "inbound") return false;
      if (!bytesEvent.id || !bytesEvent.bytes.length) return false;
      const rawBytes = bytesEvent.bytes instanceof Uint8Array ? bytesEvent.bytes : Uint8Array.from(bytesEvent.bytes);
      if (bytesEvent.eventId) {
        if (bytesEvent.truncated) {
          fastPathTextDecoder = new TextDecoder();
          return false;
        }
        const pendingText = pendingTextEvents.take(bytesEvent.eventId);
        if (pendingText) {
          pendingText.rawBytes = rawBytes;
          pendingText.event = {
            ...pendingText.event,
            text: fastPathTextDecoder.decode(rawBytes, { stream: true }),
            annotations: { ...pendingText.event.annotations, "terminalBytesFastPath": "true" },
          };
          enqueueFallback(pendingText, true);
          return true;
        }
        if (seenEventsRef.current.has(bytesEvent.eventId)) {
          fastPathTextDecoder.decode(rawBytes, { stream: true });
          return false;
        }
        const syntheticEvent: SessionEvent = {
          id: bytesEvent.eventId,
          sessionId: bytesEvent.sessionId,
          paneId: bytesEvent.sessionId + ":main",
          ts: bytesEvent.ts,
          direction: "inbound",
          stream: bytesEvent.stream,
          bytesRef: null,
          text: fastPathTextDecoder.decode(rawBytes, { stream: true }),
          annotations: { "terminalBytesFastPath": "true" },
        };
        if (!replayBoundary.accept(syntheticEvent, replay && !cachedState)) return false;
        if (!rememberTerminalEventId(seenEventsRef.current, pendingEventIds, syntheticEvent.id)) return false;
        queueEventWrite({ event: syntheticEvent, rawBytes }, replay);
        scheduleEventWriteDrain();
        applyOneKeyPromptState(reduceOneKeyPromptDetection(oneKeyPromptStateRef.current, syntheticEvent));
        return true;
      }
      const eventId = "terminal-bytes:" + bytesEvent.id;
      if (seenEventsRef.current.has(eventId)) return false;
      if (bytesEvent.truncated) fastPathTextDecoder = new TextDecoder();
      const event: SessionEvent = {
        id: eventId,
        sessionId: bytesEvent.sessionId,
        paneId: bytesEvent.sessionId + ":main",
        ts: bytesEvent.ts,
        direction: "inbound",
        stream: bytesEvent.stream,
        bytesRef: null,
        text: bytesEvent.truncated
          ? "PortMate: terminal byte frame was truncated; omitted bytes were not rendered.\r\n"
          : fastPathTextDecoder.decode(rawBytes, { stream: true }),
        annotations: { "terminalBytesFastPath": "true", terminalBytesTruncated: String(bytesEvent.truncated) },
      };
      if (!replayBoundary.accept(event, replay && !cachedState)) return false;
      if (!rememberTerminalEventId(seenEventsRef.current, pendingEventIds, eventId)) return false;
      queueEventWrite(bytesEvent.truncated ? { event } : { event, rawBytes }, replay);
      scheduleEventWriteDrain();
      return true;
    };
    writeTerminalBytesRef.current = writeTerminalBytes;
    const deferredBytes = deferredTerminalBytesRef.current.splice(0);
    for (const { event, replay } of deferredBytes) writeTerminalBytes(event, replay);
    const writeTerminalLive = (packet: TerminalLiveEvent, replay = false) => {
      if (packet.event.sessionId !== active.profile.id) return false;
      if (packet.event.direction === "outbound"
        && packet.event.annotations.origin !== "interactive"
        && packet.event.annotations.origin !== "interactive-write-worker") {
        invalidateExternalInputState();
      }
      const pendingText = pendingTextEvents.take(packet.event.id);
      if (pendingText) {
        pendingText.rawBytes = packet.truncated ? undefined
          : packet.bytes instanceof Uint8Array ? packet.bytes : Uint8Array.from(packet.bytes);
        pendingText.event = {
          ...packet.event,
          annotations: { ...packet.event.annotations, terminalBytesCanonical: "true" },
        };
        if (packet.truncated) pendingText.serialDetectionKey = undefined;
        enqueueFallback(pendingText, !packet.truncated);
        return true;
      }
      if (seenEventsRef.current.has(packet.event.id)) return false;
      // A restored screen retains more live ids than the bridge replay window.
      // Unseen cached packets are newer arrivals even if the wall clock moved back.
      if (!replayBoundary.accept(packet.event, replay && !cachedState)) return false;
      if (!rememberTerminalEventId(seenEventsRef.current, pendingEventIds, packet.event.id)) return false;
      const event = packet.truncated
        ? {
          ...packet.event,
          text: packet.event.text || "PortMate: terminal byte frame was truncated; omitted bytes were not rendered.\r\n",
          annotations: { ...packet.event.annotations, terminalBytesCanonical: "true", terminalBytesTruncated: "true" },
        }
        : { ...packet.event, annotations: { ...packet.event.annotations, terminalBytesCanonical: "true" } };
      const rawBytes = packet.event.direction === "inbound" && !packet.truncated
        ? packet.bytes instanceof Uint8Array ? packet.bytes : Uint8Array.from(packet.bytes)
        : undefined;
      queueEventWrite(rawBytes ? { event, rawBytes } : { event }, replay);
      scheduleEventWriteDrain();
      if (packet.event.direction === "inbound") {
        applyOneKeyPromptState(reduceOneKeyPromptDetection(oneKeyPromptStateRef.current, event));
      }
      return true;
    };
    writeTerminalLiveRef.current = writeTerminalLive;
    const deferredLive = deferredTerminalLiveRef.current.splice(0);
    for (const { packet, replay } of deferredLive) writeTerminalLive(packet, replay);
    const webglEnabled = shouldEnableTerminalWebgl(isBackendAvailable(), navigator.userAgent);
    const renderer = new TerminalRendererController<WebglAddonInstance>({
      load: async () => {
        const { WebglAddon } = await loadTerminalWebglAddon();
        // Pixel-capture compatibility tests preserve the back buffer. Normal
        // desktop rendering does not, avoiding an extra copy on each frame.
        return () => new WebglAddon(navigator.webdriver);
      },
      activate: addon => term.loadAddon(addon),
      inspect: () => inspectTerminalWebglCanvases(host.querySelectorAll<HTMLCanvasElement>(".xterm-screen canvas")),
      publish: state => {
        host.dataset.terminalRenderer = state.renderer;
        host.dataset.terminalWebgl = state.reason;
        if (state.context) {
          host.dataset.terminalGpuRenderer = state.context.renderer.slice(0, 256);
          host.dataset.terminalGpuVendor = state.context.vendor.slice(0, 128);
        } else {
          delete host.dataset.terminalGpuRenderer;
          delete host.dataset.terminalGpuVendor;
        }
        refreshTimestampGeometry();
      },
      disabledReason: webglEnabled ? "disabled-transparency" : "disabled-webkitgtk",
    });
    const configureWebgl = (enabled: boolean) => { void renderer.configure(enabled); };
    configureWebglRef.current = configureWebgl;
    configureWebgl(webglEnabled && terminalSettings.backgroundOpacity === 100);
    if (focused && displayModeRef.current !== "hex") term.focus();
    const fitTerminal = () => {
      timestampGeometry = null;
      if (!serialKeyModeRef.current) {
        fit.fit();
        return;
      }
      // A UART has no NAWS/PTY resize negotiation. The line editor on the
      // device still uses its configured width when erasing wrapped input.
      // Preserve that width across window/font changes; scroll horizontally
      // when it cannot fit instead of silently changing the wrap boundary.
      const dimensions = fit.proposeDimensions();
      if (!dimensions) return;
      const screen = host.querySelector<HTMLElement>(".xterm-screen");
      const cellHeight = screen ? screen.getBoundingClientRect().height / term.rows : 0;
      const style = getComputedStyle(host);
      const height = host.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      if (!Number.isFinite(cellHeight) || cellHeight <= 0 || height <= 0) return;
      term.resize(serialColumnsRef.current, Math.max(1, Math.floor(height / cellHeight)));
    };
    const fitAndReport = () => {
      if (restorePending) return;
      fitTerminal();
      scheduleTimestampGutter();
      // Pixel/font changes also affect the anchor when the terminal's cell
      // count stays the same and xterm does not emit onResize.
      scheduleCompletionAnchorRefresh(true);
      const size = `${term.cols}x${term.rows}`;
      host.dataset.terminalSize = size;
      if (resizeReportTimer !== null) {
        window.clearTimeout(resizeReportTimer);
        resizeReportTimer = null;
      }
      // Do not persist viewport dimensions as the remote serial geometry.
      if (serialKeyModeRef.current) return;
      // Only the active pane may resize the shared PTY. ResizeObserver callbacks
      // can arrive after focus changes, before the inactive pane has been laid out.
      if (
        displayModeRef.current === "hex"
        || !focusedRef.current
        || host.dataset.terminalResizeOwner !== "active"
        || !host.closest(".terminal-pane.active, .detached-pane-terminal")
        || lastSizeRef.current === size
      ) return;
      let candidateSize = size;
      let candidateViewport = `${window.innerWidth}x${window.innerHeight}`;
      const reportStableSize = () => {
        resizeReportTimer = null;
        if (terminalDisposed || !focusedRef.current || host.dataset.terminalResizeOwner !== "active"
          || !host.closest(".terminal-pane.active, .detached-pane-terminal")) return;
        fitTerminal();
        scheduleTimestampGutter();
        const settledSize = `${term.cols}x${term.rows}`;
        host.dataset.terminalSize = settledSize;
        const settledViewport = `${window.innerWidth}x${window.innerHeight}`;
        if (settledSize !== candidateSize || settledViewport !== candidateViewport) {
          candidateSize = settledSize;
          candidateViewport = settledViewport;
          resizeReportTimer = window.setTimeout(reportStableSize, TERMINAL_RESIZE_SETTLE_MS);
          return;
        }
        if (displayModeRef.current === "hex" || lastSizeRef.current === settledSize) return;
        if (resizeRetryRef.current >= 3) return;
        if (isBackendAvailable()) {
          const requestSize = settledSize;
          void invokeBackend("resize_session", {
            sessionId: active.profile.id,
            cols: term.cols,
            rows: term.rows,
          }).then(() => {
            if (!terminalDisposed) {
              lastSizeRef.current = requestSize;
              resizeRetryRef.current = 0;
            }
          }).catch(() => {
            if (!terminalDisposed && resizeRetryRef.current < 3) {
              resizeRetryRef.current += 1;
              resizeReportTimer = window.setTimeout(reportStableSize, TERMINAL_RESIZE_SETTLE_MS);
            }
          });
        } else {
          lastSizeRef.current = settledSize;
        }
      };
      resizeReportTimer = window.setTimeout(reportStableSize, TERMINAL_RESIZE_SETTLE_MS);
    };
    fitAndReportRef.current = fitAndReport;
    queueMicrotask(fitAndReport);

    const resizeObserver = new ResizeObserver(fitAndReport);
    resizeObserver.observe(host);
    let windowResizeFrame: number | null = null;
    const handleWindowResize = () => {
      if (resizeReportTimer !== null) {
        window.clearTimeout(resizeReportTimer);
        resizeReportTimer = null;
      }
      if (windowResizeFrame !== null) window.cancelAnimationFrame(windowResizeFrame);
      windowResizeFrame = window.requestAnimationFrame(() => {
        windowResizeFrame = null;
        fitAndReport();
      });
    };
    window.addEventListener("resize", handleWindowResize);
    let semanticFrame: number | null = null;
    let semanticTimer: number | null = null;
    let completionAnchorFrame: number | null = null;
    let lastInteractiveInputAt = -Infinity;
    let semanticLines: TerminalSemanticDecorationLine[] = [];
    let semanticPresentationFingerprint = "";
    const disposeSemanticLine = (line: TerminalSemanticDecorationLine) => {
      for (const decoration of line.decorations) decoration.dispose();
      for (const marker of line.markers) marker.dispose();
    };
    const clearSemanticHighlighting = () => {
      for (const line of semanticLines.splice(0)) disposeSemanticLine(line);
      host.dataset.terminalSemanticDecorationCount = "0";
    };
    const canPaintSemantics = () => {
      const state = !semanticHighlightingEnabledRef.current ? "disabled"
        : !semanticHighlightingSupportedRef.current ? "unsupported"
        : term.buffer.active.type !== "normal" ? "alternate" : null;
      if (state === null) return true;
      if (host.dataset.terminalSemanticHighlighting !== state) {
        clearSemanticHighlighting();
        host.dataset.terminalSemanticHighlighting = state;
      }
      return false;
    };
    const renderSemanticHighlighting = () => {
      if (!canPaintSemantics()) return;
      const presentationFingerprint = `${semanticThemeRef.current}:${term.cols}`;
      if (presentationFingerprint !== semanticPresentationFingerprint) {
        clearSemanticHighlighting();
        semanticPresentationFingerprint = presentationFingerprint;
      }
      const buffer = term.buffer.active;
      const cursorRow = buffer.baseY + buffer.cursorY;
      const previousByRow = new Map<number, TerminalSemanticDecorationLine>();
      for (const line of semanticLines) {
        if (!line.marker.isDisposed && line.marker.line >= 0) previousByRow.set(line.marker.line, line);
      }
      const nextLines: TerminalSemanticDecorationLine[] = [];
      const retainedLines = new Set<TerminalSemanticDecorationLine>();
      let decorationCount = 0;
      const palette = terminalSemanticPalettes[semanticThemeRef.current];
      for (const { start: lineStart, end, text } of visibleSemanticLines(buffer, term.rows)) {
        const previous = previousByRow.get(lineStart);
        const sameText = previous?.text === text;
        const tokens = sameText ? previous.tokens : terminalSemanticTokens(text);
        if (!tokens.length) continue;
        const cells = semanticLineCells(buffer, lineStart, end, term.cols, text.length);
        // Include geometry as well as protected attributes: identical strings
        // can wrap differently when wide or combined cells move during reflow.
        const lineFingerprint = cells.map(cell => String.fromCharCode(
          cell.row - lineStart, cell.column, cell.colorable === false ? 0 : cell.width,
        )).join("");
        if (sameText && previous.fingerprint === lineFingerprint) {
          retainedLines.add(previous);
          nextLines.push(previous);
          decorationCount += previous.decorations.length;
          continue;
        }
        const startMarker = term.registerMarker(lineStart - cursorRow);
        if (!startMarker) continue;
        const markers = [startMarker];
        const decorations: Array<{ dispose: () => void }> = [];
        const markerByRow = new Map<number, IMarker>([[lineStart, startMarker]]);
        for (const token of tokens) {
          for (const segment of terminalSemanticCellSegments(cells, token.start, token.end)) {
            let marker = markerByRow.get(segment.row);
            if (!marker) {
              marker = term.registerMarker(segment.row - cursorRow);
              if (marker) {
                markerByRow.set(segment.row, marker);
                markers.push(marker);
              }
            }
            if (!marker) continue;
            const decoration = term.registerDecoration({
              marker,
              x: segment.column,
              width: segment.width,
              foregroundColor: palette[token.kind],
              layer: "bottom", // Let xterm draw its selection foreground above the syntax.
            });
            if (!decoration) continue;
            decorations.push(decoration);
            decorationCount += 1;
          }
        }
        nextLines.push({
          marker: startMarker,
          text, tokens,
          fingerprint: lineFingerprint,
          decorations,
          markers,
        });
      }
      for (const previous of semanticLines) {
        if (!retainedLines.has(previous)) disposeSemanticLine(previous);
      }
      semanticLines = nextLines;
      host.dataset.terminalSemanticHighlighting = "active";
      host.dataset.terminalSemanticDecorationCount = String(decorationCount);
    };
    let lastSemanticPass = -Infinity;
    const requestSemanticPass = (settleMs: number) => {
      if (terminalDisposed || !canPaintSemantics() || semanticFrame !== null || semanticTimer !== null) return;
      const now = performance.now();
      const wait = Math.max(settleMs, lastSemanticPass + TERMINAL_SEMANTIC_SETTLE_MS - now,
        lastInteractiveInputAt + TERMINAL_SEMANTIC_INPUT_IDLE_MS - now);
      if (wait > 0) {
        semanticTimer = window.setTimeout(() => {
          semanticTimer = null;
          requestSemanticPass(0);
        }, Math.ceil(wait));
        return;
      }
      semanticFrame = window.requestAnimationFrame(() => {
        semanticFrame = null;
        if (performance.now() - lastInteractiveInputAt < TERMINAL_SEMANTIC_INPUT_IDLE_MS) {
          requestSemanticPass(0);
          return;
        }
        lastSemanticPass = performance.now();
        renderSemanticHighlighting();
      });
    };
    scheduleSemanticHighlighting = () => requestSemanticPass(0);
    // Coalesce bursts without continually moving the deadline on a live log.
    const settleSemanticHighlighting = () => requestSemanticPass(TERMINAL_SEMANTIC_SETTLE_MS);
    const scheduleCompletionAnchorRefresh = (force = false) => {
      if (terminalDisposed || !completionSurfaceOpenRef.current) return;
      const buffer = term.buffer.active;
      const row = `${buffer.type}:${buffer.cursorY}:${term.rows}`;
      if (!force && completionAnchorRowRef.current === row) return;
      if (completionAnchorFrame !== null) return;
      completionAnchorFrame = window.requestAnimationFrame(() => {
        completionAnchorFrame = null;
        refreshCompletionAnchorRef.current();
      });
    };
    refreshSemanticHighlightingRef.current = scheduleSemanticHighlighting;
    const semanticWriteDisposable = term.onWriteParsed(() => {
      if (!eventWriteActive && normalRedrawSnapshot && lastParsedTimestamp) {
        if (commitNormalRedraw(lastParsedTimestamp)) scheduleTimestampGutter();
      }
      settleSemanticHighlighting();
      scheduleCompletionAnchorRefresh();
      commitDetectedPrivateInput(detectSensitiveInput());
      // A prompt can arrive after the Enter key's frame (especially over a
      // serial line). Keep the active output visible while that response is
      // parsed instead of allowing xterm to restore the old viewport.
      if (outputFollowDeadline > performance.now()) followTerminalOutput();
    });
    const semanticScrollDisposable = term.onScroll(() => {
      scheduleSemanticHighlighting();
      scheduleTimestampGutter();
    });
    const semanticResizeDisposable = term.onResize(() => {
      timestampGeometry = null;
      if (term.buffer.active.type === "alternate") {
        alternateTimestamps = resizeAlternateTerminalTimestamps(
          alternateTimestamps,
          term.rows,
          alternateLatestTimestamp,
        );
      }
      scheduleSemanticHighlighting();
      scheduleTimestampGutter();
      scheduleCompletionAnchorRefresh(true);
    });
    scheduleSemanticHighlighting();
    scheduleTimestampGutter();
    const guardTerminalEnter = (event: KeyboardEvent) => {
      if (!focusedRef.current
        || keyModeRef.current !== "remote"
        || event.key !== "Enter"
        || event.isComposing) return;
      // XTerm still receives the event and emits CR; this only removes the
      // browser's fallback textarea/page scroll behavior.
      event.preventDefault();
      keepTerminalAtOutput();
    };
    const releaseFollowOnWheel = () => releaseOutputFollow();
    host.addEventListener("keydown", guardTerminalEnter, true);
    host.addEventListener("wheel", releaseFollowOnWheel, true);
    const dispatchBinaryInput = (text: string) => {
      if (!focusedRef.current || keyModeRef.current !== "remote" || !text || freeInputSubmission.isBusy()) return;
      const mouseReport = isTerminalMouseReport(text);
      if (mouseReport
        && (!mouseReportingRef.current || host.querySelector(".xterm-cursor-pointer"))) return;
      // XTerm's onBinary callback is a Latin-1 byte container. Keep the
      // payload atomic and source-local so default (non-SGR) mouse reports
      // cannot be lost or broadcast to another synchronized pane.
      if (!terminalBinaryStringToBytes(text)) return;
      lastInteractiveInputAt = performance.now();
      void onInputRef.current(active.profile.id, text, "atomic", { binary: true });
      if (mouseReport) dismissOneKeyPrompt();
      else {
        resetCompletionInput(false);
        dismissOneKeyPrompt();
      }
    };
    let pasteInput = false;
    let pasteSnapshot: TerminalInputSnapshot | null = null;
    const pendingPasteWrites = new Map<Promise<boolean>, TerminalInputSnapshot>();
    const currentPasteWrites = () => [...pendingPasteWrites]
      .filter(([, snapshot]) => inputBoundaryRef.current!.isCurrent(snapshot))
      .map(([acknowledged]) => acknowledged);
    const inputDisposable = term.onData((text) => {
      // Device replies (DSR/DA, etc.) also arrive here. Block background user
      // events at the DOM boundary, without dropping terminal protocol replies.
      if (!focusedRef.current || keyModeRef.current !== "remote") return;
      const currentPaste = pasteInput ? pasteSnapshot : null;
      if (pasteInput && (!currentPaste || !inputBoundaryRef.current!.isCurrent(currentPaste))) return;
      const mouseReport = isTerminalMouseReport(text);
      if (mouseReport) {
        dispatchBinaryInput(text);
        return;
      }
      lastInteractiveInputAt = performance.now();
      const detectedSensitive = detectSensitiveInput();
      commitDetectedPrivateInput(detectedSensitive);
      const sensitive = manualPrivateInputRef.current || detectedSensitive || privateInputLineRef.current;
      if (sensitive) commitPrivateInputLine(true);
      const isEnter = /\r|\n/.test(text);
      const inputOrigin: SyncInputOrigin = pasteInput || /[\u0000-\u001f\u007f]/.test(text)
        ? "atomic"
        : "interactive";
      // The App-level registry is the single ordering queue for this session.
      // Bypassing the view-local pump removes a second IPC batching window.
      const inputOptions: TerminalInputSendOptions | undefined = sensitive || currentPaste
        ? { ...(sensitive ? { sensitive: true } : {}),
          ...(currentPaste ? { awaitWrite: true, expectedConnectedSince: currentPaste.connectedSince } : {}) }
        : undefined;
      if (currentPaste) {
        // Keep the line tracker synchronous so an immediate Enter follows the
        // paste, but publish submitted commands only after its write succeeds.
        const submitted = terminalInputControllerRef.current!.track(text, sensitive || term.buffer.active.type !== "normal");
        const previousWrites = currentPasteWrites();
        const acknowledged = commitTerminalInputAfterWrite(inputBoundaryRef.current!, currentPaste,
          () => onInputRef.current(active.profile.id, text, inputOrigin, inputOptions), () => {}, () => {
            terminalInputControllerRef.current?.invalidate();
            resetCompletionInput(false);
          });
        pendingPasteWrites.set(acknowledged, currentPaste);
        void Promise.all([...previousWrites, acknowledged]).then((received) => {
          if (!received.every(Boolean) || !inputBoundaryRef.current!.isCurrent(currentPaste)) return;
          const submit = onCommandSubmitRef.current;
          if (submit) for (const command of submitted) recordCommandSubmission(submit, active.profile.id, command, "paste");
        }).finally(() => pendingPasteWrites.delete(acknowledged));
      } else {
        void onInputRef.current(active.profile.id, text, inputOrigin, inputOptions);
        const pendingWrites = currentPasteWrites();
        if (pendingWrites.length) {
          const snapshot = inputBoundaryRef.current!.capture();
          const submitted = terminalInputControllerRef.current!.track(text, sensitive || term.buffer.active.type !== "normal");
          // Enter can immediately follow a paste whose transport write is
          // still pending. Its history depends on that paste succeeding too.
          void Promise.all(pendingWrites).then((received) => {
            if (!snapshot || !received.every(Boolean) || !inputBoundaryRef.current!.isCurrent(snapshot)) return;
            const submit = onCommandSubmitRef.current;
            if (submit) for (const command of submitted) recordCommandSubmission(submit, active.profile.id, command, "interactive");
          });
        } else trackCommandSubmission(text, "interactive", sensitive);
      }
      updateCompletionInput(text, sensitive);
      if (sensitive && terminalPrivateInputEndsLine(text)) commitPrivateInputLine(false);
      if (sensitive && /[\r\n\u0003]$/.test(text)) clearPrivateInput();
      dismissOneKeyPrompt();
      if (isEnter) keepTerminalAtOutput();
    });
    const binaryInputDisposable = term.onBinary(dispatchBinaryInput);
    const selectionDisposable = term.onSelectionChange(() => {
      host.dataset.terminalHasSelection = term.hasSelection() ? "true" : "false";
      if (!focusedRef.current) return;
      if (keyModeRef.current !== "remote") return;
      if (!copyOnSelectRef.current) return;
      const selected = term.getSelection();
      if (!selected) {
        lastCopiedSelectionRef.current = "";
        return;
      }
      if (selected === lastCopiedSelectionRef.current) return;
      lastCopiedSelectionRef.current = selected;
      void navigator.clipboard?.writeText(selected).catch(() => {});
    });
    const pasteFromClipboard = (isCurrent: () => boolean) => {
      const clipboard = navigator.clipboard;
      if (!clipboard) return Promise.resolve(false);
      return pasteTerminalClipboard(inputBoundaryRef.current!, () => clipboard.readText(), (text, snapshot) => {
        resetCompletionInput(false);
        // xterm normalizes line endings and honors bracketed paste. Its
        // synchronous onData event is the only input/history dispatch path.
        pasteInput = true;
        pasteSnapshot = snapshot;
        try { term.paste(text); } finally { pasteInput = false; pasteSnapshot = null; }
      }, () => !terminalDisposed && focusedRef.current && keyModeRef.current === "remote" && !freeInputSubmission.isBusy()
        && !modalBlocksTerminalCommand(host) && isCurrent());
    };
    const unregisterPaste = registerTerminalPasteTarget(active.profile.id, viewId, pasteFromClipboard);
    const pasteOnMiddleClick = (event: MouseEvent) => {
      if (event.button !== 1) return;
      event.preventDefault();
      void pasteFromClipboard(() => true).catch(() => {});
    };
    const pauseCompletionOnPaste = (event: ClipboardEvent) => {
      if (freeInputSubmission.isBusy()) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      resetCompletionInput(false);
      pasteInput = true;
      pasteSnapshot = inputBoundaryRef.current!.capture();
      queueMicrotask(() => { pasteInput = false; pasteSnapshot = null; });
    };
    const blockPendingEditorInput = (event: Event) => {
      if (!freeInputSubmission.isBusy()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const editorInputEvents = ["beforeinput", "input", "compositionstart", "compositionupdate", "compositionend", "keypress"];
    for (const type of editorInputEvents) host.addEventListener(type, blockPendingEditorInput, true);
    const forceBlockSelection = (event: MouseEvent) => {
      if (!blockSelectionRef.current || event.altKey || event.button !== 0 || !event.target) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const forceSelection = term.modes.mouseTrackingMode !== "none";
      event.target.dispatchEvent(new MouseEvent(
        "mousedown",
        terminalBlockSelectionMouseEventInit(event, forceSelection),
      ));
    };
    host.addEventListener("paste", pauseCompletionOnPaste, true);
    host.addEventListener("mousedown", forceBlockSelection, true);
    host.addEventListener("auxclick", pasteOnMiddleClick);

    termRef.current = term;
    let readyFrame = window.requestAnimationFrame(() => {
      readyFrame = window.requestAnimationFrame(() => {
        if (!terminalDisposed && termRef.current === term) {
          host.dataset.terminalReady = "true";
        }
      });
    });

    return () => {
      terminalDisposed = true;
      inputBoundaryRef.current!.update();
      if (serialColumnDetectorRef.current === serialColumnDetector) serialColumnDetectorRef.current = null;
      writeTerminalLiveRef.current = null;
      window.cancelAnimationFrame(readyFrame);
      window.removeEventListener("resize", handleWindowResize);
      if (windowResizeFrame !== null) window.cancelAnimationFrame(windowResizeFrame);
      if (host.dataset.terminalInstanceId === terminalInstanceId) host.dataset.terminalReady = "false";
      searchResultDisposable.dispose();
      inputDisposable.dispose();
      binaryInputDisposable.dispose();
      selectionDisposable.dispose();
      unregisterPaste();
      bufferChangeDisposable.dispose();
      setTerminalViewAlternate(viewId, false);
      host.removeEventListener("paste", pauseCompletionOnPaste, true);
      for (const type of editorInputEvents) host.removeEventListener(type, blockPendingEditorInput, true);
      host.removeEventListener("mousedown", forceBlockSelection, true);
      host.removeEventListener("auxclick", pasteOnMiddleClick);
      host.removeEventListener("keydown", guardTerminalEnter, true);
      host.removeEventListener("wheel", releaseFollowOnWheel, true);
      cancelScheduledCompletionInput();
      if (resizeReportTimer !== null) {
        window.clearTimeout(resizeReportTimer);
        resizeReportTimer = null;
      }
      pendingEventWrites.length = 0;
      synchronousDrain.dispose();
      resizeObserver.disconnect();
      semanticWriteDisposable.dispose();
      semanticScrollDisposable.dispose();
      semanticResizeDisposable.dispose();
      if (semanticFrame !== null) window.cancelAnimationFrame(semanticFrame);
      if (semanticTimer !== null) window.clearTimeout(semanticTimer);
      if (completionAnchorFrame !== null) window.cancelAnimationFrame(completionAnchorFrame);
      if (timestampFrame !== null) window.cancelAnimationFrame(timestampFrame);
      if (enterScrollFrame !== null) window.cancelAnimationFrame(enterScrollFrame);
      outputFollowDeadline = 0;
      clearSemanticHighlighting();
      if (refreshSemanticHighlightingRef.current === scheduleSemanticHighlighting) {
        refreshSemanticHighlightingRef.current = () => {};
      }
      if (refreshTimestampGutterRef.current === refreshTimestampGeometry) {
        refreshTimestampGutterRef.current = () => {};
      }
      if (exportTimestampSnapshotRef.current === exportTimestampSnapshot) {
        exportTimestampSnapshotRef.current = () => [];
      }
      if (fitAndReportRef.current === fitAndReport) fitAndReportRef.current = () => {};
      if (writeEventRef.current === writeEvent) writeEventRef.current = () => false;
      if (writeTerminalBytesRef.current === writeTerminalBytes) writeTerminalBytesRef.current = null;
      if (writeTerminalLiveRef.current === writeTerminalLive) writeTerminalLiveRef.current = null;
      deferredTerminalBytesRef.current = [];
      deferredTerminalLiveRef.current = [];
      pendingTextEvents.dispose();
      fastPathTextDecoder.decode();
      mouseEncodingSetDisposable.dispose();
      mouseEncodingResetDisposable.dispose();
      for (const disposable of timestampRedrawDisposables) disposable.dispose();
      activeWriteStartMarker = null;
      normalRedrawSnapshot?.marker.dispose();
      normalRedrawSnapshot?.preCsiEndMarker?.dispose();
      if (restorePending || pendingEventIds.size) {
        for (const eventId of pendingEventIds) seenEventsRef.current.delete(eventId);
      } else {
        try {
          const serializedScrollback = Math.min(
            MAX_SERIALIZED_SCROLLBACK,
            active.profile.terminal.scrollback,
          );
          const normalBuffer = term.buffer.normal;
          const serializedLineCount = Math.min(
            normalBuffer.length,
            serializedScrollback + term.rows,
          );
          const firstSerializedLine = Math.max(0, normalBuffer.length - serializedLineCount);
          terminalStateCache.save(stateCacheKey, {
            serialized: serialize.serialize({
              scrollback: serializedScrollback,
            }),
            cols: term.cols,
            rows: term.rows,
            seenEventIds: terminalEventSnapshotIds(
              seenEventsRef.current,
              polledEventIdsRef.current.get(active.profile.id) ?? [],
            ),
            replayTimestamp: replayBoundary.timestamp ?? undefined,
            mouseEncoding,
            timestamps: timestampSnapshot(firstSerializedLine),
            alternateTimestamps: term.buffer.active.type === "alternate"
              ? alternateTimestamps
              : undefined,
            alternateTimestamp: term.buffer.active.type === "alternate"
              ? alternateLatestTimestamp ?? undefined
              : undefined,
          });
        } catch {
          // Serialization must not prevent terminal disposal.
        }
      }
      renderer.dispose();
      term.dispose();
      if (searchRef.current === search) searchRef.current = null;
      if (configureWebglRef.current === configureWebgl) configureWebglRef.current = () => {};
      termRef.current = null;
    };
  }, [active?.profile.id, stateCacheKey, viewId]);

  useEffect(() => {
    serialColumnDetectorRef.current?.reset();
    serialSuggestionRef.current = null;
    setSerialSuggestion(null);
    setDismissedSerialSuggestion(null);
    setSerialColumnsOverride(current => current?.key === serialContextKey ? current : null);
  }, [serialContextKey]);

  useEffect(() => {
    if (serialKeyModeRef.current) fitAndReportRef.current();
  }, [serialContextKey, serialColumns]);

  useEffect(() => {
    timestampStoreRef.current!.publish(emptyTerminalTimestampViewport);
    setTimestampBufferType("normal");
  }, [stateCacheKey]);

  useEffect(() => {
    refreshSemanticHighlightingRef.current();
  }, [
    completionSettings,
    semanticHighlightingSupported,
    themeId,
  ]);

  useEffect(() => {
    if (!active) return;
    const term = termRef.current;
    const host = hostRef.current;
    if (!term || !host) return;
    const normalized = normalizeTerminalProfileSettings(active.profile.terminal);
    const appliedTheme = applyTerminalPresentation(term, { ...normalized, fontSize });
    host.dataset.terminalFontSize = String(fontSize);
    host.dataset.terminalTheme = appliedTheme;
    host.dataset.terminalCursorColor = term.options.theme?.cursor ?? "#5eead4";
    host.dataset.terminalOpacity = String(normalized.backgroundOpacity);
    configureWebglRef.current(
      shouldEnableTerminalWebgl(isBackendAvailable(), navigator.userAgent)
        && normalized.backgroundOpacity === 100,
    );
    const frame = window.requestAnimationFrame(() => fitAndReportRef.current());
    return () => window.cancelAnimationFrame(frame);
  }, [
    active?.profile.id,
    active?.profile.terminal.fontFamily,
    active?.profile.terminal.fontSize,
    active?.profile.terminal.cols,
    active?.profile.connection.kind,
    active?.profile.terminal.scrollback,
    active?.profile.terminal.theme,
    active?.profile.terminal.backgroundOpacity,
    fontSize,
    stateCacheKey,
  ]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !active) return;
    // Native non-passive capture prevents browser zoom and terminal mouse reports.
    const wheel = (event: WheelEvent) => {
      if (!focused || displayModeRef.current === "hex" || event.altKey || event.shiftKey
        || event.ctrlKey === event.metaKey || event.deltaY === 0 || !Number.isFinite(event.deltaY)
        || !(event.target instanceof Element) || !event.target.closest(".terminal-host")
        || modalBlocksTerminalCommand(hostRef.current)) return;
      event.preventDefault();
      event.stopPropagation();
      changeFontSize(event.deltaY < 0 ? "increase" : "decrease");
    };
    canvas.addEventListener("wheel", wheel, { capture: true, passive: false });
    return () => canvas.removeEventListener("wheel", wheel, true);
  }, [sessionId, focused, changeFontSize]);

  useEffect(() => {
    const sessionId = active?.profile.id ?? "";
    if (oneKeyPromptSessionRef.current !== sessionId) {
      oneKeyPromptSessionRef.current = sessionId;
      dismissedOneKeyPromptEventsRef.current.clear();
      setOneKeyCompletionId("");
    }
    applyOneKeyPromptState(sessionId
      ? oneKeyPromptStateFromEvents(events, sessionId)
      : emptyOneKeyPromptDetectionState());
  }, [active?.profile.id, events]);

  useEffect(() => {
    if (!oneKeyCompletionCandidates.length) {
      setOneKeyCompletionId("");
      return;
    }
    setOneKeyCompletionId((current) => (
      oneKeyCompletionCandidates.some((oneKey) => oneKey.id === current)
        ? current
        : oneKeyCompletionCandidates[0].id
    ));
  }, [oneKeyPrompt?.eventId, oneKeyCompletionCandidates]);

  useEffect(() => {
    const requestSearch = () => {
      if (active && focused && !modalBlocksTerminalCommand(hostRef.current)) openSearchRef.current();
    };
    window.addEventListener(TERMINAL_SEARCH_REQUEST_EVENT, requestSearch);
    return () => window.removeEventListener(TERMINAL_SEARCH_REQUEST_EVENT, requestSearch);
  }, [active?.profile.id, focused]);

  useEffect(() => {
    const clearSelectionBehindModal = (event: Event) => {
      const layer = (event as CustomEvent<ModalLayerActivatedDetail>).detail?.layer;
      const host = hostRef.current;
      if (!layer || !host || layer.contains(host)) return;
      termRef.current?.clearSelection();
      localNavigationRef.current = null;
      clearDocumentSelectionWithin(host.closest(".terminal-canvas"));
    };
    window.addEventListener(MODAL_LAYER_ACTIVATED_EVENT, clearSelectionBehindModal);
    return () => window.removeEventListener(MODAL_LAYER_ACTIVATED_EVENT, clearSelectionBehindModal);
  }, []);

  useEffect(() => {
    const requestGotoLine = () => {
      if (active && focused && !modalBlocksTerminalCommand(hostRef.current)) openGotoLineRef.current();
    };
    window.addEventListener(TERMINAL_GOTO_LINE_REQUEST_EVENT, requestGotoLine);
    return () => window.removeEventListener(TERMINAL_GOTO_LINE_REQUEST_EVENT, requestGotoLine);
  }, [active?.profile.id, focused]);

  useEffect(() => {
    const requestFreeInput = (event: Event) => {
      if (!active || !focused || modalBlocksTerminalCommand(hostRef.current)) return;
      const detail = (event as CustomEvent<TerminalFreeInputRequestDetail>).detail;
      if (detail?.terminal && (detail.terminal.viewId !== viewId || detail.terminal.sessionId !== active.profile.id)) return;
      openFreeInputRef.current(typeof detail?.value === "string" ? detail.value : "");
    };
    window.addEventListener(TERMINAL_FREE_INPUT_REQUEST_EVENT, requestFreeInput);
    return () => window.removeEventListener(TERMINAL_FREE_INPUT_REQUEST_EVENT, requestFreeInput);
  }, [active?.profile.id, focused, viewId]);

  useEffect(() => {
    const requestExport = (event: Event) => {
      const detail = (event as CustomEvent<TerminalTextExportRequestDetail>).detail;
      if (!detail || typeof detail.respond !== "function" || !active || !focused || !viewId
        || detail.sessionId !== active.profile.id || detail.viewId !== viewId) return;
      if (modalBlocksTerminalCommand(hostRef.current)) {
        detail.respond({ ok: false, error: t("cannot-export-terminal-text-while-a-modal-dialog-is") });
        return;
      }
      const source = (detail as { source?: unknown }).source;
      if (source !== "buffer" && source !== "selection") {
        detail.respond({ ok: false, error: t("unsupported-terminal-text-export-source") });
        return;
      }
      const term = termRef.current;
      if (!term) {
        detail.respond({ ok: false, error: t("the-terminal-has-not-finished-loading") });
        return;
      }
      const extracted = source === "selection"
        ? extractTerminalSelectionText(term.getSelection())
        : extractTerminalBufferText(term.buffer.active, exportTimestampSnapshotRef.current());
      if (!extracted.ok) {
        detail.respond({
          ok: false,
          error: extracted.reason === "empty"
            ? source === "selection" ? t("the-terminal-has-no-selected-text") : t("the-terminal-buffer-is-empty")
            : extracted.reason === "missing-timestamp"
              ? t("terminal-timestamps-are-not-ready-try-again-shortly")
            : t("terminal-text-exceeds-the-mib-export-limit", [MAX_TERMINAL_EXPORT_BYTES / (1024 * 1024)]),
        });
        return;
      }
      detail.respond({
        ok: true,
        payload: {
          sessionId: active.profile.id,
          viewId,
          source,
          text: extracted.text,
          bytes: extracted.bytes,
          lineCount: extracted.lineCount,
        },
      });
    };
    window.addEventListener(TERMINAL_TEXT_EXPORT_REQUEST_EVENT, requestExport);
    return () => window.removeEventListener(TERMINAL_TEXT_EXPORT_REQUEST_EVENT, requestExport);
  }, [active?.profile.id, focused, viewId]);

  useEffect(() => {
    const requestBufferAction = (event: Event) => {
      const detail = (event as CustomEvent<TerminalBufferActionRequestDetail>).detail;
      if (!detail || typeof detail.respond !== "function" || !active || !focused || !viewId
        || detail.sessionId !== active.profile.id || detail.viewId !== viewId) return;
      if (modalBlocksTerminalCommand(hostRef.current)) {
        detail.respond({ ok: false, error: t("cannot-modify-the-terminal-buffer-while-a-modal-dialog") });
        return;
      }
      const action = (detail as { action?: unknown }).action;
      if (action !== "clear-scrollback" && action !== "clear-screen" && action !== "clear-all") {
        detail.respond({ ok: false, error: t("unsupported-terminal-buffer-action") });
        return;
      }
      const term = termRef.current;
      if (!term) {
        detail.respond({ ok: false, error: t("the-terminal-has-not-finished-loading") });
        return;
      }
      const bufferType = terminalBufferType(term);
      const resolution = resolveTerminalBufferAction(action, bufferType);
      if (!resolution.ok) {
        detail.respond({ ok: false, error: resolution.error });
        return;
      }
      term.write(resolution.sequence, () => {
        if (focusedRef.current) term.focus();
        detail.respond({
          ok: true,
          payload: { sessionId: active.profile.id, viewId, action, bufferType },
        });
      });
    };
    window.addEventListener(TERMINAL_BUFFER_ACTION_REQUEST_EVENT, requestBufferAction);
    return () => window.removeEventListener(TERMINAL_BUFFER_ACTION_REQUEST_EVENT, requestBufferAction);
  }, [active?.profile.id, focused, viewId]);

  useEffect(() => {
    const requestSelection = (event: Event) => {
      const detail = (event as CustomEvent<TerminalSelectionRequestDetail>).detail;
      if (!detail || typeof detail.respond !== "function" || !active || !focused || !viewId
        || detail.sessionId !== active.profile.id || detail.viewId !== viewId) return;
      if (modalBlocksTerminalCommand(hostRef.current)) {
        detail.respond({ ok: false, error: t("cannot-access-the-terminal-selection-while-a-modal-dialog") });
        return;
      }
      const action = (detail as { action?: unknown }).action;
      if (action !== "read" && action !== "copy" && action !== "select-all" && action !== "clear") {
        detail.respond({ ok: false, error: t("unsupported-terminal-selection-command") });
        return;
      }
      const term = termRef.current;
      if (!term) {
        detail.respond({ ok: false, error: t("the-terminal-has-not-finished-loading") });
        return;
      }
      if (action === "read" || action === "copy") {
        const selection = term.getSelection() || null;
        if (action === "copy" && !selection) {
          detail.respond({ ok: false, error: t("the-terminal-has-no-selected-text") });
          return;
        }
        detail.respond({
          ok: true,
          payload: { sessionId: active.profile.id, viewId, action, selection },
        });
        return;
      }
      if (action === "select-all") term.selectAll();
      else term.clearSelection();
      if (focusedRef.current) term.focus();
      detail.respond({
        ok: true,
        payload: { sessionId: active.profile.id, viewId, action, selection: null },
      });
    };
    window.addEventListener(TERMINAL_SELECTION_REQUEST_EVENT, requestSelection);
    return () => window.removeEventListener(TERMINAL_SELECTION_REQUEST_EVENT, requestSelection);
  }, [active?.profile.id, focused, viewId]);

  useEffect(() => {
    terminalInputControllerRef.current?.reset();
    resetCompletionInput();
    commitPrivateInputLine(false);
    clearPrivateInput();
    setFreeInputSource(null);
    setFreeInputValue("");
    setGotoLineContext(null);
    setGotoLineQuery("");
  }, [active?.profile.id, viewId]);

  useEffect(() => () => {
    if (privateInputTimerRef.current !== null) {
      window.clearTimeout(privateInputTimerRef.current);
    }
  }, []);

  useEffect(() => {
    // A pending line belongs to one transport connection, never its reconnect.
    terminalInputControllerRef.current?.reset();
  }, [active?.profile.id, active?.runtime.connectedSince, active?.runtime.status]);

  useEffect(() => {
    const previousMode = previousKeyModeRef.current;
    previousKeyModeRef.current = keyMode;
    keySequenceRef.current = emptyTerminalKeySequenceState();
    const term = termRef.current;
    const host = hostRef.current;
    if (host) {
      host.dataset.terminalKeyMode = keyMode;
      host.dataset.terminalCursorStyle = terminalKeyModeCursorStyle(keyMode);
      host.dataset.terminalMouseReporting = mouseReporting ? "enabled" : "disabled";
    }
    if (term) term.options.cursorStyle = terminalKeyModeCursorStyle(keyMode);

    if (keyMode === "local" || keyMode === "command") {
      resetCompletionInput();
      setFreeInputSource(null);
      if (!(previousMode === "normal" && keyMode === "command")) setFreeInputValue("");
      if (term) {
        localNavigationRef.current = clampLocalNavigationState(term, localNavigationRef.current);
        renderTerminalLocalSelection(term, localNavigationRef.current);
        scheduleTerminalSurfaceFocus();
      }
      return;
    }

    localNavigationRef.current = null;
    term?.clearSelection();
    if (keyMode === "normal") {
      resetCompletionInput();
      searchRef.current?.clearDecorations();
      setSearchOpen(false);
      setSearchResult(null);
      if (previousMode !== "command") setFreeInputValue("");
      setFreeInputSource("normal");
      scheduleTerminalSurfaceFocus();
      return;
    }

    setFreeInputSource(null);
    setFreeInputValue("");
    scheduleTerminalSurfaceFocus();
  }, [active?.profile.id, keyMode, mouseReporting, viewId]);

  useLayoutEffect(() => {
    if (!completionSurfaceOpen) {
      completionAnchorRowRef.current = "";
      return;
    }
    // Position the existing panel before paint. Text/candidate identity is not
    // geometry: keeping it out of these dependencies avoids unmounting the
    // panel, restarting its animation and unshifting the terminal on each edit.
    refreshCompletionAnchorRef.current();
  }, [active?.profile.id, viewId, completionPanelHeight, completionSurfaceOpen]);

  useEffect(() => {
    if (!searchOpen) {
      searchRef.current?.clearDecorations();
      setSearchResult(null);
      setSearchInvalid(false);
      return;
    }
    runTerminalSearch("next", true);
  }, [active?.profile.id, searchCaseSensitive, searchOpen, searchQuery, searchRegex, searchWholeWord, themeId]);

  useEffect(() => {
    if (!searchOpen) return;
    const frame = window.requestAnimationFrame(() => searchInputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [active?.profile.id, searchOpen]);

  useEffect(() => {
    const host = hostRef.current;
    if (host) host.dataset.terminalResizeOwner = focused ? "active" : "inactive";
    if (focused && displayMode !== "hex") {
      // Another view of this session may have resized the shared PTY while this view was inactive.
      lastSizeRef.current = "";
      resizeRetryRef.current = 0;
      scheduleTerminalSurfaceFocus();
      fitAndReportRef.current();
    } else if (!focused) {
      termRef.current?.blur();
      termRef.current?.clearSelection();
      localNavigationRef.current = null;
      clearDocumentSelectionWithin(host?.closest(".terminal-canvas") ?? null);
    }
  }, [active?.profile.id, active?.runtime.connectedSince, active?.runtime.status, displayMode, focused]);

  useEffect(() => {
    if (displayMode !== "hex") refreshTimestampGutterRef.current();
  }, [displayMode]);

  useEffect(() => {
    if (!focused && gotoLineOpen) closeTerminalGotoLine(true, false);
  }, [focused, gotoLineOpen]);

  // Seed history before subscribing to the recent live cache. A delayed poll
  // may hydrate metadata, but must not replay older ANSI behind the live cursor.
  useEffect(() => {
    if (!termRef.current) return;
    const sessionId = active?.profile.id;
    const previousIds = sessionId ? polledEventIdsRef.current.get(sessionId) ?? [] : [];
    for (const event of terminalHistorySuffix(events, previousIds, seenEventsRef.current)) {
      writeEventRef.current(event, false, true);
    }
    if (sessionId) polledEventIdsRef.current.set(sessionId, events.map((event) => event.id));
  }, [events, active?.profile.id, stateCacheKey]);

  useEffect(() => {
    if (!active || !isBackendAvailable()) return;
    let disposed = false;
    let unlisten: (() => void) | null = null;

    void listen<SessionEvent>("portmate-session-event", (event) => {
      if (disposed || event.payload.sessionId !== active.profile.id) return;
      const term = termRef.current;
      if (!term) return;
      writeEventRef.current(event.payload, true);
      applyOneKeyPromptState(reduceOneKeyPromptDetection(
        oneKeyPromptStateRef.current,
        event.payload,
      ));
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
  }, [active?.profile.id]);

  useEffect(() => {
    if (!active || !isBackendAvailable()) return;
    return subscribeTerminalLiveEvents(active.profile.id, (packet, replay) => {
      const writeTerminalLive = writeTerminalLiveRef.current;
      if (writeTerminalLive) writeTerminalLive(packet, replay);
      else {
        deferredTerminalLiveRef.current.push({ packet, replay });
        if (deferredTerminalLiveRef.current.length > 256) {
          deferredTerminalLiveRef.current.splice(0, deferredTerminalLiveRef.current.length - 256);
        }
      }
    });
  }, [active?.profile.id]);

  useEffect(() => {
    if (!active || !isBackendAvailable()) return;
    return subscribeTerminalByteEvents(active.profile.id, (event, replay) => {
      const writeTerminalBytes = writeTerminalBytesRef.current;
      if (writeTerminalBytes) {
        writeTerminalBytes(event, replay);
      } else {
        deferredTerminalBytesRef.current.push({ event, replay });
        if (deferredTerminalBytesRef.current.length > 256) {
          deferredTerminalBytesRef.current.splice(0, deferredTerminalBytesRef.current.length - 256);
        }
      }
    });
  }, [active?.profile.id]);

  return (
    <div
      ref={canvasRef}
      className={`terminal-canvas${active ? " has-terminal-view" : ""}${completionSurfaceOpen ? " completion-open" : ""}`}
      onKeyDownCapture={(event) => {
        if (event.defaultPrevented || !focused || displayMode === "hex" || modalBlocksTerminalCommand(hostRef.current)
          || !(event.target instanceof Element) || !event.target.closest(".terminal-host, .terminal-font-zoom")) return;
        const action = terminalFontZoomShortcut(event.nativeEvent);
        if (!action) return;
        event.preventDefault();
        event.stopPropagation();
        changeFontSize(action);
      }}
      data-terminal-focused={focused ? "true" : "false"}
      data-terminal-session-id={sessionId || undefined}
      data-terminal-view-id={viewId || undefined}
      inert={!focused}
      data-terminal-display-mode={active ? displayMode : undefined}
      data-terminal-private-input={privateInputActive ? "true" : "false"}
      data-completion-placement={completionSurfaceOpen ? "below" : undefined}
      data-completion-cursor-bottom={completionSurfaceOpen ? completionAnchor.cursorBottom : undefined}
      data-completion-shift={completionSurfaceOpen ? completionAnchor.shift : undefined}
      style={{
        "--terminal-gutter-background": terminalTheme(themeId).background,
        "--terminal-gutter-ink": terminalSemanticPalettes[themeId].timestamp,
        "--terminal-background": canvasBackground ?? "#0d1117",
        "--terminal-completion-height": `${completionPanelHeight}px`,
      } as CSSProperties}
    >
      {active ? (
        <>
          <div className="terminal-view-toolbar" role="toolbar" aria-label={t("terminal-display")}>
            <div className="terminal-view-modes" role="group" aria-label={t("terminal-display-mode")}>
              <button type="button" className={displayMode === "text" ? "active" : ""} aria-label={t("text")} aria-pressed={displayMode === "text"} title={t("text-view")} onClick={() => changeTerminalDisplayMode("text")}><AlignLeft size={13} /><span>{t("text")}</span></button>
              <button type="button" className={displayMode === "hex" ? "active" : ""} aria-label="Hex" aria-pressed={displayMode === "hex"} title={t("hex-view")} onClick={() => changeTerminalDisplayMode("hex")}><Binary size={13} /><span>Hex</span></button>
              <button type="button" className={displayMode === "split" ? "active" : ""} aria-label={t("compare")} aria-pressed={displayMode === "split"} title={t("text-and-hex-comparison-view")} onClick={() => changeTerminalDisplayMode("split")}><Columns2 size={13} /><span>{t("compare")}</span></button>
            </div>
            <div className="terminal-font-zoom" role="group" aria-label={t("terminal-font-size")}>
              <button type="button" aria-label={t("decrease-terminal-font-size")} title={t("decrease-font-size-ctrl-cmd")} disabled={displayMode === "hex" || fontSize <= 6} onClick={() => changeFontSize("decrease")}><Minus size={13} /></button>
              <button type="button" aria-label={t("reset-terminal-font-size")} title={t("restore-session-font-size-px-ctrl-cmd-0-zoom", [baseFontSize])} disabled={displayMode === "hex"} onClick={() => changeFontSize("reset")}>{fontSize}</button>
              <button type="button" aria-label={t("increase-terminal-font-size")} title={t("increase-font-size-ctrl-cmd")} disabled={displayMode === "hex" || fontSize >= 72} onClick={() => changeFontSize("increase")}><Plus size={13} /></button>
            </div>
            {(keyMode === "command" || keyMode === "local") ? (
              <button type="button" className="terminal-resume-input" aria-label={t("resume-terminal-input")} title={t("local-browsing-mode-keys-are-not-sent-to-the")} onClick={() => {
                if (!focused || modalBlocksTerminalCommand(hostRef.current)) return;
                keyModeRef.current = "remote";
                onKeyModeChangeRef.current("remote");
                termRef.current?.focus();
              }}>{t("resume-input")}</button>
            ) : null}
            <button
              type="button"
              className={`terminal-private-input${privateInputActive ? " active" : ""}`}
              aria-label={detectedPrivateInput
                ? t("private-input-enabled-automatically")
                : privateInputRetained && !manualPrivateInput ? t("this-line-remains-private")
                : privateInputActive ? t("disable-private-input") : t("enable-private-input")}
              aria-pressed={privateInputActive}
              disabled={detectedPrivateInput || (privateInputRetained && !manualPrivateInput)}
              title={detectedPrivateInput
                ? t("credential-prompt-detected-input-is-protected-sent-only-to")
                : privateInputRetained && !manualPrivateInput
                  ? t("this-line-contains-private-input-and-stays-protected-until")
                : privateInputActive
                  ? t("private-input-enabled-sent-only-to-the-current-session")
                : t("private-input-sent-only-to-the-current-session-and")}
              onClick={toggleManualPrivateInput}
            >
              <Lock size={13} />
              <span>{privateInputActive ? t("private") : t("private-input")}</span>
            </button>
            <TerminalByteToolbar
              sessionId={active.profile.id}
              follow={byteFollow}
              onFollowChange={setByteFollow}
              onClear={() => { setByteSelection(null); setByteFollow(true); }}
            />
          </div>
          <div className={`terminal-workspace mode-${displayMode}`}>
            {serialContextRef.current.enabled && displayMode !== "hex" && timestampBufferType === "normal"
              && (serialColumnSuggestion || serialColumns !== configuredSerialColumns) ? (
              <aside className="terminal-serial-columns-hint" aria-label={t("passive-serial-column-detection")}>
                {serialColumnSuggestion ? <>
                  <span role="status">{t("echo-suggests-columns-current-width-is", [serialColumnSuggestion, serialColumns])}</span>
                  <button type="button" title={t("changes-only-this-view-not-the-device-or-session")} onClick={() => {
                    const term = termRef.current;
                    if (!focusedRef.current || !term || term.buffer.active.type !== "normal"
                      || !serialColumnSuggestion || serialSuggestion?.key !== serialContextRef.current.key
                      || modalBlocksTerminalCommand(hostRef.current)) return;
                    if (serialColumnDetectorRef.current?.observe("", performance.now())?.columns !== serialColumnSuggestion) {
                      serialSuggestionRef.current = null;
                      setSerialSuggestion(null);
                      return;
                    }
                    setSerialColumnsOverride({ key: serialContextRef.current.key, columns: serialColumnSuggestion });
                    term.focus();
                  }}>{t("apply-columns", [serialColumnSuggestion])}</button>
                  <button type="button" aria-label={t("ignore-column-suggestion")} title={t("do-not-suggest-this-width-again-for-this-connection")} onClick={() => {
                    if (!focusedRef.current || modalBlocksTerminalCommand(hostRef.current)) return;
                    setDismissedSerialSuggestion({ key: serialContextRef.current.key, columns: serialColumnSuggestion });
                  }}><X size={12} /></button>
                </> : <span>{t("this-view-uses-columns", [serialColumns])}</span>}
                {serialColumns !== configuredSerialColumns ? <button type="button" title={t("restore-the-session-s-columns", [configuredSerialColumns])} onClick={() => {
                  const term = termRef.current;
                  if (!focusedRef.current || !term || term.buffer.active.type !== "normal"
                    || modalBlocksTerminalCommand(hostRef.current)) return;
                  setDismissedSerialSuggestion({ key: serialContextRef.current.key, columns: serialColumns });
                  setSerialColumnsOverride(null);
                  term.focus();
                }}>{t("restore-configured-columns")}</button> : null}
              </aside>
            ) : null}
            <div className={`terminal-terminal-region${focused && freeInputOpen ? " free-input-open" : ""}`} aria-hidden={displayMode === "hex"} inert={displayMode === "hex"}>
              <TerminalTimestampGutter store={timestampStoreRef.current} transform={completionShiftTransform} />
              <div
                ref={hostRef}
                className={`terminal-host${active.profile.connection.kind === "serial" ? " terminal-host-serial" : ""}`}
                data-terminal-serial-suggested-columns={serialColumnSuggestion ?? undefined}
                data-terminal-serial-configured-columns={serialKeyModeRef.current ? configuredSerialColumns : undefined}
                inert={displayMode === "hex" || freeInputOpen || gotoLineOpen}
                style={{ transform: completionShiftTransform }}
              />
          {focused && freeInputOpen ? (
            <form className={`terminal-free-input${freeInputSubmission.error ? " has-error" : ""}`} aria-label={t("free-input-editor")} aria-busy={freeInputSubmission.busy} onSubmit={(event) => {
              event.preventDefault();
              submitTerminalFreeInput();
            }}>
              <header>
                <strong>{freeInputSource === "normal" ? t("normal-local-editor") : t("free-input")}</strong>
                <span className="terminal-free-input-session" title={active.profile.name}>{active.profile.name}</span>
                <span className="terminal-free-input-counter">
                  {terminalFreeInputCharacterCount(freeInputValue)}/{MAX_TERMINAL_FREE_INPUT_CHARACTERS}
                </span>
                <button type="submit" title={freeInputSubmission.busy ? t("waiting-for-write-acknowledgement") : t("send-free-input")} aria-label={t("send-free-input")} disabled={!freeInputValue || freeInputSubmission.busy}><SendHorizontal size={15} /></button>
                <button type="button" title={t("cancel-free-input")} aria-label={t("cancel-free-input")} disabled={freeInputSubmission.busy} onClick={closeTerminalFreeInput}><X size={15} /></button>
              </header>
              {freeInputSubmission.error ? <div className="utility-error" role="alert">{t("send-failed-draft-retained-check-the-device-before-retrying", [freeInputSubmission.error])}</div> : null}
              <textarea
                ref={freeInputRef}
                aria-label={t("free-input-content")}
                value={freeInputValue}
                disabled={freeInputSubmission.busy}
                wrap="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                onChange={(event) => setFreeInputValue(normalizeTerminalFreeInput(event.target.value))}
                onKeyDown={(event) => {
                  if (freeInputSubmission.isBusy()) { event.preventDefault(); return; }
                  if (event.key === "Escape") {
                    event.preventDefault();
                    event.stopPropagation();
                    if (freeInputSource === "normal") {
                      setFreeInputSource(null);
                      keyModeRef.current = "command";
                      onKeyModeChangeRef.current("command");
                    } else {
                      closeTerminalFreeInput();
                    }
                    return;
                  }
                  if (freeInputSource === "normal" && (event.ctrlKey || event.metaKey) && event.key === "Enter") {
                    event.preventDefault();
                    event.stopPropagation();
                    setFreeInputSource(null);
                    keyModeRef.current = "command";
                    onKeyModeChangeRef.current("command");
                    return;
                  }
                  if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === "x") {
                    const textarea = event.currentTarget;
                    const cut = cutTerminalFreeInputRange(freeInputValue, textarea.selectionStart, textarea.selectionEnd);
                    if (!cut.cutText) return;
                    event.preventDefault();
                    void navigator.clipboard?.writeText(cut.cutText).catch(() => {});
                    setFreeInputValue(cut.value);
                    window.requestAnimationFrame(() => {
                      textarea.focus({ preventScroll: true });
                      textarea.setSelectionRange(cut.caret, cut.caret);
                    });
                    return;
                  }
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    event.stopPropagation();
                    submitTerminalFreeInput();
                  }
                }}
              />
            </form>
          ) : null}
          {focused
            && !freeInputOpen
            && !gotoLineOpen
            && oneKeyPrompt
            && selectedOneKeyCompletion
            && onOneKeyCompletion ? (
              <form className="terminal-one-key-completion" aria-label={t("onekey-terminal-prompt-completion")} onSubmit={(event) => {
                event.preventDefault();
                void submitOneKeyCompletion();
              }}>
                <KeyRound size={15} aria-hidden="true" />
                <span className="terminal-one-key-prompt">
                  <strong>{oneKeyPrompt.field === "username" ? t("username-prompt") : t("password-prompt")}</strong>
                  <small className={oneKeyCompletionError ? "error" : ""} title={localizeDiagnostic(oneKeyCompletionError) || oneKeyPrompt.line}>
                    {localizeDiagnostic(oneKeyCompletionError) || oneKeyPrompt.line}
                  </small>
                </span>
                <select
                  aria-label={t("select-onekey")}
                  value={selectedOneKeyCompletion.id}
                  disabled={oneKeyCompletionBusy}
                  onChange={(event) => setOneKeyCompletionId(event.target.value)}
                >
                  {oneKeyCompletionCandidates.map((oneKey) => (
                    <option key={oneKey.id} value={oneKey.id}>{oneKey.label} · {oneKey.username}</option>
                  ))}
                </select>
                <button className="primary" type="submit" title={t("send-onekey-credentials")} disabled={oneKeyCompletionBusy}>
                  <SendHorizontal size={14} />
                  <span>{oneKeyCompletionBusy ? t("sending") : t("send")}</span>
                </button>
                <button type="button" title={t("ignore-current-prompt")} aria-label={t("ignore-current-onekey-prompt")} disabled={oneKeyCompletionBusy} onClick={dismissOneKeyPrompt}>
                  <X size={14} />
                </button>
              </form>
            ) : null}
          {completionSurfaceOpen ? (
            <div className="terminal-completion-layer">
              <section
                className="terminal-completion"
                aria-label={t("terminal-command-completion")}
                data-preview-mode={completionPreferences.previewMode}
                style={{
                  "--terminal-completion-rows": completionPreferences.listRows,
                  top: `${completionAnchor.top}px`,
                } as CSSProperties}
              >
                {completionPreferences.previewMode === "input" && selectedCompletion ? (
                  <div className="terminal-completion-preview" aria-hidden="true">
                    <code>{completionInput.line}</code><code>{selectedCompletion.appendText}</code>
                  </div>
                ) : null}
                {completionUsageHint ? (
                  <div className="terminal-completion-usage" aria-label={t("command-usage")}>
                    <span>{t("usage-2")}</span>
                    <code title={completionUsageHint.label}>{completionUsageHint.label}</code>
                    <small>{completionUsageHint.detail}</small>
                  </div>
                ) : null}
                {completionCandidates.length ? (
                  <div className="terminal-completion-list" role="listbox" aria-label={t("command-suggestions")}>
                    {completionCandidates.map((suggestion, index) => (
                      <button
                        key={suggestion.id}
                        type="button"
                        role="option"
                        aria-selected={index === activeCompletionIndex}
                        className={index === activeCompletionIndex ? "active" : ""}
                        onMouseDown={(event) => event.preventDefault()}
                        onMouseEnter={() => {
                          completionSelectionRef.current = index;
                          setCompletionSelection(index);
                        }}
                        onClick={() => acceptCompletionRef.current(suggestion)}
                      >
                        <span>{terminalCompletionSourceLabel(suggestion.source)}</span>
                        <code>{suggestion.label}</code>
                        <small>{suggestion.detail}</small>
                      </button>
                    ))}
                  </div>
                ) : null}
              </section>
            </div>
          ) : null}
          {focused && gotoLineContext ? (
            <form className="terminal-goto-line" aria-label={t("go-to-terminal-line")} onSubmit={(event) => {
              event.preventDefault();
              submitTerminalGotoLine();
            }}>
              <ListOrdered size={14} aria-hidden="true" />
              <input
                ref={gotoLineInputRef}
                aria-label={t("terminal-line-number")}
                aria-invalid={gotoLineResolution.kind === "invalid" || gotoLineResolution.kind === "out-of-range"}
                value={gotoLineQuery}
                maxLength={MAX_TERMINAL_GOTO_LINE_QUERY_LENGTH}
                placeholder={t("line-number-or-20-10")}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => previewTerminalGotoLine(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    event.preventDefault();
                    event.stopPropagation();
                    closeTerminalGotoLine(true);
                  }
                }}
              />
              <span
                className={gotoLineResolution.kind === "invalid" || gotoLineResolution.kind === "out-of-range" ? "terminal-goto-line-status invalid" : "terminal-goto-line-status"}
                role="status"
                aria-live="polite"
              >{terminalGotoLineStatus(
                gotoLineResolution,
                gotoLineContext.currentLine,
                gotoLineContext.lineCount,
              )}</span>
              <div className="terminal-goto-line-controls">
                <button type="submit" aria-label={t("confirm-navigation")} title={t("confirm-navigation")} disabled={gotoLineResolution.kind !== "valid"}><CornerDownLeft size={15} /></button>
                <button type="button" aria-label={t("cancel-navigation")} title={t("cancel-navigation")} onClick={() => closeTerminalGotoLine(true)}><X size={15} /></button>
              </div>
            </form>
          ) : null}
          {focused && searchOpen ? (
            <form className="terminal-search-bar" onSubmit={(event) => {
              event.preventDefault();
              runTerminalSearch("next");
            }}>
              <Search size={14} aria-hidden="true" />
              <input
                ref={searchInputRef}
                aria-label={t("terminal-search")}
                value={searchQuery}
                maxLength={MAX_TERMINAL_SEARCH_QUERY_LENGTH}
                placeholder={t("find-in-current-terminal")}
                spellCheck={false}
                onChange={(event) => setSearchQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    event.preventDefault();
                    closeTerminalSearch();
                  } else if (event.key === "Enter" && event.shiftKey) {
                    event.preventDefault();
                    runTerminalSearch("previous");
                  }
                }}
              />
              <span className={searchInvalid ? "terminal-search-status invalid" : "terminal-search-status"} role="status" aria-live="polite">
                {terminalSearchResultLabel(searchQuery, searchResult, searchInvalid)}
              </span>
              <div className="terminal-search-controls">
                <button type="button" className={searchCaseSensitive ? "active" : ""} aria-label={t("case-sensitive")} aria-pressed={searchCaseSensitive} title={t("case-sensitive")} onClick={() => setSearchCaseSensitive((value) => !value)}><CaseSensitive size={15} /></button>
                <button type="button" className={searchWholeWord ? "active" : ""} aria-label={t("whole-words")} aria-pressed={searchWholeWord} title={t("whole-words")} onClick={() => setSearchWholeWord((value) => !value)}><WholeWord size={15} /></button>
                <button type="button" className={searchRegex ? "active" : ""} aria-label={t("regular-expression")} aria-pressed={searchRegex} title={t("regular-expression")} onClick={() => setSearchRegex((value) => !value)}><Regex size={15} /></button>
                <button type="button" aria-label={t("previous-match")} title={t("previous-match")} disabled={!searchQuery} onClick={() => runTerminalSearch("previous")}><ChevronUp size={15} /></button>
                <button type="button" aria-label={t("next-match")} title={t("next-match")} disabled={!searchQuery} onClick={() => runTerminalSearch("next")}><ChevronDown size={15} /></button>
                <button type="button" aria-label={t("close-search")} title={t("close-search")} onClick={closeTerminalSearch}><X size={15} /></button>
              </div>
            </form>
          ) : null}
            </div>
            {displayMode !== "text" ? (
              <TerminalByteInspectorPane
                sessionId={active.profile.id}
                bytesPerRow={displayMode === "split" ? 8 : 16}
                follow={byteFollow}
                selection={byteSelection}
                onFollowChange={setByteFollow}
                onSelectionChange={setByteSelection}
              />
            ) : null}
          </div>
        </>
      ) : (
        <div className="terminal-empty">
          <div className="terminal-empty-card">
            <p>{t("no-session-open")}</p>
            {(onNewSession || onOpenLocalTerminal || onImportSessions) ? (
              <div className="terminal-empty-actions">
                {onNewSession ? <button type="button" className="primary" onClick={onNewSession}>{t("new-session")}</button> : null}
                {onOpenLocalTerminal ? <button type="button" onClick={onOpenLocalTerminal}>{t("local-terminal")}</button> : null}
                {onImportSessions ? <button type="button" onClick={onImportSessions}>{t("import-sessions")}</button> : null}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

function useTerminalByteSnapshot(sessionId: string) {
  const subscribe = useCallback(
    (listener: () => void) => subscribeTerminalBytePresentation(sessionId, listener),
    [sessionId],
  );
  const getSnapshot = useCallback(() => terminalBytePresentationSnapshot(sessionId), [sessionId]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

function TerminalByteToolbar({
  sessionId,
  follow,
  onFollowChange,
  onClear,
}: {
  sessionId: string;
  follow: boolean;
  onFollowChange: (follow: boolean) => void;
  onClear: () => void;
}) {
  useLocale();
  const snapshot = useTerminalByteSnapshot(sessionId);
  const stats = useMemo(() => terminalByteBufferStats(snapshot), [snapshot]);
  return (
    <>
      <span className="terminal-byte-summary" title={t("live-window-frames", [formatBytes(snapshot.capturedBytes), snapshot.frames.length, snapshot.droppedFrames ? t("evicted-frames-suffix", [snapshot.droppedFrames]) : "", stats.omittedBytes ? t("truncated-frame-bytes-suffix", [formatBytes(stats.omittedBytes)]) : ""])}>
        <span className="rx">RX {formatBytes(stats.rxBytes)}</span>
        <span className="tx">TX {formatBytes(stats.txBytes)}</span>
      </span>
      <button type="button" className={follow ? "terminal-byte-tool active" : "terminal-byte-tool"} aria-label={t("follow-latest-bytes")} aria-pressed={follow} title={t("follow-latest-bytes")} disabled={!snapshot.frames.length} onClick={() => onFollowChange(!follow)}><ArrowDownToLine size={13} /></button>
      <button type="button" className="terminal-byte-tool" aria-label={t("clear-live-bytes")} title={t("clear-live-bytes")} disabled={!snapshot.frames.length} onClick={() => { flushTerminalByteEvents(); clearTerminalByteCache(sessionId); onClear(); }}><Trash2 size={13} /></button>
    </>
  );
}

function TerminalByteInspectorPane({
  sessionId,
  bytesPerRow,
  follow,
  selection,
  onFollowChange,
  onSelectionChange,
}: {
  sessionId: string;
  bytesPerRow: number;
  follow: boolean;
  selection: TerminalByteSelection | null;
  onFollowChange: (follow: boolean) => void;
  onSelectionChange: (selection: TerminalByteSelection | null) => void;
}) {
  useLocale();
  const snapshot = useTerminalByteSnapshot(sessionId);
  return (
    <TerminalByteInspector
      snapshot={snapshot}
      bytesPerRow={bytesPerRow}
      follow={follow}
      selection={selection}
      onFollowChange={onFollowChange}
      onSelectionChange={onSelectionChange}
    />
  );
}

type TerminalLocalCommandResult = {
  state: LocalNavigationState;
  copyText?: string;
  search?: "open" | "next" | "previous";
};

function runTerminalLocalCommand(
  term: XTerm,
  current: LocalNavigationState | null,
  command: TerminalLocalCommand,
  requestedCount: number,
): TerminalLocalCommandResult {
  if (current && !current.anchor) {
    const buffer = term.buffer.active;
    current = { ...current, row: terminalLocalNavigationStartRow(
      current.row, buffer.viewportY, term.rows, buffer.baseY + buffer.cursorY,
    ) };
  }
  const state = clampLocalNavigationState(term, current);
  const count = Math.max(1, Math.min(100_000, Math.trunc(requestedCount) || 1));
  const lastRow = Math.max(0, term.buffer.active.length - 1);
  let copyText: string | undefined;
  let search: TerminalLocalCommandResult["search"];

  if (command === "move-left") state.column -= count;
  else if (command === "move-right") state.column += count;
  else if (command === "move-up") state.row -= count;
  else if (command === "move-down") state.row += count;
  else if (command === "line-start") state.column = 0;
  else if (command === "line-end") state.column = terminalBufferLineEnd(term, state.row);
  else if (command === "document-start") {
    state.row = 0;
    state.column = 0;
  } else if (command === "document-end") {
    state.row = lastRow;
    state.column = terminalBufferLineEnd(term, state.row);
  } else if (command === "word-forward" || command === "word-backward" || command === "word-end") {
    const next = moveTerminalWord(term, state, command, count);
    state.row = next.row;
    state.column = next.column;
  } else if (command === "page-up" || command === "page-down") {
    const direction = command === "page-up" ? -1 : 1;
    state.row += direction * term.rows * count;
    term.scrollPages(direction * count);
  } else if (command === "half-page-up" || command === "half-page-down") {
    const direction = command === "half-page-up" ? -1 : 1;
    const lines = Math.max(1, Math.floor(term.rows / 2)) * count;
    state.row += direction * lines;
    term.scrollLines(direction * lines);
  } else if (command === "scroll-line-up" || command === "scroll-line-down") {
    const direction = command === "scroll-line-up" ? -1 : 1;
    state.row += direction * count;
    term.scrollLines(direction * count);
  } else if (command === "toggle-selection") {
    if (state.anchor && !state.lineSelection) state.anchor = null;
    else state.anchor = { row: state.row, column: state.column };
    state.lineSelection = false;
  } else if (command === "toggle-line-selection") {
    if (state.anchor && state.lineSelection) state.anchor = null;
    else state.anchor = { row: state.row, column: 0 };
    state.lineSelection = Boolean(state.anchor);
  } else if (command === "clear-selection") {
    state.anchor = null;
    state.lineSelection = false;
  } else if (command === "yank") {
    copyText = state.anchor
      ? term.getSelection()
      : term.buffer.active.getLine(state.row)?.translateToString(true) ?? "";
    state.anchor = null;
    state.lineSelection = false;
  } else if (command === "open-search") search = "open";
  else if (command === "find-next") search = "next";
  else if (command === "find-previous") search = "previous";

  const clamped = clampLocalNavigationState(term, state);
  renderTerminalLocalSelection(term, clamped);
  return { state: clamped, copyText, search };
}

function clampLocalNavigationState(term: XTerm, current: LocalNavigationState | null): LocalNavigationState {
  const buffer = term.buffer.active;
  const lastRow = Math.max(0, buffer.length - 1);
  const initialRow = Math.min(lastRow, Math.max(0, buffer.baseY + buffer.cursorY));
  const row = Math.min(lastRow, Math.max(0, current?.row ?? initialRow));
  const column = Math.min(terminalBufferLineEnd(term, row), Math.max(0, current?.column ?? buffer.cursorX));
  const anchor = current?.anchor
    ? {
      row: Math.min(lastRow, Math.max(0, current.anchor.row)),
      column: Math.min(term.cols - 1, Math.max(0, current.anchor.column)),
    }
    : null;
  return { row, column, anchor, lineSelection: Boolean(anchor && current?.lineSelection) };
}

function renderTerminalLocalSelection(term: XTerm, state: LocalNavigationState) {
  const viewport = term.buffer.active.viewportY;
  if (state.row < viewport) term.scrollToLine(state.row);
  else if (state.row >= viewport + term.rows) term.scrollToLine(Math.max(0, state.row - term.rows + 1));

  if (!state.anchor) {
    term.select(state.column, state.row, 1);
    return;
  }
  if (state.lineSelection) {
    term.selectLines(Math.min(state.anchor.row, state.row), Math.max(state.anchor.row, state.row));
    return;
  }
  const anchorIndex = state.anchor.row * term.cols + state.anchor.column;
  const cursorIndex = state.row * term.cols + state.column;
  const startIndex = Math.min(anchorIndex, cursorIndex);
  term.select(startIndex % term.cols, Math.floor(startIndex / term.cols), Math.abs(cursorIndex - anchorIndex) + 1);
}

function terminalBufferLineEnd(term: XTerm, row: number): number {
  const text = term.buffer.active.getLine(row)?.translateToString(true) ?? "";
  return Math.min(term.cols - 1, Math.max(0, text.length - 1));
}

function terminalBufferType(term: XTerm): TerminalBufferType {
  return term.buffer.active.type === "alternate" ? "alternate" : "normal";
}

function moveTerminalWord(
  term: XTerm,
  position: LocalNavigationPosition,
  command: "word-forward" | "word-backward" | "word-end",
  count: number,
): LocalNavigationPosition {
  const next = { ...position };
  for (let index = 0; index < count; index += 1) {
    const line = term.buffer.active.getLine(next.row)?.translateToString(true) ?? "";
    if (command === "word-backward") {
      const prefix = line.slice(0, Math.max(0, next.column));
      const match = prefix.match(/\w+\W*$/);
      if (match?.index !== undefined) next.column = match.index;
      else if (next.row > 0) {
        next.row -= 1;
        next.column = terminalBufferLineEnd(term, next.row);
      } else next.column = 0;
      continue;
    }
    const suffix = line.slice(Math.min(line.length, next.column + 1));
    const match = command === "word-end" ? suffix.match(/\w\b/) : suffix.match(/\w+/);
    if (match?.index !== undefined) {
      next.column += match.index + (command === "word-end" ? 1 : 1);
    } else if (next.row < term.buffer.active.length - 1) {
      next.row += 1;
      next.column = command === "word-end" ? terminalBufferLineEnd(term, next.row) : 0;
    } else next.column = terminalBufferLineEnd(term, next.row);
  }
  return next;
}

function writeTerminalEvent(
  term: XTerm,
  event: SessionEvent,
  rawBytes: Uint8Array | undefined,
  onParsed: () => void,
) {
  if (rawBytes) {
    term.write(rawBytes, onParsed);
    return;
  }
  if (!event.text || event.direction === "outbound") {
    onParsed();
    return;
  }
  if (event.direction === "system" || event.stream === "control" || event.stream === "audit") {
    term.writeln(`\x1b[38;5;245m${event.text}\x1b[0m`, onParsed);
    return;
  }
  term.write(event.text, onParsed);
}

function terminalInputLooksSensitive(
  term: XTerm,
  prompt: OneKeyTerminalPrompt | null,
): boolean {
  if (prompt) return true;
  const buffer = term.buffer.active;
  const row = buffer.type === "normal" ? buffer.baseY + buffer.cursorY : buffer.cursorY;
  const line = buffer.getLine(row)?.translateToString(true) ?? "";
  return terminalInputLineLooksSensitive(line);
}

function terminalInputLineLooksSensitive(line: string): boolean {
  return TERMINAL_SENSITIVE_INPUT_PATTERN.test(line);
}

function concatTerminalWriteBytes(frames: readonly Uint8Array[]): Uint8Array {
  if (frames.length === 1) return frames[0];
  const length = frames.reduce((total, frame) => total + frame.byteLength, 0);
  const merged = new Uint8Array(length);
  let offset = 0;
  for (const frame of frames) {
    merged.set(frame, offset);
    offset += frame.byteLength;
  }
  return merged;
}


function modalBlocksTerminalCommand(host: HTMLElement | null): boolean {
  const layer = activeModalLayer();
  return Boolean(layer && (!host || !layer.contains(host)));
}


function clearDocumentSelectionWithin(container: Element | null) {
  if (!container) return;
  const selection = document.getSelection();
  if (!selection?.rangeCount) return;
  if ((selection.anchorNode && container.contains(selection.anchorNode))
    || (selection.focusNode && container.contains(selection.focusNode))) {
    selection.removeAllRanges();
  }
}

function formatTerminalCanvasError(error: unknown): string {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

export default memo(TerminalCanvas, (previous, next) => {
  for (const key of Object.keys({ ...previous, ...next }) as Array<keyof TerminalCanvasProps>) {
    if (key !== "active" && previous[key] !== next[key]) return false;
  }
  const before = previous.active;
  const after = next.active;
  if (!before || !after) return before === after;
  // Output counters/activity are sidebar metadata, not terminal presentation.
  // They change on every status poll even when the connection and input epoch
  // have not changed. Real profile/status/reconnection changes still render.
  return before.profile === after.profile
    && before.runtime.status === after.runtime.status
    && before.runtime.connectedSince === after.runtime.connectedSince;
});
