# Changelog

All notable PortMate changes are recorded here. PortMate is currently in public beta; verify
source builds and release artifacts against the complete release gates maintained in
[RELEASE.md](./RELEASE.md) before production deployment.

## [Unreleased]

## [0.1.19] - 2026-12-16

### Added

- Request system authorization when EasyTier needs a virtual adapter. / EasyTier 创建虚拟网卡时自动请求系统授权。

### Changed

- Guide Windows users through the official Npcap download and interactive installation. / Windows 版通过同一入口引导下载并安装官方 Npcap。
- Reduce long-session memory growth and history-related stalls across the terminal and MCP Bridge. / 降低终端与 MCP Bridge 长时间运行的内存增长及历史卡顿。

### Security

- Stop the managed HTTP sidecar when its PortMate parent exits, including abnormal exits. / PortMate 主进程异常退出时关闭托管的 HTTP 子进程。
- Update `serde_json`, `p521`, `cross-spawn` and Vite to patched releases. / 更新 `serde_json`、`p521`、`cross-spawn` 和 Vite，修复已知安全问题。

### Migration

- Migrate the SQLite Store to schema 5, retaining existing data. / SQLite Store 升级到 schema 5，保留现有数据。
- Terminal scrollback defaults to 20,000 lines. Higher settings are capped at 100,000. / 终端滚屏默认 2 万行，超过 10 万行的设置将按 10 万行处理。

### Fixed

- Keep the MCP Bridge switch in sync between the main window and the Bridge page. / 修复主窗口与 MCP Bridge 页面开关状态不同步。
- Keep focus on the topmost dialog with reduced motion enabled. / 修复开启“减少动态效果”后对话框焦点错位。
- Resolve relative SFTP downloads from the SFTP working directory and report blocked remote path components. / 下载时按 SFTP 工作目录解析相对路径，并指出导致扫描失败的远端路径分量。
- Improve transfer integrity and retry handling for SFTP, SCP, TFTP, XModem and YModem. / 改进 SFTP、SCP、TFTP、XModem 与 YModem 的完整性检查和重试处理。
- Fix nested XModem uploads and preserve the remote shell directory after X/Y/ZModem uploads. / 修复 XModem 嵌套目录上传失败及 X/Y/ZModem 上传改变远端工作目录的问题。

## [0.1.18] - 2026-11-29

### Added

- Check the finished AppImage's ELF symbol requirements and exercise its startup and lifecycle offline. / 检查最终 AppImage 的 ELF 符号版本，并在断网环境下验证启动与退出。

### Changed

- Build official Linux x64 packages on Ubuntu 22.04 LTS. / 在 Ubuntu 22.04 LTS 上构建官方 Linux x64 包。

### Fixed

- Launch the AppImage on Ubuntu 22.04 with glibc 2.35. / 修复 AppImage 在使用 glibc 2.35 的 Ubuntu 22.04 上无法启动的问题。
- Keep SSH GSSAPI/Kerberos available on Ubuntu 22.04 through the bundled libssh. / 通过内置 libssh 在 Ubuntu 22.04 上保留 SSH GSSAPI/Kerberos 认证。

### Security

- Update the desktop SSH Curve25519 dependency to address RUSTSEC-2026-0620. / 更新桌面 SSH 所用的 Curve25519 依赖，修复 RUSTSEC-2026-0620。
- Update the bundled libssh to 0.11.5. / 将内置 libssh 更新至 0.11.5。

### Migration

- Preserve existing sessions, command history and settings on upgrade. / 升级时保留现有会话、历史命令和设置。

## [0.1.17] - 2026-11-25

### Added

- Browse history by session, copy and expand entries, or load a command into the send panel. / 支持按会话浏览历史命令，复制、展开条目，或将命令载入发送面板。

### Changed

- Refresh the app icon, About dialog and send panel. Align their styling with the workspace theme. / 更新应用图标、关于窗口和发送面板，并统一工作区主题样式。

### Fixed

- Keep recalled commands in their intended terminal and prevent delayed results from restoring cleared history. / 历史命令载入指定终端，清空后不会被延迟结果恢复。
- Restore detached terminal and serial analyzer window geometry and report windows that close during startup. / 恢复独立终端和串口分析器的窗口位置与尺寸，并准确报告启动期间关闭的窗口。

### Security

- Continue using the existing signed update channel for supported packages. / 支持应用内更新的安装包继续使用现有签名更新渠道。

### Migration

- Keep existing sessions, history and settings when upgrading. / 升级时保留现有会话、历史命令和设置。

## [0.1.16] - 2026-11-24

### Added

- Customize the interface theme, accent colors, dock style and workspace rail. / 新增界面主题、强调色、停靠样式和工作区侧栏设置。
- Preview terminal themes and colorize unstyled logs, file permissions and HTTP status while preserving device colors. / 实时预览终端主题，为无样式的日志、文件权限与 HTTP 状态上色，保留设备原有颜色。
- Search individual application and session settings. Detached terminals can paste, refresh and export text. / 应用和会话设置可按字段搜索，独立终端支持粘贴、刷新和文本导出。

### Changed

- Keep workspace menus usable in short or narrow windows and improve keyboard navigation. / 改善矮窄窗口中的工作区菜单和键盘导航。
- Reduce libssh typing and Backspace echo latency. Negotiate TFTP transfer windows with compatible peers and reduce progress refresh overhead. / 降低 libssh 输入与退格回显延迟，支持与兼容设备协商 TFTP 传输窗口，并减少进度刷新开销。

### Fixed

- Preserve timestamps on unchanged terminal rows during cursor movement and redraws. Keep Esc input working in full-screen terminal apps. / 光标移动和重绘时保留未改动行的时间戳，全屏终端应用可正常接收 Esc。
- Report SFTP close failures and protect unsaved settings when switching scopes. / 正确报告 SFTP 关闭失败，切换设置范围时保护未保存的修改。

### Security

- Keep destructive confirmations tied to their original target and route paste through safeguards in the selected terminal. / 危险操作确认绑定原目标，粘贴经过目标终端的保护检查。
- Update Rust URL and cookie dependencies and verify MCP compatibility with Rust SDK 3.11 and Ruby SDK 1.11. / 更新 Rust URL 和 Cookie 依赖，验证 MCP 与 Rust SDK 3.11、Ruby SDK 1.11 的兼容性。

### Migration

- Existing session settings, data and updater trust carry forward. / 沿用现有会话设置、数据及应用内更新信任配置。

## [0.1.15] - 2026-11-15

### Added

- Built-in EasyTier networking, with configuration, peers and traffic status. / 内置 EasyTier 组网，支持配置、节点和流量状态。
- Per-session local Shell elevation and remembered Explorer grouping by session type. / 本地 Shell 支持单会话提权，资源管理器支持记忆会话类型分组。

### Changed

- Clearer forwarding directions and explicit SSH authentication/private-key ordering. / 明确端口转发方向及 SSH 认证、私钥顺序。
- Windows no longer bundles Npcap: review its EULA before an official download and interactive installation; load installed DLLs without copying. / Windows 不再捆绑 Npcap：下载前确认其 EULA，交互安装后直接加载本机 DLL，不创建副本。
- Include EasyTier, Wintun and WinDivert license/source notices and upstream attribution. / 补齐 EasyTier、Wintun、WinDivert 许可、源码及上游引用声明。

### Fixed

- Windows background Shell/MCP sessions no longer wait for a frontend cursor-position reply. / Windows 后台 Shell/MCP 会话不再等待前端光标位置应答而卡住。
- Recover MCP desktop IPC after updates, including stalled old Windows loopback ports. / 修复更新后 MCP 桌面 IPC 丢失，以及 Windows 旧端口连接耗尽重试时间。
- Smoother continuous typing, high-volume RX/TX and TUI rendering; safer GPU fallback and correct timestamps. / 优化连续输入、大流量收发与 TUI 流畅度，修复 GPU 回退及时间戳。
- Keep history/log queries off the UI thread and shell completion out of alternate-screen TUIs. / 历史与日志查询移出 UI 线程，备用屏幕 TUI 不再误弹 Shell 补全。

### Security

- Refresh security dependencies and official MCP SDK coverage, including Java 2.2.0; retain the vault format. / 更新安全依赖和官方 MCP SDK 覆盖（含 Java 2.2.0），保持密钥库格式。
- Verify optional Npcap downloads, signatures and publishers before an explicitly confirmed installer launch. / 独立 Npcap 下载须核验完整性、签名和发布者，安装需再次明确确认。

### Migration

- Existing data and updater keys are retained. Windows EasyTier now needs a separate licensed Npcap installation. / 保留现有数据及更新密钥；Windows EasyTier 需单独安装并遵守 Npcap 许可。

## [0.1.14] - 2026-10-21

### Added

- Native CI archives verified Windows/Linux x64 and Apple Silicon portable
  packages, plus the macOS app archive required for signed in-app updates.
  Windows portable packages retain their manual-upgrade identity and receive
  separate native application/sidecar lifecycle checks.
- Local Windows test MSI rebuilds on Linux can reuse a checksum-verified native
  installer layout with the current production application, sidecar and WebView2
  loader. Package contents, hashes and preserved installer resources are verified.
- **Tools → Check for updates** and the About dialog can check the latest stable
  GitHub release, show its notes and offer a confirmed update with download progress.
  Windows MSI/NSIS, Linux AppImage and macOS app updates require a release signature
  bound to the announced version. Download or verification failure leaves sessions running.
- Confirmed updates close sessions, cancel transfers and host scripts, stop managed
  MCP/tunnel processes, flush data and automatically exit/restart for installation.
  Concurrent or expired update requests are rejected; unsupported package types and
  releases without signed metadata offer a manual download path.
- Signed updater builds and platform manifest generation/merging are available for
  future releases, with independent verification against the embedded public key.

### Changed

- Use Tauri 2.12 and updater 2.14 for signed-version checks, installer launch error
  handling, and safer app bundle replacement. Update the matching desktop API/CLI.
- Update Vite to the patched compatible release to address launch-editor advisories.
- Exclude legacy ZIP updater support and remove obsolete RustSec warning entries
  for Unicode crates no longer present in the Tauri dependency graph.

### Fixed

- Create Windows portable ZIPs with the system BSD tar and relative archive
  names so Git/MSYS tar cannot interpret drive letters as remote hosts.
- Allow the isolated SSH GSSAPI runtime test build up to 30 minutes on cold CI
  runners, preserving the existing deadlines for individual compatibility cases.
- Render update release notes as GitHub-flavored Markdown, including headings,
  lists, tables, links and code blocks. Expand notes by default and improve
  scrolling, typography and keyboard access within the update dialog.
- Preserve the signed updater test payload byte for byte during Windows Git
  checkout so automatic CRLF conversion cannot invalidate its signature.

### Security

- Updater packages must pass the embedded public key check and carry the exact
  announced version in the signed trusted comment. Release URLs are bound to the
  selected GitHub repository, tag, architecture and installer kind.
- Release Markdown excludes executable HTML/URLs and opens external links with
  isolated browsing context. Download/verification failures leave sessions running.

### Migration

- Existing profiles, sessions, stores and vault credentials keep the same app-data
  identity. Confirmed updates flush state and stop owned runtimes before installation.
- The signed 0.1.12 updater test MSI is the upgrade baseline for this release.
  Earlier 0.1.13 packages do not include the updater; install this version once
  manually to enable signed in-app updates for subsequent releases.

## [0.1.13] - 2026-10-19

### Added

- TFTP timing regressions separate console setup from DATA/ACK pacing and
  verify that blocked Store checkpoints do not stall data or suppress live
  progress. Browser coverage checks intermediate byte counts and completion.
- MCP HTTP access addresses can now be selected from local IPv4/IPv6 adapters
  or entered with **Custom**. The last adapter/family is remembered across app
  restarts and follows DHCP address changes; unavailable adapters require a new
  selection. Listener scope and running services are preserved.
- An opt-in serial nano diagnostic replays real PTY output through main and
  detached terminal views, including split raw packets. It distinguishes normal
  screen erasure under `linux`/`vt100` from preserved alternate-screen output
  under `xterm-256color`; UART `TERM` setup and history limitations are documented.
- The send panel now offers **None**, **LF**, **CR**, and **CRLF** endings for
  text sends, defaulting to None. The selected suffix is appended once per
  payload without rewriting internal line breaks or the draft. Hex sends stay
  byte-exact; repeated/broadcast sends use the same content and ending snapshot.
  Each option explains its meaning and escape sequence (e.g. CR is carriage
  return, `\r`); the selected option also exposes its full label on hover.

### Changed

- Align npm, Tauri, all six PortMate-owned Cargo packages, lock files, and
  the vcpkg manifest at 0.1.13; update the current README build paths and
  archive this release's accumulated changes.

### Fixed

- MCP Java compatibility includes SDK 2.1.0 for both stdio and HTTP
  transports while retaining existing version coverage.
- MCP Rust compatibility includes SDK 3.6.0 with a locked dependency graph
  for both stdio and HTTP transports.
- MCP Go compatibility includes SDK 1.8.0 with a locked dependency graph
  for both stdio and HTTP transports.
- MCP SDK freshness checks select the newest stable Maven catalog version
  even when its release pointer names a milestone; missing stable coverage
  still fails the audit.
- MCP Ruby compatibility includes SDK 1.8.0 with pinned client dependencies
  for both stdio and HTTP transports.
- MCP Python compatibility covers SDK 2.3.0 with exact POSIX and Windows
  dependency snapshots, including the required Windows-only dependencies.
- Frontend test concurrency reserves half the available CPU capacity and
  remains capped at four workers. Small native runners leave headroom for
  transforms and child processes without changing test isolation or deadlines.
- Native package runtime checks launch from the isolated parent of their
  data directory, allowing Windows legacy migration to replace the target
  without the test process pinning it as its working directory.
- Terminal input cancellation regressions keep their TCP peer alive through
  setup and begin observation after the request timeout and lane release,
  preserving the 30 ms deadline and exact no-write assertion on Windows.
- Windows MSI checks quote the TARGETDIR value using the installer's command
  syntax and pass quoted file paths verbatim. Administrative extraction in
  space-containing directories now completes and produces its installer log.
- Windows package checks construct the exact MSI/NSIS main executable
  reference from Tauri's fixed bundle-type field. Full-file hashes now verify
  each package correctly when Tauri patches the final build for the next bundle.
- Native CI retains Rust dependency caches after failed native checks to
  shorten subsequent verification runs. Workspace outputs stay excluded and
  every test, SDK and package validation still runs.
- Windows package checks bound MSI administrative extraction, retain its
  original installer log with CI diagnostics, and report package lifecycle
  phases. A separate package-step deadline leaves time to upload diagnostics
  when a native check stalls.
- Windows Maven and .NET SDK bootstraps use the operating system's native
  tar instead of Ruby/MSYS2's PATH entry, preserving drive-letter archive
  paths and ZIP support without relaxing checksum or extraction-failure checks.
- Windows NSIS package checks pass install/uninstall directory tails verbatim,
  as required by NSIS, while quoting only the executable path and never using
  a shell. Space-containing audit roots no longer fall back to other locations.
- RPM verification preserves archived file modes even under a restrictive
  host umask, so permission checks inspect the package rather than extraction
  defaults. A separate-process `umask 077` regression covers the real tar step.
- Windows Python SDK checks honor the interpreter selected on PATH instead
  of letting `py -3` override CI's configured Python version. Explicit Python
  overrides remain authoritative, and the launcher is retained as a fallback.
- Python SDK matrices use explicit Windows dependency snapshots, pinning
  Windows-only Colorama and applicable PyWin32 dependencies. Exact installed-package
  equality remains required, with expected/actual snapshots in failure logs.
- Native keyring and Tmux test probes require an opt-in Cargo feature instead
  of being bundled with the application. Test/Clippy runners enable them
  explicitly; all native package checks reject accidental probe payloads.
- Linux package checks extract RPM file entries with `rpm2archive` rather
  than assuming a legacy archive-size tag that rpm-rs does not emit. Converter
  and extraction failures remain fatal; payload, mode and runtime checks stay.
- macOS package checks provide one bounded license acceptance when mounting
  the verified repository-built DMG without a terminal. Read-only mounting,
  checksum/license checks, real packaged lifecycle checks and detach remain.
- Windows keyring denial probes also accept the exact `ERROR_ACCESS_DENIED`
  code returned after a successful normal-user read initializes the RPC binding,
  while retaining both normal-token reads and rejecting unrelated error codes.
- Windows keyring fault probes recognize the exact anonymous-token RPC binding
  rejection as well as explicit storage denial. The credential must be readable
  before impersonation and after restoring the token; missing entries and other
  platform errors still fail, and test credentials are always cleaned up.
- Kotlin SDK fixtures await Ktor client/engine shutdown and finish the root
  coroutine before shutting down shared dispatchers. Bridge processes are
  reaped even when cleanup fails; protocol and cleanup deadlines remain strict.
- Linux desktop CI prebuilds the real dev sidecar and application in the same
  clean environment used at launch. Cold Rust compilation no longer consumes
  the window-startup deadline; rendering, IPC and graceful-exit gates remain.
- Packaged startup-failure checks match the Store's strict regular-file
  rejection and exact isolated path, retaining exit-status, no-IPC and data
  preservation assertions while rejecting panic exits and unrelated errors.
- Native keyring probes reuse the headless native-test build profile and the
  release CRT on Windows, avoiding a redundant GUI build inside the probe's
  compile budget. Real provider access, fault cases and phase deadlines remain.
- Idle SQLite loads and identical snapshot saves preserve Store bytes and
  revisions instead of rebuilding mirrors and updating timestamps. Stale and
  unknown-version rejection, schema/mirror repairs and durable credential
  migration checkpoints still run with their existing safety guarantees.
- Configuring an empty, not-yet-migrated command history no longer increments
  its revision on every startup. Policy validation, deferred legacy migration
  and revision-exhaustion checks for real input remain enforced.
- Direct libssh connections try the remaining resolved addresses after a
  refused IPv6/IPv4 attempt instead of stopping at the first pending socket.
  The original hostname remains the Kerberos service and host-key identity;
  direct, proxy and Jump Host setup share the same overall deadline.
- Sysmon dock keyboard regressions wait for modal focus/inert restoration,
  verify both 16-pixel resize steps and retain hide/reopen persistence checks;
  failures report the actual size, focus and interaction-boundary state.
- Native regression fixtures use a fully qualified local TFTP source, compare
  canonical export directory identities and check platform-specific MCP shell
  syntax, preserving the Windows path and generated-command contracts.
- Log byte references use the same forward-slash relative paths as the shard
  inventory on Windows, restoring exact log reads, serial capture history and
  raw segments in session exports without relaxing path or digest checks.
- Paced-send browser fixtures wait for notice removal and modal inert/focus
  restoration before editing the next draft, retaining exact wire-payload and
  post-write interval assertions rather than accepting stale test input.
- MCP HTTP/desktop IPC reads retain their real absolute deadline when macOS
  rejects `SO_RCVTIMEO`, using bounded nonblocking reads rather than reporting
  an immediate false timeout or falling back to an unbounded blocking read.
- Windows native unit tests activate Common Controls v6 before launch, matching
  the desktop resource manifest. This supplies `TaskDialogIndirect` instead of
  failing in the loader; tests run as the current user without elevation.
- The remote-symlink safety rejections include native diagnostic templates and
  translations for all six UI languages; native-message coverage stays strict.
- Explorer browser regressions wait for the failure notice to close and use
  a real pointer focus before filtering. Tag/address checks require the exact
  query as well as the filtered rows; failures include focus and Vite state.
- Remote symlink moves/renames fail before mutation because hardlink source
  semantics vary by server OS and can dereference the link. Batch preflight
  preserves earlier files; final-link deletion still leaves its target intact.
- Failed Windows native tests retain MSVC import tables and inspect DLL exports
  for loader failures such as `STATUS_ENTRYPOINT_NOT_FOUND`. Diagnostic builds
  reuse the original locked/profile settings and never mask the test failure.
- Libssh proxy/Jump Host teardown tolerates native transport-error paths that
  close a caller-supplied socket. Identity-pinned cleanup prevents an OwnedFd
  abort, double-close or closure of an unrelated recycled descriptor.
- macOS local moves use `RENAME_EXCL`, not `RENAME_SWAP`, preserving atomic
  no-overwrite behavior when the destination does not yet exist. Existing
  file, directory and final-symlink move/rename regressions cover this path.
- CI commands canonicalize their isolated temporary root, so macOS `/var` and
  `/tmp` aliases do not trip the Store's strict no-symlink parent checks during
  upgrade/runtime tests. The application still rejects symlinked Store paths.
- Linux builds support system libssh 0.9.7/0.10 without an unresolved
  `sftp_hardlink` symbol. Safe SFTP commits use the same checked hardlink
  extension on an isolated, deadline-bounded subsystem when that native API is
  absent; modern and bundled libssh retain the direct native path. Existing
  destinations remain protected, with no overwriting-rename or shell fallback.
- Sidecar watchdog diagnostic fixtures allow child startup before testing an
  invalid readiness response. Token redaction, bounded diagnostics and the
  300 ms parent-watchdog deadline retain their explicit assertions.
- Packaged-runtime smoke fixtures acknowledge endpoint observation before
  exiting instead of racing a 100 ms polling window on Windows. Early clean
  exits still fail, and observer errors are checked to terminate the child.
- Command-history budget regressions exercise an oversized backlog and exact
  overflow boundaries directly, retaining newest-entry and incremental queue
  checks without repeatedly rebuilding hundreds of multi-megabyte snapshots.
- Sidecar target regressions use canonical temporary paths and file-URL
  preloads, covering macOS `/var` aliases, Windows drive letters and escaped
  path characters without changing the production build or target assertions.
- Linux Native CI uses the existing SHA-512-pinned Swift archive bootstrap,
  avoiding Swiftly installer verification before its signing keys are imported.
  macOS keeps the pinned setup action and Swift SDK tests still run on both OSes.
- Shell-capable SSH compatibility images include Python 3, matching the safe
  remote directory cleanup contract instead of failing at the first server.
- SSH compatibility cases pin safe SFTP commit support per server. Peers without
  a usable hardlink extension verify fail-closed uploads/copies/renames,
  intact partial data and absent final destinations rather than claiming success.
- Passive serial-column browser checks wait for the hidden xterm input to be
  attached rather than visible, avoiding a setup timeout before the assertions.
  Workspace navigation explicitly confirms discarding the adapter-selected MCP
  draft, and retires earlier mock windows before paced-send checks so their
  broadcasts cannot invalidate the new fixture. Zoom/send failures include state.
  Approval focus waits target the actual Reject button, not matching text in BODY.
- Tmux list formats quote each field and use a printable versioned separator:
  tmux 3.1 sanitizes literal control separators to underscores. Session/window/
  pane parsing now preserves escaped spaces, quotes, backslashes and delimiter
  text; the four-version compatibility probe uses the production format builders.
- Renaming a workspace tab now saves its session name, keeping the Explorer,
  sibling tabs and detached windows synchronized. Session renames clear stale
  aliases from open and closed views; failed saves retain the existing names
  and edit-time Profile checks prevent overwriting concurrent changes.
- Middle-click paste now captures the current connection before reading the
  clipboard, and records commands after write acknowledgement. Native IPC
  validates the captured connection and binds queued writes to it, rejecting
  late clipboard/queue requests.
- Detached windows reset input lanes on reconnect and carry the captured
  connection into native text/binary writes. Stale clipboard reads and queued
  input are rejected without recording successful command history.
- Russh remote chmod sends only permissions, preventing stale file size, owner,
  timestamps and extension attributes from being written back with SETSTAT.
- Local Shell close, setup failure and cancelled/failed writes terminate and reap
  the owned child. Blocking cleanup runs outside the async executor with bounded
  close waits and a retained background reaper for delayed exits.
- Remote batch/drop **Overwrite** is rejected before planning/queueing and shown
  as unavailable for remote targets. Stop, Skip and Rename remain available;
  local-target overwrite remains supported.
- Complete SFTP-download and local-copy resume files now pass the final source
  growth/EOF check before commit, preserving existing targets on size mismatch.
- SCP single-file downloads resolve existing or trailing-slash local directories
  using the requested source filename, rather than the peer's header name.
- YModem rejects out-of-order data blocks even when metadata omits the file size,
  while accepting metadata retransmissions and the previous acknowledged block.
- Sidecar builds pass every explicit target to Cargo, including host targets;
  the Tauri-selected target takes precedence over Cargo's default target, so
  artifact lookup cannot accidentally copy an older sidecar from another layout.
- Pipeline up to eight bounded READ requests on one russh-sftp file handle
  for downloads, verified resume-prefix reads and remote copies. Short replies
  are filled and out-of-order responses reassembled by offset; cancellation
  drains pending reads before closing the handle.
- Trim final read batches to the expected remaining size and use one EOF/growth
  probe, avoiding extra requests for small and empty downloads/remote copies.
- Align upload and remote-copy buffers to negotiated WRITE payload limits to
  avoid tiny tail requests; peers without advertised write limits retain the
  conservative 64 KiB upload buffer. Packet framing and large advertised limits
  are capped before conversion.
- Bound pipelined WRITE acknowledgement waits by the request timeout and
  transport error signal. Failed or cancelled transfers reopen the SFTP
  subsystem on retry instead of reusing a closed cached channel.
- SFTP uploads, downloads and remote copies now use 256 KiB application
  buffers so russh-sftp can fill its existing bounded write window more
  efficiently. Server-advertised packet limits still cap each request.
- Enable TCP_NODELAY before direct libssh connections to avoid delayed-ACK
  stalls during SFTP uploads on low-latency networks.
- Poll libssh terminal channels without blocking the shared SSH session mutex,
  and wait outside the mutex when idle so SFTP uploads and tunnels can proceed.
- Keep live transfer progress, including TFTP, in memory instead of rewriting
  the complete Store every 300 ms. Queue, start, completion, failure and
  cancellation continue to use the existing durable, checked Store writes. After an abrupt process exit,
  live byte counters may lag; resume still verifies the actual partial file.
  This fix (`2f7bbe66`, 2026-10-09) is newer than the original 0.1.12 builds;
  slow Store writes in those older builds can stall every TFTP block.

### Security

- Upgrade the root TypeScript MCP SDK to 1.32.1 and refresh vulnerable npm
  transitive dependencies; add the patched SDK to the locked interoperability
  matrix and align its HTTP/parser dependencies with the audited root lock.
- Replace the vulnerable ZIP 8.x build dependency with ZIP 9.0.5 through a
  provenance-documented local libsodium-sys-stable patch. The native bindings,
  build logic, signed source archive and vulnerability exception are unchanged.
- Replace yanked serialport 4.10.0 with 4.10.1. Refresh exact maintenance-warning
  reviews for the FreeBSD keyring backend and remove withdrawn GTK3 advisories;
  new or changed findings and yanked dependencies continue to fail the gate.

### Migration

- Preserve the existing application data directory and vault credentials when
  upgrading. Startup continues to perform checked legacy migration and reject
  conflicting Store locations; upgrade and rollback gates remain in RELEASE.md.

## [0.1.12] - 2026-10-08

### Added

- Dedicated TypeScript checking for frontend tests and explicit Rust formatting
  checks for external test support files, plus four test-layout regression checks.

### Changed

- Centralized frontend, script and Rust tests, probe binaries, compatibility runners,
  SDK client projects and fixtures under the workspace-root `test/` directory.
  Existing Cargo filters and npm test commands retain their behavior; test TypeScript
  and externally included Rust support code now have dedicated type/format checks.
  Local review reproducers under `tmp/` are excluded from the normal suite.

### Fixed

- Native diagnostic translation coverage no longer stops at the first `cfg(test)`
  hook in a production file. Previously hidden diagnostics now have all six locale
  translations, including credential recovery, terminal queues, libssh and Sysmon.
- Vitest worker concurrency is bounded to keep process/IPC fixture deadlines
  reliable on hosts with many logical CPUs.

### Security

- Local review reproducers remain ignored by Git and outside normal test discovery.
  Existing SSH host-key verification and the opt-in automatic-reconnect bypass
  retain their 0.1.11 behavior; no new trust bypass is enabled by this version.

### Migration

- No persisted Store, Profile, credential, or protocol format changes are required.
  Existing npm test command names are unchanged; direct test-script consumers must
  use the new `test/tooling/` paths instead of the old `scripts/` paths.

## [0.1.11] - 2026-10-07

### Added

- An explicit SSH `none` authentication preset supports devices that accept a
  connection without a password or public key. Host-key verification still applies.
  None-only profiles with a saved username skip password prompts and do not read
  unused password/private-key secrets from a locked vault.
- SSH/Tmux profiles now offer **Ignore fingerprint changes on auto-reconnect**,
  disabled by default. It temporarily accepts changed host keys for previously
  trusted endpoints, including every Jump Host, during automatic reconnect only.
  Saved trusted fingerprints remain unchanged and each bypass records a system event.

### Changed

- Consolidated the module-by-module defect review and post-fix rechecks into this
  patch version, including transport integrity, credential handling, storage,
  MCP lifecycle, UI state, localization, and build reliability improvements.
- Windows GNU portable build documentation now identifies the ZIP output and
  its required co-located executables, WebView2 loader, and license files.

### Fixed

- known_hosts imports now reject bracketed entries with invalid or zero ports instead of silently assigning port 22.
- Secret redaction now consumes complete quoted, comma-containing, and whitespace-containing credential values without leaving their suffixes in events or diagnostics.
- Remote Sysmon now recognizes MSYS2/Git Bash and Cygwin `uname` labels as Windows and reaches the PowerShell collector.
- Linux Sysmon now preserves interface ownership from `getifaddrs` and only uses global kernel address fallbacks when native enumeration has no usable address.
- Sysmon dialogs and the workspace sidebar now hide the last remote sample while an SSH/Tmux session is disconnected or reconnecting.
- MCP HTTP Accept negotiation now honors the most specific media range, including explicit `q=0` exclusions and type wildcards.
- Managed MCP HTTP readiness probes now enforce a cumulative read deadline and check the startup deadline before accepting `Running`.
- MCP approval responses now fail closed when the request has expired, and approval waits use the request's absolute expiry deadline.
- A managed-instance background task stops the MCP HTTP bridge and retires its
  bearer token when the bound grant expires, even with the dialog closed or
  hidden; failed token retirement is retried independently of UI polling.
- Failed log-retention pruning no longer suppresses retries for the full hourly check interval.
- Log shard append now checks the opened file's link count on Unix and Windows,
  and rejects Windows reparse points before writing through an unrelated inode.
- Legacy app-data migration now refuses to delete current-directory entries outside the explicit PortMate/bootstrap allowlist.
- Legacy app-data migration now removes only the explicit bootstrap entry and refuses to remove a current directory that gains new contents during the migration check.
- SQLite stores and locks now use no-follow native opens, retained directory/file
  handles and post-open identity checks instead of trusting a path preflight.
- Local transfer sources and resume files now reject hard links before reading, truncating, or appending shared inodes.
- Remote SCP/SSH-copy and SFTP resume paths now fail closed around unverifiable hard-linked partial files; SFTP recreates an exclusive partial file before restarting a transfer.
- Local transfer sources now bind the opened handle to its original file identity, and completed transfers replace the destination atomically without deleting it first.
- Windows transfer file identity now uses stable Win32 handle queries instead of
  unstable Rust metadata APIs; checked handles are retained across source opens,
  and multiply-linked or reparse-point files are rejected.
- ZModem receives now use the same parent-component and temporary-file protections as other local transfer protocols.
- Local no-overwrite moves now use platform-specific atomic exclusive rename primitives, and fail closed where the platform cannot provide them.
- Remote batch conflict checks now treat only a confirmed missing target as absent; permission, timeout, and transport errors abort planning.
- SCP and remote-copy commands now reject symbolic links in every path component and use no-clobber hard-link commits for completed remote files.
- Remote SCP/copy shell helpers no longer overwrite zsh's `path`/`PATH` or
  assign its read-only `status` variable, restoring transfers with zsh login shells.
- SFTP transfer and file-rename commits now reject symlinked path components and use atomic no-replace hard-link commits for regular files; directory moves fail closed when the server cannot provide that guarantee.
- SFTP remote-copy sources now reject symlinked parent path components before reading, matching the download and destination-path guards.
- SFTP async file reads now reject server data packets larger than the requested buffer instead of panicking on malformed responses.
- Remote file-manager mutations now carry the connection generation observed with the listing and are rejected before a reconnect can retarget the operation.
- Local batch enumeration is bound to directory handles, including Windows
  reparse-point and directory-identity checks. Remote batch enumeration and
  recursive deletion use POSIX descriptor-relative tree operations over SSH
  instead of race-prone path-based SFTP recursion.
- Manual SSH opens now enforce the same profile snapshot used by reconnects, so endpoint and host-key policy edits during a handshake fail before trust data is persisted.
- Multi-hop SSH establishment accepts exact canonical host-key mirror additions
  from successful TOFU hops without weakening endpoint/policy/key-change checks.
- Synchronized input batches now retain each target's terminal epoch and skip queued data after reconnect; delayed clipboard reads also verify the observed connection before injecting text.
- Trigger command output-reader failures now terminate the command process group before returning, preventing background descendants from surviving a failed capture.
- Archive and signed-bundle finalization now use atomic no-replace installs, while overwrite exports preserve and restore the previous payload/checksum pair if either commit step fails.
- MCP UDP tunnel requests now apply one absolute deadline across DNS, bind, connect, send, and receive phases.
- SSH tunnel pipes preserve responses after a TCP/SSH write-half EOF, while
  a full channel close or failure promptly releases the opposite direction.
- MCP resumable-upload quota accounting now removes expired malformed upload directories and never charges invalid metadata as a full 512 MiB upload.
- SSH credential prompts now queue concurrent connection requests instead of silently cancelling the second request; disconnect and profile deletion remove only requests for the affected session.
- Proxy password drafts in session settings are now scoped to the Profile and protocol, so switching protocols preserves the correct draft without leaking it into another Profile.
- Quick commands are now disabled for non-connected sessions and report a connection prompt instead of silently dropping their input.
- Copy-on-select now resets its duplicate guard when the terminal selection is cleared, allowing the same text to be copied again after it changes externally.
- Startup keeps vault-dependent targets pending until Stronghold is unlocked,
  starts credential-free sessions immediately, and consumes each target only once.
- Tmux list parsing now uses a non-printable field separator excluded from valid names, preventing delimiter collisions from truncating names or shifting mutation targets.
- Tmux control watchers now stop and disappear when a session is renamed or removed, preventing a stale session name from orphaning live monitoring.
- Host scripts retain the validated 16 KiB parameter range on Windows Unicode
  process launches; the incorrectly applied ANSI/legacy total environment-block
  limit has been removed.
- Profile Vault private-key rotation now applies the same 1 MiB, NUL, and empty-secret validation as other secret writes before parsing or storing the key.
- Profile, private-key rotation, and OneKey saves now retain newly created secrets when Store persistence cannot be verified, preventing committed references from pointing to deleted credentials.
- Key Manager private-key import now preserves the generated secret when Profile persistence reports an unknown Store commit, preventing the UI cleanup path from deleting a possibly committed credential.
- OneKey sends and SSH logins now carry the observed connection generation through to the backend write, preventing credentials from crossing a reconnect or endpoint change.
- OneKey prompt completion now ignores current, old, and password-change prompts instead of offering the login password for those flows.
- libssh setup, SFTP, and channel blocking workers now retain ownership through timeout or cancellation and are reaped asynchronously instead of being silently detached.
- SSH-agent identity listing and signing now run as cancellable async operations with an independent deadline, so an unresponsive agent cannot leave detached threads behind.
- Native diagnostic templates now cover the file-transfer, Modem, OneKey, and Store-commit messages introduced by the reliability fixes, with Vitest limited to project-owned test roots.
- Native diagnostic catalogs now include the XModem ordering, ZModem cleanup, and SFTP resume-safety messages, keeping new reliability failures localized in every supported language.
- Log search now applies file and total byte budgets to the live reader, stopping safely when shards grow during the search.
- Profile import now invalidates pending file reads before rejecting oversized files or accepting manual edits, so stale content cannot replace the latest source.
- Terminal resize state now updates only after a successful backend request, retries transient failures a bounded number of times, and resubmits after reconnects.
- Local terminal profiles now carry a stable internal tag, so repeated actions and locale changes reuse the same shell session.
- Initial session-list IPC failures now remain visible and retry with a bounded startup timer instead of becoming a silent empty workspace.
- CI command logging now handles log-stream failures without unhandled errors and reaps the wrapped command tree before exiting.
- Sidecar preparation now selects the target-specific Cargo artifact when `CARGO_BUILD_TARGET` explicitly names the host target.
- Desktop builds, AppImage smoke/finalization, and Linux, Windows, and macOS package checks now honor relative and absolute `CARGO_TARGET_DIR` values.
- MCP SDK compatibility checks now resolve bridge binaries and per-SDK workspaces from configured `CARGO_TARGET_DIR` values and explicit `CARGO_BUILD_TARGET` output directories.
- Tmux compatibility checks now locate their Cargo probe under configured target directories and explicit target-triple output paths.
- Tmux browser workflow checks now pin the locale used by their selectors, so compatibility validation is deterministic on non-Chinese hosts.
- Workspace UI regression checks now include the explicit SSH `none` authentication preset in their expected settings matrix.
- macOS native keyring probes now attempt every cleanup step and report cleanup failures without leaving later keychain or temporary-directory cleanup unattempted.
- MCP grant management now preserves an unsaved grant draft when another window removes the grant being edited.
- YModem sends now propagate receiver cancellation and CRC handshake failures before sending more file data.
- Modem upload and download paths now reject trailing directory separators before starting the remote protocol.
- ZModem receive now removes its local partial file when the session is cancelled, times out, or fails before file finalization.
- XModem receives now reject out-of-order blocks instead of acknowledging and finalizing a truncated file.
- YModem receives now refuse to finalize files shorter than the sender's declared size.
- SSH terminal setup now waits for PTY and shell acceptance; tmux attach uses a
  dedicated PTY exec channel instead of typing commands into the foreground app.
- TCP readers stop after local disconnect even when the peer keeps its socket open.
  Shell writes run outside async workers with cancellation/deadlines, and serial
  control operations release the global registry before waiting for device I/O.
- Telnet protocol negotiation no longer waits for long-running user transfers;
  queued text is encoded under the current negotiated mode at send time, and
  oversized subnegotiations are bounded and discarded until their end marker.
- All terminal transports retain fragmented UTF-8 characters across reads. MCP
  screen snapshots now reflect terminal cursor, erase and alternate-screen state,
  exclude outbound/system logs, and reset on reconnect or terminal replacement.
- Restored Telnet CRLF submission for direct terminal input, private login input,
  detached panes, OneKey credentials, and commands after BINARY negotiation.
  Telnet option acknowledgements now settle without negotiation loops, and received
  carriage returns render immediately while NVT padding is filtered across packets.

### Security

- Enabling the reconnect fingerprint option permits server impersonation or
  man-in-the-middle attacks during automatic reconnect. Initial/manual connections,
  host-key scans, and unseen endpoints retain the configured verification policy.
- Closed credential-redaction suffix leaks, strengthened transfer/storage path
  and hard-link checks, and preserved generated secrets after indeterminate Store
  commits. MCP expiry checks and connection-generation fences prevent stale
  authorization or credentials from reaching a replacement connection.

### Migration

- Existing SSH/Tmux profiles and cached sessions default the new
  `reconnectIgnoreHostKeyChanges` preference to `false`.
- This patch requires no manual Store or vault format migration. Legacy app-data
  cleanup now preserves unexpected or concurrently created files.
- Remote SFTP uploads and copies restart an existing partial file through exclusive
  creation because SFTP metadata cannot prove that the partial inode has one link.
  Local downloads and SCP retain their separately verified resume behavior.

### Known Limitations

- Safe remote tree enumeration/deletion requires Python 3 and POSIX `dir_fd`
  primitives on the remote host. SFTP-only peers or unsupported remote operating
  systems fail closed; single-file transfers still use the selected protocol.

- The Linux cross-build produces an unsigned Windows x86-64 portable ZIP.
  Native Windows installation, WebView2 startup, OS-keyring behavior, and signed
  MSI/NSIS release acceptance still require Windows runners.

## [0.1.10] - 2026-09-17

### Changed

- Stronghold unlock controls now provide password visibility, verification progress,
  and focused retry feedback in the key manager and lock screen. Failed create,
  unlock, and password-change attempts retain their drafts for correction.
- Reorganized Session, Terminal, Workspace, and Tools menus by workflow. New
  workspace windows now belong to the Workspace menu; connection actions and
  management tools are grouped separately.
- Session settings use protocol tabs and a searchable navigation tree, with stable
  dialog dimensions and protocol-specific authentication pages. Terminal settings
  use a searchable sidebar with a compact layout on narrow windows.
- Expanded the About page with supported capabilities, profile-isolated trust,
  optional MCP access, maintainer links, and component information, with matching
  translations across all six interface languages.
- HTTP client JSON now defaults its Server ID to `portmate-<client-id>` for the
  selected authorization identity. Explicitly edited names remain unchanged during
  refresh and binding changes; the import name never changes the authorization itself.
- Separated MCP client authorization from HTTP transport management. The Grants page
  owns permissions, session scope, expiration, and revocation; the HTTP page owns the
  explicit client binding, network settings, Token, connection JSON, and managed service.
- HTTP setup now saves the selected binding before generating a missing Token and starting
  the service. Copying connection JSON no longer changes authorization or HTTP settings.
  Removed legacy automatic Client ID adoption: even a single active grant must be selected
  explicitly, and revocation never switches the bridge to another client.

### Added

- Connection credential prompts can unlock an existing Stronghold vault inline.
  Vault status updates keep save controls in sync, and opening the key manager
  no longer cancels the pending connection prompt.
- File manager listings now sort independently by name, type, size, or modification
  time, with directories first and natural filename order. Added detail columns,
  file/selection size summaries, localized timestamps, and readable permissions;
  range selection follows the displayed sort order.
- Added system-language detection, a persistent UI language selector shared by windows,
  English fallback, and Arabic RTL layout. Arabic, Chinese, English, French, Russian, and
  Spanish have matching catalog coverage across controls, advanced settings, host scripts,
  permissions, command help, and registered native diagnostics. Language changes do not remount terminal sessions
  or translate commands, device output, paths, or user-authored content.
- Added presentation-only native diagnostic localization, complete catalog/placeholder
  checks, and translated-label regressions for serial enum values. Error state, protocol
  identifiers, and matching logic remain unchanged; unrecognized diagnostics stay verbatim.
- Added two-step MCP revocation confirmation, including exact Client ID entry, cancellation,
  and protection against duplicate submissions while revocation is pending.
- Command history now captures commands finalized after serial-side line
  editing (cursor movement, backspace, delete and Enter) and successful MCP
  `run_command` submissions. MCP `send_text` records only complete CR/LF-terminated
  lines in the current payload, excluding unfinished fragments and editor controls.
  Desktop and MCP writers share a persisted enabled/limit/retention policy;
  history persistence failures do not turn a successful send into an error.
- Serial terminals passively detect repeated wrapped-line redraws and offer a
  suggested device column width. Applying the suggestion changes only the
  current terminal view and never sends a probe command to the device. Two
  matching Readline-style observations are required; historical replay and
  alternate-screen output are excluded. Hints can be dismissed, applied widths
  can be reverted, and reconnect/profile changes reset detection and adaptation.

### Fixed

- Unified localized Stronghold error presentation across vault operations, credential
  prompts, and screen unlocking, with separate messages for incomplete vault files,
  existing vault state, and master-password verification failures.
- Localized Tools menu identifiers and restored the Session reconnect action.
  Removed shortcut hints without matching bindings, corrected the Find shortcut,
  and disabled selection-only export and synchronized input when unavailable.
- Desktop and backend OneKey prompt detection now retain the same last 160
  Unicode characters of a prompt line, avoiding inconsistent identity validation
  for long interactive SSH prompts.
- Modem path-ready upload destinations remain device paths instead of being
  expanded under the profile's local transfer directory. Transfer hints preserve
  the literal `remote:` prefix in every language.
- Internal workspace tab and panel dragging now uses pointer gestures so it works
  alongside Windows native file drops. Fixed hidden-panel insertion positions,
  RTL dock ordering, cancellation cleanup, and viewport-limited resize keyboard
  dead zones; real mouse regressions cover docking, grouping, and splitting.
- SFTP local target validation no longer probes incomplete Windows drive prefixes
  such as `\\?\F:` while traversing a full path. Root and ancestor link checks
  remain in place, including junction protection. File-manager parent navigation
  and renaming preserve drive/UNC share roots and remote POSIX filename separators.
- File mutations and transfers now target the successfully loaded directory, not
  an unsubmitted address draft. Failed listings clear stale selection and disable
  mutations; reconnects reject old directory results, and refreshes retain address
  drafts. Permission editing rejects partially valid octal values.
- Free-input editors in main and detached windows wait for transport acknowledgement,
  retain drafts on failure, prevent duplicate submissions, and only record successful
  submissions in command history. Their shared submission lifecycle cancels queued
  work and ignores stale results when the view or connection changes. Background
  terminal typing and paste cannot interfere with an in-flight editor submission.
- MCP HTTP copy actions read current access details; save, token rotation, and managed
  startup check the expected configuration before side effects, preventing stale
  windows from overwriting another binding or operating on the wrong client.
- Queued transfers can be cancelled individually or together with running transfers.
  Script deletion or refresh selecting another script clears the previous parameters
  and result. Delayed sysmon responses no longer replace newer samples.
- Transfer queue commits now recheck that the Profile still exists, so a session
  deletion racing with a transfer start cannot leave an orphan queued task.
- Asynchronously initialized detached terminals correctly publish their ready state
  in development without assuming a second Strict Mode initialization.
- Detached native windows no longer replace live backend session state with another
  window's stale or invalid browser cache, avoiding unintended terminal recreation.
- Removed repeated full-history scans from terminal timestamp insertion, lookup,
  redraw cleanup, and restoration. A sparse ordered index preserves timestamps
  and follows xterm marker movement without reducing retained terminal output.
- Prevented quadratic deduplication when more than 4,000 terminal events are pending.
  Synchronously completed events now drain iteratively in bounded bursts, avoiding
  stack overflow that could leave subsequent terminal input/output stuck.
- HTTP MCP requests load the current Store once per envelope instead of twice;
  recent log metadata updates search from the newest event rather than the oldest.
- Added 100,000-timestamp and 30,000-pending-event complexity regressions, plus a
  long-session browser check with 20,000 restored rows, continued output, prompt
  redraw, export, and a synchronous event backlog.
- Centralized command submission recording with explicit input sources. Completion
  only maintains suggestions, so Enter no longer records the same command twice.
- Middle-click paste now uses xterm's normal input path, including newline conversion,
  private-input checks and bracketed paste (which waits for a real Enter).
- Command-line tracking recognizes actual Delete CSI, fragmented CSI/SS3 sequences
  and non-BMP characters, and resets on connection replacement.
- Added browser regressions for removing revoked or missing script clients and
  saving the cleaned allowlist; removal controls now have explicit accessible names.
- HTTP binding, Token generation, and managed startup now require an active grant.
  Rebinding invalidates the old Token; revoking the bound identity stops the managed bridge
  and clears its Token. Cleanup failures are reported without restoring revoked permissions.
- Preserved unsaved HTTP drafts on failed saves, ignored stale runtime polls after mutations,
  and kept the authorization footer from obscuring the final instructions.

### Security

- Remote mutation checks also reject Windows-style backslash-separated `..`
  components. MCP content uploads reject local-only destinations before accepting
  chunks or reserving upload quota, using shared transfer endpoint classification.
- HTTP management checks the expected binding and network configuration under the runtime
  lock before token or process changes. Stale windows cannot silently act on another client.

### Migration

- No new Store format migration is introduced in 0.1.10. HTTP Bridge setup requires an
  explicitly selected active client; a missing or revoked binding must be replaced manually.
- UI routing and preference values use English identifiers or numbers, independent of
  display language. Completion preferences use numeric character/row counts and
  `none` / `input` / `top`; old translated preference values are not migrated.
- Profile-transfer JSON now uses version 2 with structured English warning codes and
  unchanged user labels. Version 1 transfer documents are not accepted; export them again
  from the updated application. This does not change the native Store format.

## [0.1.9] - 2026-09-09

### Changed

- Added per-view terminal font zoom controls, Ctrl/Cmd + plus/minus/0 and
  Ctrl/Cmd + wheel shortcuts, with persisted view sizes and profile-default reset.
  Detached terminals now report their resized character grid to the connection.
- Replaced terminal custom scripts with host-executed Python 3 and platform Shell skills
  (Unix sh / Windows PowerShell 7), with per-client exposure, typed JSON parameters,
  dynamic MCP tools, bounded execution and captured results. Breaking change:
  old terminal scripts are neither loaded nor migrated.
- Updated the verified toolchain and dependency baselines: Node.js 24.20.0 with npm 12.0.2,
  Rust 1.98.1, Tauri 2.11.x, React 19.2.8, Vite 8.2.2, Vitest 5.0.0, and compatible
  Rust ecosystem releases including base64 0.23, sha2 0.11, Argon2 0.6, libloading 0.9,
  Russh 0.63, rusqlite 0.40, zmodem2 0.7 and the vendored libssh wrapper's bitflags 2 /
  thiserror 2. Digest formatting and KDF regression vectors preserve existing stored data;
  ZModem uses the poll/submit API and unsupported SSH host certificates fail closed.
- Extended MCP compatibility coverage to Rust SDK 3.2.0, Ruby SDK 1.5.0 and Java SDK 2.0.1;
  updated the checksum-verified Maven distribution to 3.9.16 while retaining older SDK fixtures.
- Added a main-window MCP Bridge shortcut to start the saved HTTP service, show its
  runtime state, and open HTTP management when already running or startup fails.
  The shortcut does not generate tokens or change client grants.
- Extended the official Python MCP SDK matrix to 2.1.1 with a committed dependency snapshot,
  retaining the older SDK coverage and both stdio and Streamable HTTP checks.
- Desktop terminal input now uses a bounded, sequence-ordered IPC pipeline instead of waiting
  for a complete IPC round trip per keystroke. Stream bindings reject input from replaced
  connections, while acknowledged sends and binary mouse frames retain ordering barriers.
- Repeated backspace and line-editing operations defer completion UI refreshes while updating
  the tracked input immediately; submissions and navigation still refresh without a delay.
- Command completion keeps its panel mounted across text and candidate updates. Only panel-size,
  cursor-row, and terminal-size changes recalculate its placement, avoiding repeated entrance
  animations and terminal/timestamp shifts while preserving below-cursor suggestions.

### Fixed

- Fixed serial terminal wrapped-line erase corruption by preserving the
  configured serial column width across pane resize and font zoom.
- Reduced Windows serial input stalls by avoiding empty synchronous reads on
  cloned COM handles.
- Windows serial readers now read only bytes already queued and wait outside
  the synchronous driver while idle, avoiding an empty 100 ms read delaying
  keyboard writes through a cloned handle. Received CR/LF bytes remain intact.
- Serial terminals retain their configured column count across window resize,
  pane changes and font zoom. Narrow views scroll horizontally; viewport resize
  no longer overwrites serial geometry. This prevents wrapped-input erase
  sequences from moving into earlier output when the device uses that width.
- Serial Insert mode now sends Escape to the device instead of silently entering
  local Normal mode and swallowing Linux login input. Shift+Escape explicitly
  enters Normal; a visible resume-input action exits it. Local navigation rebases
  stale off-screen positions after incoming boot output, preventing Enter from
  jumping back to early log rows. Main and detached windows share this behavior.
- Repeated sender batches wait the full configured interval after transport acknowledgement,
  without blocking synchronized keyboard input between batches. Text and Hex share cancellable
  per-session queues and window-owned jobs pinned to their original connections. Stops cancel
  queued writes; disconnects and closed windows retire jobs without replaying them after reconnect.
  Open-pane targets are deduplicated and invalid/odd-length Hex input is rejected instead of rewritten.
- Custom script editing now rejects oversized/NUL-containing bodies without silently
  truncating or rewriting commands. Confirmed refresh can recover from concurrent-save
  conflicts while cancelled refresh preserves drafts, and initial load errors stay visible.
- Custom script version timestamps advance even when the system clock repeats or moves
  backwards, preserving stale-save/delete detection and execution version checks.
- `send_key` preserves literal character case and symbols and correctly sends Ctrl+_ (0x1F).
  Named key aliases remain case-insensitive; repeated Ctrl prefixes and arbitrary escape payloads
  are rejected consistently by the desktop and MCP input path.
- MCP Bridge now reapplies the requested recent-log limit after filtering desktop IPC responses,
  preventing an oversized or stale IPC result from bypassing the documented 1-1000 bound.
- Transfer retry now fails closed for queued, running, and completed tasks; only failed or cancelled
  tasks can be retried, matching the desktop UI and MCP contract.
- Destroyed windows release their pending input-stream buffers and staged SSH credentials without
  closing shared sessions or invalidating another window's input stream. Cancelled close requests
  do not discard this state.
- Application initialization failures now report their diagnostic and exit with status 1 inside
  Tauri's setup callback, avoiding Tauri's panic-on-setup-error path. Package smoke checks cover
  unreadable Stores after preflight as well as legacy-directory conflicts.
- Resuming a private free-input draft from goto-line preserves its protection, including privacy
  enabled while the draft was hidden. Mode switches retain drafts; explicit cancellation clears
  them, allowing the next editor to begin a fresh input boundary.
- Official MCP SDK compatibility checks now use isolated temporary Stores with explicit read-only
  grants instead of assuming unconfigured clients may read session resources. TypeScript stdio/HTTP
  checks additionally verify denied access before granting and after revocation.
- MCP log search now filters authorized sessions before applying the result limit, so activity in
  unrelated sessions cannot hide matching authorized logs. Recent-log reads clone only the returned
  events instead of copying a session's entire retained history.
- Tab and clicked completion candidates now resolve their suffix against the live input line,
  preventing duplicate characters when the preview is still waiting for a deferred refresh.
  Stale candidates no longer intercept native Tab, and keyboard selection keeps its rendered row.

### Security

- Updated `fast-uri` and `qs` in the root npm lock and pinned TypeScript SDK fixtures without
  changing the SDK matrix versions. Regression checks keep those parser versions aligned.
- Updated compatible Rust crypto dependencies (`aes`, `chacha20`, `der`, and `wnaf`) to non-yanked
  patch releases and removed the obsolete AES audit exception. The existing RSA mitigation and
  exact-match RustSec review policy remain in place.
- An explicit non-default MCP Client ID is no longer replaced by the desktop-selected identity
  when its grant is missing, expired, or revoked. Such requests now fail closed instead of borrowing
  another client's permissions; legacy default identity migration remains available.
- Private terminal input is excluded from command completion and command history, including free-input
  editor submissions. Once a line contains private input, turning off the toggle or losing automatic
  prompt detection no longer makes its remaining bytes public; submission, cancellation, or clearing
  the line releases that protection. The UI indicates when protection is retained for the current line.

## [0.1.8] - 2026-09-05

### Added

- Added regression coverage for shifted history windows, cached terminal restoration, partial
  control sequences, screen redraws, and timestamp alignment.

### Changed

- New Serial session setup now refreshes the host's available serial devices automatically when
  entering Serial and provides an explicit refresh control in both quick and advanced settings.
- Batched interactive input through microtasks and limited timestamp lookups to the visible range,
  reducing scheduling and scrollback work during rapid typing.
- Moved periodic stream checkpoints, idle flushes, and final persistence off transport readers.
  Live output can continue while the Store is busy.

### Fixed

- Prevented old polled logs and their cursor-control sequences from being replayed behind the live
  prompt after the event-ID cache rolls over or a terminal view is restored.
- Kept timestamps attached to redrawn content, preserved unchanged prompt times during typing,
  and stopped displaying misleading time labels on empty rows.
- Deferred terminal resizing until cached screen restoration finishes and kept Enter at the live
  output position without taking over subsequent manual scrolling.
- Converted saved serial script lines into actual device command submissions, including the final
  line, instead of sending newline-free text that remains at the prompt.

### Security

- Retained session-generation checks, bounded queues, secret redaction, and ordered audit
  persistence while optimizing the terminal data path. No MCP grant scope was broadened.

### Migration

- No Store schema migration is required from 0.1.7. Existing profiles, grants, scripts, logs,
  encrypted credential references, and workspace settings load in place.

### Known Limitations

- Browser fixtures and loopback tests do not replace physical serial-device or native Windows and
  macOS verification. Driver, network, and device echo latency can still affect interaction.
- This source version does not imply that a new signed or native-tested binary has been published.

## [0.1.7] - 2026-09-02

### Added

- Added an always-visible Stronghold status control and an explicit creation flow with password
  confirmation, so a new credential vault is easy to find and initialize.

### Changed

- Unlocking Stronghold now only opens an existing vault; initialization is a separate explicit
  operation and cannot happen accidentally while attempting to unlock.

- Reorganized the top-level Tools menu into connection, automation, and management sections with
  keyboard navigation and focus restoration, while preserving the existing command entry points.
- Added an always-visible MCP Bridge status summary and clearer authorization, listener, client,
  and service-process sections without changing the existing grant, HTTP, and audit workflows.
- Sender-panel atomic writes now acknowledge completion from the native per-session transport queue;
  configured repeat intervals are measured against actual writes while printable keyboard input keeps
  its asynchronous coalescing path.

### Fixed

- Locked or still-loading Stronghold state no longer offers unusable credential persistence in the
  SSH prompt. One-time connections remain available, with a direct route to Stronghold setup.

### Security

- Stronghold initialization remains local and master passwords are neither stored in SQLite nor
  exposed to MCP clients, logs, or release metadata.

### Migration

- No Store schema migration is required from 0.1.6. Existing sessions, credential references,
  grants, terminal history, transfers, scripts, host keys, and workspace state load in place.

### Known Limitations

- The Windows GNU portable archive is unsigned cross-build evidence and does not replace native
  Windows MSVC, WebView2, Credential Manager, MSI/NSIS, Authenticode, or clean-machine tests.

## [0.1.6] - 2026-08-27

### Added

- Added regression coverage for low-latency terminal output, batched byte-cache updates,
  and cross-window input/rendering behavior.

### Changed

- Reduced the cross-channel terminal event grace period from 250 ms to 32 ms now that canonical
  live packets are emitted first.
- Batched Hex/byte inspector cache commits and replaced repeated bounded-frame scans with indexed
  duplicate checks, keeping high-rate serial output off the interactive rendering path.

### Fixed

- Unified MCP HTTP sidecar Client ID resolution with saved grants. Legacy
  portmate-local configurations now adopt a single active grant automatically;
  explicit non-default IDs remain fail-closed when unauthorized, and standalone
  MCP sidecars refresh the same identity after Store changes.

- Stopped draining the physical serial driver after every interactive write, moved blocking serial
  writes off async runtime workers, and tracked them through session shutdown so XOFF, CTS stalls,
  USB driver faults, and login bursts cannot freeze the input queue or retain a Windows COM handle.

### Security

- Kept terminal live delivery and input ordering unchanged while bounding deferred byte-cache
  memory and retaining per-session duplicate and runtime-generation checks.

### Migration

- No Store schema migration is required from 0.1.5. Existing sessions, credentials, grants,
  terminal history, transfers, scripts, host keys, and workspace state load in place.

### Known Limitations

- The Windows GNU portable archive is unsigned cross-build evidence and does not replace native
  Windows MSVC, WebView2, Credential Manager, MSI/NSIS, Authenticode, or clean-machine tests.
- Physical serial drivers and remote endpoints can still add device or network latency that
  automated browser and loopback tests cannot reproduce completely.

## [0.1.5] - 2026-08-24

### Added

- Added regression coverage for Store-lock contention, exact printable/control-key ordering,
  detached-terminal input routing, prepared event identity, and delayed history ordering.

### Changed

- Unified printable keys, control keys, Enter, and paste requests under one bounded per-session
  native input queue with explicit coalescing barriers, and moved detached terminals onto the same
  frontend input pump as the main workspace.
- Coalesced short bursts of deferred desktop-input audit events before Store persistence, reducing
  per-character snapshot and log writes without moving persistence back onto the transport path.
- Moved inbound event recording, log shards, and trigger evaluation onto ordered per-session
  workers that drain ready bursts together, keeping SSH, serial, shell, TCP, and Telnet readers
  available while storage is busy.
- Routed live terminal bytes through one window-level listener, replayed the bounded pre-mount
  cache, and merged adjacent frames before handing them to xterm so split panes do not multiply
  native event work or serialize every transport read behind a separate parser callback.
- Reused the lazily loaded xterm WebGL module across terminal instances while retaining the DOM
  fallback for transparent terminals, Linux WebKitGTK, context loss, and incompatible GPU drivers.

### Fixed

- Published inbound transport bytes before event persistence and moved subsequent Store work out of
  transport readers, so remote echo and command output continue while audit or storage locks are busy.
- Removed persisted Store lookups from queued SSH, serial, shell, TCP, and Telnet keystroke
  enqueueing while retaining runtime-generation revalidation immediately before each write.
- Kept delayed inbound persistence in chronological event order when a later system or outbound
  event acquires the Store first, without regressing the session's last-activity timestamp.
- Preserved transport order when raw-byte and persisted text events arrive on different Tauri
  channels, preventing a new command prompt from rendering ahead of the preceding command output.
- Kept split UTF-8 and control-sequence bytes intact on the raw xterm path, validated live byte
  payloads before rendering, and stopped truncated frames from masquerading as complete output.
- Published Telnet application bytes after negotiation filtering, including bytes released when
  the negotiator finishes, instead of exposing protocol negotiation bytes or omitting the tail.

### Security

- Retained bounded per-session queues, runtime-generation revalidation, secret redaction, and
  ordered desktop audit persistence while moving terminal I/O off the shared Store lock.

### Migration

- No Store schema migration is required from 0.1.4. Existing sessions, credentials, grants,
  terminal history, transfers, scripts, host keys, and workspace state load in place.

### Known Limitations

- The Windows GNU portable archive remains unsigned cross-build evidence and does not replace
  native Windows MSVC, WebView2, Credential Manager, MSI/NSIS, Authenticode, or clean-machine tests.
- Physical serial devices and remote SSH/Telnet endpoints can add driver, network, or device echo
  latency that automated loopback and browser compatibility matrices cannot reproduce completely.

## [0.1.4] - 2026-08-24

### Added

- Added a PortMate local Shell session and the scoped run_local_command MCP tool without allowing
  MCP clients to choose an arbitrary host program, argument vector, or working directory.
- Added bounded UDP datagram request/response exchanges through client-owned PortMate-host routes,
  together with a complete Chinese MCP API reference for all tools, resources, prompts, scopes,
  parameters, transport modes, and removed legacy names.
- Added selective deletion of MCP audit history through the desktop authorization interface.
- Added semantic colors for unstyled terminal output, including status, severity, addresses, paths,
  values, and quoted strings, while preserving application-provided ANSI and TrueColor output.

### Changed

- Reworked terminal input into one session-level bridge path with bounded fast sends, explicit
  ordering boundaries for control sequences, and deferred persistence outside the transport hot
  path.
- Batched terminal byte notifications and isolated terminal rendering from unrelated workspace,
  transfer, and log updates to reduce interaction latency under sustained input and output.
- Cached semantic decorations per logical terminal line and avoided per-keystroke full-screen
  timestamp snapshots so unchanged output no longer rebuilds the visible terminal surface.
- Consolidated MCP transfer and host-route operations under start_transfer and the tunnel lifecycle,
  while retaining structured inline and resumable content sources.

### Fixed

- Released serial device handles before reconnect and serialized modem/TFTP command writes so a
  disconnected or bursty device does not leave the Windows COM port inaccessible or lose setup
  characters.
- Added U-Boot LWIP-compatible TFTP high-port commands, automatic port 69 fallback, and a structured
  destination contract that keeps deviceIp and other TFTP options at the correct boundary.
- Removed redundant per-keystroke serial capture refreshes and fixed several frontend/backend input
  queues that made interactive typing feel delayed.
- Reduced queued desktop input acknowledgements to a null result, removed a wire-byte clone, and
  retained one cancellable in-flight IPC boundary so rapid input merges without surviving session
  disconnect or deletion.

### Security

- Bounded terminal input and byte-event memory, UDP datagrams, TCP tunnel exchanges, MCP request
  bodies, and host-route targets while preserving per-client ownership, route rules, approval,
  commit-time revalidation, and audit records.
- Kept terminal input persistence asynchronous without weakening secret redaction or the ordered
  audit boundary for MCP and desktop writes.

### Migration

- No Store schema migration is required from 0.1.3. Existing sessions, grants, audit history,
  scripts, transfers, host keys, and encrypted credential references load in place.
- Preserve a backup of the application-data directory before upgrading and test rollback only on a
  copy of the Store, as required by RELEASE.md.

### Known Limitations

- The Windows GNU portable archive is unsigned cross-build evidence; it does not replace native
  Windows MSVC, WebView2, Credential Manager, MSI/NSIS, Authenticode, or clean-machine validation.
- Persistent UDP associations, SOCKS5 UDP ASSOCIATE, multicast, broadcast, DTLS, and QUIC session
  management are not implemented; udp_request carries one bounded datagram exchange.
- Physical serial hardware, U-Boot variants, real network routes, GSSAPI/Active Directory, and the
  complete native Windows/macOS compatibility matrix still require external validation.

## [0.1.3] - 2026-08-21

### Changed

- Removed the hard-coded 150-second ceiling from automatic TFTP transfers while retaining
  caller-configured operation deadlines.
- Stabilized terminal rendering and polling updates so interactive output remains responsive during
  long-running sessions and transfers.

### Fixed

- Preserved configured TFTP timeouts end to end instead of silently replacing them with a fixed
  upper bound.
- Reduced unnecessary terminal and workspace update churn that could delay visible input/output.

### Added

- Added the `tunnel_request` MCP tool, a bounded request/response data plane that sends raw bytes
  through an existing client-owned PortMate-host route from the desktop host and returns the
  response as standard Base64. Agents running in containers or on separate machines can now reach
  the route target without ever connecting to a listener bound on the desktop host. Fixed local
  routes use their configured target; dynamic SOCKS5 routes take `targetHost`/`targetPort` and
  enforce the route `routeRules`. Payloads and responses are bounded, reads honor a configurable
  timeout and optional write half-close, and each call is a `tunnel`-scope write with per-client
  ownership, approval, and audit coverage.

## [0.1.2] - 2026-08-17

### Added

- Added saved custom scripts with explicit desktop review, per-session targeting, version-bound
  execution, and an MCP capability that exposes only enabled scripts permitted by the grant.
- Added MCP host-route proxy capabilities so authorized clients can open, inspect, and close TCP
  routes reachable from the PortMate host without receiving desktop credentials.
- Added one-click CC Switch JSON for existing grants, including the reusable token already owned by
  that grant, and retained configurable remote HTTP listener settings.

### Changed

- Direct MCP content upload now supports larger resumable payloads and feeds the normal transfer
  pipeline, so remote load operations no longer require a source path on the desktop host.
- Terminal interaction keeps the active output anchored when Enter is pressed instead of moving the
  viewport to the oldest scrollback row.
- Native Rust test jobs now compile the backend with a mock runtime and without the desktop Wry
  feature, while production desktop builds retain the full Tauri/WebView runtime.

### Fixed

- Fixed existing MCP authorization tokens being unavailable for reuse in generated CC Switch
  configuration and made the complete configuration visible for previously created grants.
- Fixed transient libssh deadline tests by using an explicitly shared test cipher and preserving one
  total timeout across setup and authentication stages.
- Fixed packaged macOS conflict checks aborting inside AppKit by validating and migrating native
  smoke-test data directories before Tauri initializes the application runtime.
- Fixed Windows CI backend tests loading desktop-only runtime dependencies and failing before the
  Rust test harness with `STATUS_ENTRYPOINT_NOT_FOUND`.

### Security

- Custom-script MCP calls remain grant-scoped, require desktop approval where configured, bind the
  reviewed script version, and never expose saved script bodies through logs or MCP responses.
- Host-route proxy operations enforce explicit scope, bounded concurrency, target policy, audit
  records, and lifecycle ownership; they do not reveal stored SSH passwords or private keys.
- Reused MCP tokens are shown only in the local authorization UI that owns the grant and are embedded
  only when the user explicitly requests exportable CC Switch configuration.

### Migration

- No Store schema migration is required from `0.1.1`; existing sessions, grants, scripts, transfers,
  and encrypted credential references are loaded in place.
- Keep a backup of the application-data directory before upgrading and do not run an older build
  against the only upgraded Store, as described in [RELEASE.md](./RELEASE.md).

### Known Limitations

- The Windows GNU portable bundle is unsigned and provides cross-build and static package evidence;
  it does not replace Windows MSVC, WebView2, Credential Manager, MSI/NSIS, or signing smoke tests.
- GSSAPI/Active Directory, real remote Sysmon, physical serial/modem faults, and the complete
  cross-platform terminal/Tmux matrix still require external hosts, operating systems, or hardware.
- PortMate remains alpha software and should not be used unattended for production-critical access
  or transfer until all applicable [RELEASE.md](./RELEASE.md) gates pass.

## [0.1.1] - 2026-08-14

### Added

- Added resumable MCP content uploads for remote transfers. A client can upload an authenticated,
  ordered Base64 stream of up to 512 MiB into private staging and then start a normal authorized
  transfer without requiring the source file to exist on the desktop host.
- Exposed transfer and SSH forwarding lifecycle operations through MCP grants, including scoped
  status, cancellation, retry, route policy, and audit records.
- Added CC Switch JSON generation, configurable HTTP listeners, embedded HTTP tokens, random Client
  IDs, grant expiry editing, and managed MCP sidecar lifecycle controls.
- Added terminal row timestamps, configurable text export destinations, text/hex/split inspection,
  Insert/Normal interaction modes, semantic command coloring, parameter hints, and JetBrains Mono.
- Added the detached serial analyzer, common baud-rate selection, exact RX/TX capture, protocol
  framing, and transfer-driven device load commands.

### Changed

- Session creation now uses separate username, host/IP, and port fields. Jump Hosts are managed as
  explicit removable hops, while connection state is shown on each tab without forcing a reconnect
  dialog at startup.
- SFTP remote paths now preserve the server's default-directory semantics and validate drag/drop
  destinations at the operation boundary. Completed transfer notices can be dismissed or expired.
- SSH, SFTP, SCP, Telnet, raw TCP, Tmux, vttest, full-screen terminal programs, and nine official MCP
  SDK families now have broader compatibility and failure matrices.
- The Rust desktop backend and MCP bridge were split into transport, security, storage, monitoring,
  transfer, migration, and protocol owners while preserving public command and data contracts.

### Fixed

- Fixed VMware WebKitGTK blank windows by applying the detected software-rendering fallback before
  GTK initialization.
- Fixed WebGL cursor checks that sampled the hidden phase of a blinking bar cursor, and retained the
  correct bar/block cursor transition between Insert and Normal modes.
- Fixed SSH reconnect racing Local/Dynamic tunnel listener teardown, which could leave the previous
  port bound and fail restoration with `Address already in use`.
- Fixed serial analyzer close behavior and connected-state refresh, terminal input focus after MCP
  Client ID generation, modal interaction layering, and multiple path-preservation issues.
- Fixed confirmed `run_custom_script` requests being dropped by the desktop approval event filter.
  The approval dialog now identifies the exact saved script by its trusted name and UUID.
- Fixed custom-script creation selecting a different script when another window saved concurrently.
  The backend now returns the exact committed script ID instead of requiring the UI to infer it.
- Fixed desktop custom-script execution accepting a body changed in another window after it was
  reviewed. Run requests now bind the displayed `updatedAt` version and fail before sending bytes.
- Fixed custom-script conflict recovery by adding an explicit refresh action that preserves the
  selected script, loads its current version, and cannot discard unsaved editor changes.
- Fixed custom-script drafts being discarded without confirmation when switching, creating, or
  closing, and added target-specific confirmation before deleting a saved script.
- Fixed OneKey drafts being discarded during navigation and prevented send actions from using an
  older saved credential while a different username or secret update is visible in the editor.
- Fixed unsaved MCP grant and HTTP settings being discarded on destructive navigation, added exact
  grant-revocation confirmation, and locked mutable settings while save responses are pending.
- Fixed the quick-command manager silently discarding unsaved additions, edits, deletions, and
  ordering changes when closed from the title bar, backdrop, or Cancel action.
- Fixed Key Manager drafts and pasted key material being discarded or overwritten by pending
  responses, added exact destructive-action confirmation, and stopped project/user Host Keys from
  being implicitly assigned to the currently selected Profile when opened for editing.
- Fixed the multi-page terminal settings dialog silently discarding unsaved preferences, sync input,
  and keymap changes, and isolated late terminal-export directory picker responses.
- Fixed duplicate transfer start/retry/cancel and tunnel create/stop submissions. Pending row actions
  are isolated by task ID, and responses from a closed dialog cannot update or close its replacement.
- Fixed duplicate Tmux attach, control-mode, pane synchronization, and layout/session mutations.
  Control watcher cleanup is now bound to its runtime ID and cannot stop a newer replacement.
- Fixed duplicate and conflicting log archive, session bundle export, and shard deletion actions.
  Closing the log manager now isolates late write results from a replacement dialog.
- Fixed duplicate Session Settings saves, staged-secret writes, SSH health checks, and Host Key
  scan/trust actions. Host Key results are now bound to the exact SSH draft that requested them.
- Fixed duplicate OpenSSH/PuTTY/Shell session imports and protected unsaved import drafts during
  format changes or close. Overlapping file reads can no longer submit or restore a stale preview.
- Fixed duplicate file-manager create, delete, rename, move, chmod, and transfer-planning operations.
  Stale listings and superseded remote sessions can no longer own a mutation.
- Fixed overlapping private-key file reads in Key Manager so an older file cannot replace or submit
  the latest selection. Generic Secret writes now reject NUL and payloads larger than 1 MiB.
- Fixed Serial Analyzer and main monitor capture clearing freezing or restoring stale frames. Capture
  reads, clearing, and exports now serialize so delayed polling and duplicate clicks cannot race mutations.
- Fixed MCP approval buttons submitting the same decision twice before the pending state rendered.
  Approval responses are now single-flight by request ID and expiry waits for an in-flight decision.
- Fixed duplicate SSH Host Key trust decisions and stale scan responses replacing a newer security
  prompt. Trust results now participate in the shared Host Key mutation ownership boundary.
- Fixed same-frame screen-lock submissions starting duplicate Portable Vault unlocks. Unlock and
  restore-lock operations are now single-flight, and stale unlocks fail closed behind a newer lock.
- Fixed duplicate disconnect and reconnect actions issuing multiple `close_session` requests for one
  session. Pending closes now lock conflicting controls and cannot restore a deleted Profile.
- Fixed same-frame OneKey save, delete, or send actions entering the backend more than once. OneKey
  operations now acquire a synchronous dialog gate before React's pending state is rendered.
- Fixed the Sender panel dispatching text or Hex twice when its button and keyboard shortcut fired
  in the same frame. A synchronous send gate now owns the complete configured send batch.
- Fixed duplicate serial DTR, RTS, and Break actions queueing repeated device operations. The three
  controls now share a per-session gate and ignore responses after their Profile is deleted.
- Fixed native CI portability for Windows OpenSSL/NASM, macOS temporary paths and filesystem
  fixtures, SSH teardown, and current MCP SDK versions.

### Security

- New SSH/proxy passwords, private-key passphrases, OneKey secrets, and Profile Vault private keys
  are written only to the master-password-protected Stronghold vault. SQLite stores references, not
  plaintext, and legacy native-keyring user entries can only migrate toward Stronghold.
- Unsaved SSH credentials use a 30-second one-use backend handle bound to the requesting window,
  session, and SSH configuration digest. MCP cannot submit passwords, passphrases, or these handles.
- MCP content upload staging is private, quota-bound, integrity checked, client-owned, session-grant
  scoped, and excluded from logs. HTTP and desktop IPC retain bounded messages, concurrency,
  deadlines, origin/token checks, and fail-closed authorization.
- Saved custom-script bodies are sent only to the selected terminal transport. Structured events,
  screen summaries, text/JSONL logs, desktop command results, MCP responses, and audit records retain
  only a placeholder, transmitted byte count, and authorized script identifier as applicable.
- MCP custom-script approvals are bound to the script ID and `updatedAt` version captured before the
  prompt. Editing, disabling, deleting, or retargeting the script while approval is pending fails
  closed and requires a new review; approval events contain only the trusted script summary.
- Dependency gates now reject moderate-or-higher npm advisories and unreviewed RustSec changes. The
  remaining RSA advisory and upstream warnings are documented with exact mitigations in
  [SECURITY.md](./SECURITY.md).

### Migration

- Application data migrates atomically from `dev.portmate.app` to `dev.portmate.desktop` when only
  the legacy directory contains state. If both directories contain state, startup fails closed and
  preserves both Stores for manual review.
- Existing workspace, panel, command-history, session cache, SQLite, and credential-journal formats
  are normalized on load. Legacy `keychain:` user credentials remain readable and deletable until
  the user performs the explicit one-way Stronghold migration.
- Keep a backup of the application-data directory before upgrading. Do not run an older binary
  against the only upgraded Store; test rollback on a copy as required by [RELEASE.md](./RELEASE.md).

### Known Limitations

- Windows MSI/NSIS and macOS app/DMG still require successful native-runner installation evidence;
  final Windows Authenticode and Apple signing/notarization have not been performed.
- Microsoft Active Directory GSSAPI/PAC, real Windows OpenSSH remote Sysmon, real macOS/FreeBSD SSH
  transfer and remote forwarding, and physical serial/modem fault matrices still require external
  hosts or hardware.
- This remains an alpha release. Do not use it unattended for production-critical access or file
  transfer until all applicable [RELEASE.md](./RELEASE.md) gates are complete.

## [0.1.0] - 2026-08-11

### Added

- Initial alpha implementation of the Tauri terminal workspace, SSH/Shell/Serial/Telnet/TCP/Tmux
  sessions, SFTP/SCP and modem transfers, tunnels, logs, Sysmon, and the permissioned MCP bridge.

### Known Limitations

- Initial alpha packages were development artifacts and did not satisfy the complete cross-platform
  release, signing, upgrade, or external hardware gates.
