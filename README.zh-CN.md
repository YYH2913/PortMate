<p align="center">
  <img src="./src-tauri/icons/128x128.png" width="96" height="96" alt="PortMate Logo">
</p>

<h1 align="center">PortMate</h1>

<p align="center">面向 SSH、串口与远程运维场景的跨平台终端工作台，并提供受控的 MCP 会话桥接能力。</p>

<p align="center"><code>v0.1.19</code> · Tauri v2 · React · Rust · Apache-2.0</p>

<p align="center">
  <a href="./README.md">English</a> |
  <strong>简体中文</strong>
</p>

<p align="center">
  <a href="https://github.com/YYH2913/PortMate/actions/workflows/native-ci.yml">Native CI</a> ·
  <a href="https://github.com/YYH2913/PortMate/actions/workflows/mcp-sdk-freshness.yml">MCP SDK Freshness</a> ·
  <a href="./LICENSE">Apache-2.0</a> ·
  <a href="./.nvmrc">Node.js 24.20.0</a>
</p>

> [!IMPORTANT]
> PortMate 当前处于 **Beta 公测阶段**。核心功能以及可在 Linux、Docker 和浏览器环境复现的自动化兼容矩阵已经建立；Windows/macOS 原生安装包、真实 Microsoft AD、物理串口硬件与发布签名仍在持续完善验证中。在无人值守的生产关键链路使用前，请结合实际环境进行充分核验。

## PortMate 是什么

PortMate 是一个围绕终端会话构建的人机协作工作台。桌面用户可以连接设备、查看实时状态、输入命令并处理交互提示；外部 MCP 客户端则可以在用户授权后使用同一组会话、传输、脚本和路由能力。

两条工作路径有意保持独立。需要协作时，双方可以同步查看同一会话的状态、输入和输出；不需要协作时，也可以各自建立连接、执行任务并处理结果。
人可以继续在键盘上操作，自动化程序也不会抢占桌面终端的界面或输入焦点。MCP 是可选的控制面，桌面端工具不以 MCP 为前置条件。

PortMate 将这套协作边界设计成可审计的规则：授权决定客户端能够使用哪些能力、访问哪些会话；写操作可以要求明确确认。
受控的 MCP 操作会记录来源客户端、目标、动作和结果。SSH Host Key、客户端身份、认证顺序和 Jump Host 策略同样按 Profile 隔离，不会混入系统全局 `~/.ssh/known_hosts`，便于对不同设备和信任关系分别审查。

PortMate 基于 Tauri v2 构建，把 SSH、Shell PTY、串口、Telnet、Raw TCP、Tmux、文件传输、隧道、日志和系统监控放在同一个可分屏工作区中。
PortMate 本身不内置 AI 助手；随包提供的 `portmate-mcp` bridge 是一个可选且受权限控制的外部接入面。

## 界面预览

以下截图来自隔离的本地 fixture。主机名、地址、文件和数据均为合成内容，不包含凭据或真实设备数据。

<p align="center">
  <img src="./docs/images/workspace.png" alt="PortMate 分屏终端工作区" width="100%">
</p>
<p align="center"><em>包含 SSH、串口、时间戳、语义配色和连接状态指示的分屏终端工作区。</em></p>

<p align="center">
  <img src="./docs/images/terminal-hex.png" alt="PortMate 文本与 Hex 对照视图" width="100%">
</p>
<p align="center"><em>并排查看实时字节流的文本和 Hex 视图。</em></p>

<p align="center">
  <img src="./docs/images/file-manager.png" alt="PortMate SFTP 文件管理器" width="100%">
</p>
<p align="center"><em>带本地和远端窗格及 SFTP 操作的桌面文件管理器。</em></p>

<p align="center">
  <img src="./docs/images/mcp-grants.png" alt="PortMate MCP 授权界面" width="100%">
</p>
<p align="center"><em>可明确选择权限范围和会话范围的 MCP 授权界面。</em></p>

如需重新生成这些文档截图，可运行 `npm run docs:screenshots`。命令使用 Playwright，只写入 `docs/images/`，不会连接设备或读取主机文件。

## 主要功能

### 界面语言

默认跟随操作系统语言，不支持的语言回退到英文。可通过顶部语言选择器或应用设置选择
阿拉伯文、中文、英文、法文、俄文、西班牙文；顶部选择立即生效；应用设置中的选择在保存后同步到其他窗口。
阿拉伯文界面使用 RTL 布局，终端内容、脚本编辑器和命令保持 LTR。
内部动作标识、配置值和命令语法使用英文或数值；用户自定义名称、命令和路径不会被翻译。

六种语言的词库覆盖范围一致，包含高级设置、主机脚本、权限对话框、命令说明及已登记的
原生诊断。应用诊断只在展示时翻译，未识别的系统或设备消息保持原文。
测试会检查各语言词库及占位符的完整性，避免新增文案漏译。

| 领域 | 能力 |
| --- | --- |
| 会话与协议 | SSH、Shell PTY、Serial、Telnet、Raw TCP、Tmux；TCP/Telnet 支持 TLS，SSH/Tmux/TCP/Telnet 支持 HTTP CONNECT 与 SOCKS5 代理 |
| 终端工作区 | 多标签、递归分屏、跨分组拖放、独立窗口、布局恢复、Insert/Normal 模式、对应光标、搜索、行跳转、文本/Hex/二分视图 |
| 交互效率 | WindTerm 风格命令补全、参数提示、命令与无 ANSI 输出自动多色且不覆盖远端原生配色、Quick Commands、会话范围自定义脚本、OneKeys、自由输入、同步输入 |
| SSH 安全 | Profile 级 Host Key、TOFU 与变更阻断、Host/Client Key Manager、多级 Jump Host、ssh-agent、密码/公钥/keyboard-interactive，以及 Linux libssh GSSAPI 认证 |
| 文件与传输 | SFTP/SCP 文件管理、一次性 TFTP、拖放、队列、限速、取消、重试、断点恢复，以及 X/Y/ZModem |
| 运维与诊断 | SSH 健康检测、local/remote/dynamic tunnel、Sysmon 侧栏与历史趋势、结构化日志、触发器、会话诊断包 |
| 串口工具 | 常用波特率、DTR/RTS/Break、文本与 Hex 收发、精确字节捕获、独立分析器、SLIP/COBS/Modbus RTU 解码 |
| MCP | stdio 与 Streamable HTTP、细粒度授权、会话范围、写操作确认、审计、Token 轮换和托管 sidecar 生命周期 |

## 当前状态

- 桌面目标平台：Linux、Windows、macOS。
- 当前主要实机开发与验收环境：Linux + VMware。
- 终端基于 `@xterm/xterm` 6，包含 Search、Serialize、Unicode 11、Clipboard、Web Links、Fit 和按需 WebGL 支持。
- 串口固定使用「会话设置 → 终端行为 → 列」的列宽，窗口缩放和字号调整不改变换行边界；窄窗口可横向滚动。该列数须与设备终端一致（可在设备上用 `stty size` 查看），PortMate 不会自动发送 `stty`。既有配置若曾被窗口尺寸覆盖，请手动校正，以免长命令跨行删除错位。
- 串口支持被动列宽建议：在正常屏幕的 Shell 回显中，检测到两次一致的 Readline 风格跨行重绘后显示推测列数。点击「应用 N 列」只适配当前视图，可忽略建议或恢复配置列数；重连、切换会话、手动修改列数后重新识别。不会发送探测命令或保存推测值，也不会修复已有错位内容。历史回放、alternate screen 和证据不足的设备不会触发建议，此功能不是通用尺寸协商。
- 命令历史记录可识别的终端编辑和提交后的粘贴命令，桌面与 MCP 共用历史开关、条数和保留天数。MCP `run_command` 在发送成功后记录；`send_text` 只记录本次文本中以 CR/LF 结束的完整行，不记录未提交片段和编辑控制序列。终端隐私输入不记录，bracketed paste 需等待真正回车提交。历史保存失败不影响已成功的 MCP 发送。
- SSH/SFTP/SCP、Telnet/TCP、vttest、全屏程序和多个 Tmux 版本均有自动化兼容矩阵。
- MCP 回归覆盖 TypeScript、Python、Go、Rust、Ruby、Java、Kotlin、C# 和 Swift 官方 SDK。
- Linux DEB、RPM 和 AppImage 已有本地打包与包内生命周期门禁；Windows 和 macOS 仍需原生 runner 的成功证据。
- 官方 Linux x64 包在 Ubuntu 22.04 LTS 上构建。AppImage 和便携归档使用宿主系统的 glibc（2.35 或更新）和兼容的 libstdc++。CI 校验最终 AppImage 的符号版本，并在无法访问外部网络的环境中启动验证。

按版本整理的用户可见变化见 [CHANGELOG.md](./CHANGELOG.md)，详细实现进度和未完成边界见 [PROGRESS.md](./PROGRESS.md)，正式发布要求见 [RELEASE.md](./RELEASE.md)。

## 快速开始

### 前置环境

- Git
- Node.js `>= 24.20.0`，仓库 `.nvmrc` 固定已验证版本 `24.20.0`
- Rust `1.98.1`（由 `rust-toolchain.toml` 固定）与 npm `12.0.2`
- 当前平台所需的 [Tauri v2 prerequisites](https://v2.tauri.app/start/prerequisites/)

Linux 构建桌面应用时通常还需要 WebKitGTK、GTK3、libssh、Kerberos、udev 和系统托盘相关开发包。GitHub Actions 中的完整 Ubuntu 依赖列表可参考 [.github/workflows/native-ci.yml](./.github/workflows/native-ci.yml)。

### 启动桌面应用

```bash
git clone https://github.com/YYH2913/PortMate.git
cd PortMate

nvm use
npm install --global npm@12.0.2
npm ci
npm run desktop:clean
```

`desktop:clean` 只清理当前仓库遗留的 Vite 监听和已知的 Snap GTK/WebKit 环境污染，不会删除 Profile、日志或 PortMate 数据。正常情况下也可以直接运行：

```bash
npm run desktop
```

启动顺序是：构建开发版 MCP sidecar、启动 Vite、启动 Tauri/Rust 后端。首次 Rust 编译可能需要一些时间。

### 浏览器预览

```bash
npm run dev
```

访问 <http://127.0.0.1:1420/>。浏览器模式适合检查布局和前端交互；真实 SSH、串口、文件传输、密钥库和本地 IPC 需要 Tauri 桌面后端。

## 基本使用

1. 打开 `会话 -> 新建会话`。
2. 选择 Shell、SSH、Tmux、Telnet、TCP 或 Serial。
3. 分别填写主机/IP、端口和用户名；无需使用 `username@host` 组合格式。
4. SSH 首次连接时核对服务端 Host Key 指纹，并选择一次性信任或保存到 Profile/项目信任域。
5. 在 `工具` 菜单中打开传输、隧道、Tmux、Sysmon、自定义脚本、串口分析器、密钥管理器、日志或 MCP Bridge。

### 本地终端提权

选择 **会话 → 管理员本地终端**，或在 Shell 配置中勾选 **以管理员 / root 权限启动**。
终端仍在应用内使用，不会提升整个 PortMate。菜单中的普通与提权终端使用独立配置；
更改现有配置的提权模式前需先断开连接。

Windows 内置固定版本的 [gsudo 2.6.1](https://github.com/gerardog/gsudo/releases/tag/v2.6.1)，
按需弹出 UAC，安装版和便携版均无需另外安装或运行时下载。已有的系统 / gsudo 缓存策略
可能免除新的 UAC 提示，PortMate 不修改这些策略。Shell 程序需为本地 `.exe` / `.com`，
如 `cmd.exe`、`powershell.exe`、`pwsh.exe`；脚本应作为对应 Shell 的参数传入，
不接受 UNC / 设备路径的程序。

Linux/macOS 需要系统已安装 `sudo` 且允许以 root 运行。在终端出现
**PortMate sudo password:** 时输入密码，该提示会启用私密输入。PortMate 不在配置中收集或保存提权密码。

每次新建提权连接都需在桌面确认；启动恢复、OneKey、MCP 不能授权提权，拒绝或失败后不会降级为普通终端。
手动打开提权会话后，发送到它的输入（含触发器及已授权 MCP 操作）也具有高权限。
盾牌仅表示配置的启动模式，不是对当前进程权限的检测。断开会关闭 PTY 并停止托管桥接进程；
Shell 主动启动的脱离终端进程不在该生命周期内。Windows 内置组件采用
[MIT 许可](./THIRD_PARTY_LICENSES/gsudo-MIT.txt)。

### 会话与终端行为

会话资源管理器的 **分组 → 按会话类型** 可自动归类 SSH、COM / 串口、Shell、Telnet、TCP、Tmux。
选择 **按配置分组** 可恢复原有自定义分组。选择会被记住并在工作区窗口之间同步，不修改会话配置。

在 **会话设置 → 终端外观** 选择主题，即可在保存前预览 16 色 ANSI 色板和一段示例日志。PortMate 只给没有样式的文本补色：例如 `port=443` 是普通数值，而 `HTTP/2 404` 会标出错误。设备原有样式及使用备用屏幕的全屏程序保留自己的配色。如只想看设备给出的颜色，可关闭 **工具 → 应用设置 → 外观 → 命令与输出自动多色**。

设置可以按字段名搜索，例如“字号”“波特率”“自动重连”。输入搜索词不会切换页面或丢失草稿，选择结果才会定位到控件。**保存** 不连接也不重连；**保存并连接** 才发起连接。关闭有修改的窗口，可以继续编辑或放弃更改。

连接状态会显示在会话标签前：绿色表示已连接，其余不可用状态显示为红色，并通过 tooltip 保留具体诊断。启动恢复会静默尝试已保存且可用的凭据，不会在每次打开应用时自动弹出重连窗口。

启动恢复在后台执行，最多同时连接 4 个会话，保持当前选中的标签，不弹出凭据、指纹或
失败窗口。失败原因保留在会话状态中，其他目标继续连接；依赖已锁定 Stronghold 的目标
等待解锁后再尝试。启动时仅加载可见终端历史。左侧时间戳按每个输出帧的记录时间显示，
清屏后也不会沿用旧行时间；时间戳刷新不再带动终端输入和补全界面整体重渲染。

终端优先使用硬件 WebGL；识别到 SwiftShader、llvmpipe、WARP 等已知软件渲染器，
或无法创建满足加速要求的上下文时自动回退 DOM，避免软件 GPU 模拟阻塞窗口。
最终判断读取 xterm 实际使用的 WebGL 上下文，与 2D 超链接层区分；移除额外临时探测
上下文及仅凭探测结果禁用硬件加速的逻辑。GPU 上下文丢失时释放插件并恢复 DOM 输出和输入，渲染器切换
保留同一终端缓冲，不重新创建终端。
批量处理输出时保留时间戳和 TUI 颜色、样式变化。每个会话默认保留 2 万行滚屏历史，
上限为 10 万行；旧配置超过上限时按 10 万行处理。
`npm run test:ui-performance` 同时检查正式构建中两个持续
刷新 TUI 的终端和键盘输入响应。
WebGL 生命周期检查使用模拟驱动标识配合真实插件，不是实体 GPU 性能测试；具体硬件
与驱动的性能仍需在对应设备上验证。

RX/TX 字节记录独立于终端屏幕：清屏不会清除字节记录。实时记录继续使用原有的
1 MiB / 512 帧窗口，紧凑字节存储由终端视图、回放和记录共享；新包进入时不再遍历
全部旧记录。计数和 Hex/对照辅助界面最多每秒刷新 10 次，终端输出与键盘处理不随之限速，
Hex 只展开可见行。垃圾桶仅显式清除字节记录，不修改终端文本或滚屏历史。
性能门禁覆盖满缓存、清屏后的文本模式及持续高收发量；任意流量、硬件、驱动或系统
超载情况下均无法承诺固定延迟或绝对零卡顿。

字节视图在新记录到达时复用可见行 DOM，不再重新创建每个字节按钮；事件委托始终按
当前帧和偏移定位选择及悬停。程序自带的本地化模板使用有界编译缓存，不保留插值内容
或任意回退消息。TX 记录和空确认帧跳过屏幕快照，减少 TUI 与大块发送并行时的无效
屏幕扫描；原始捕获和入站字节不因此被省略或修改。

尾部延迟单独检查，不只看平均值或 P95。CI 压测至少运行 60 秒，在满字节缓存及周期
突发流量下执行至少 1,000 次真实按键，报告最近秩 P99、样本量、最大值及慢样本次数。
文本模式门禁为帧/输入 P99 ≤50 ms、帧间隔不得达到 250 ms、不丢输入，停止流量后
2 秒内确认保留输出恢复完整，并对比前后各三分之一的结果、记录 JS 堆样本。
该测试使用正式前端与模拟原生 IPC；输入派发和下一帧回调不代表远端回显、物理屏幕
呈现或 Windows WebView2 驱动延迟，也不能证明长期服务可用性。
`PORTMATE_UI_TAIL_SECONDS` 可将压测延长至 600 秒，`PORTMATE_UI_TAIL_REPORT` 可保存 JSON。

连续输入门禁还覆盖正常打字节奏下的补全刷新、逐键模拟回显和 6,000 字符长命令，
在 4 倍 CPU 降速下输入 1,024 个字符并退格 512 次（含长按连发），检查输入顺序、回显 DOM、帧/派发 P99，
不通过清除记录恢复性能。弹窗候选使用增量索引，不再随每个按键和终端 DOM 更新
扫描整个工作区；同一任务内刚发生的弹窗变化仍立即阻止后台输入。会话/日志查询、
输入通道初始化及回车后的历史持久化均移出桌面 UI 线程。备用屏幕 TUI 不运行 Shell
补全，Tab/方向键直接传递给程序；缓冲切换会清除旧候选及未提交的补全预览。
独立的 libssh 回环测试测量打字和退格从原生写入到收到回显的延迟，设置
`PORTMATE_EXTENDED_INPUT_BENCH=1` 可分别采样 512 次。这些是本地回归预算，不代表 Windows 实机或设备端到端延迟保证。

双击或中键点击工作区标签，或在标签右键菜单中选择「重命名会话」，会修改保存的会话名称，
资源管理器、同一会话的其他标签和分离窗口同步更新。在资源管理器或会话设置中改名，
也会替换旧视图别名；已关闭的视图重新打开后使用新名称。

全屏终端应用可以请求 X10、VT200 或 SGR 鼠标跟踪。PortMate 会把点击、释放、滚轮和拖动报告按无损字节发送到当前会话；在 `终端设置 -> 鼠标` 中可以控制是否允许终端应用接收鼠标事件。需要普通文本选择时关闭该开关即可。

SSH、Tmux、TCP、Telnet 和 Serial 的自动重连会在下一次尝试前重新读取最新 Profile。连接参数、认证策略、重连延迟或开关的修改不需要等待旧配置完成全部重试。

### 检查更新

选择 **工具 → 检查更新**，或在 **关于 PortMate** 中点击 **检查更新**。
应用会检查 `YYH2913/PortMate` 的最新正式 Release，并显示更新说明。
点击 **更新并重启** 并确认后开始下载。更新包的签名和版本验证成功后，
PortMate 会关闭全部窗口和会话、取消传输和主机脚本、停止托管的本地进程，
保存数据后安装更新并重启。请先保存终端中未保存的工作。

应用内安装支持 Windows MSI/NSIS、Linux AppImage 和 macOS `.app`。
DEB/RPM、Windows ZIP 和 Linux tar 便携版会提供版本页入口，请使用对应的包管理器或完整解压包升级。
没有签名 `latest.json` 的 Release 同样采用手动升级。下载或签名验证失败时，会话继续运行。
签名更新的发布流程见 [RELEASE.md](./RELEASE.md#signed-in-app-updates)。

### EasyTier 组网

打开 **工具 → EasyTier 组网**，无需先连接终端会话。界面参考 EasyTier 官方 GUI，
分为配置网络与运行状态两页：选择公共服务器、手动连接或独立组网，填写各设备一致的
网络名称和密钥后连接。运行页显示本机虚拟 IP、节点路由、延迟、收发流量与日志，
高级参数可折叠，组件管理位于独立的设置页。

Windows/Linux x64、macOS Apple Silicon 的安装包、便携版和自动更新包均已内置
EasyTier 2.6.4 核心与 CLI，点击连接即可从本地准备并校验核心，无需选择程序目录。
Windows 另需单独许可的 Npcap：仅在用户确认后从官方下载并打开交互式安装器，
由用户自行确认 EULA 与 UAC；PortMate 不捆绑 Npcap，不静默安装。
DHCP 或静态地址模式会在创建虚拟网卡需要时请求系统授权。仅中继模式无需网卡或授权。
关闭窗口后组网继续运行，断开、退出 PortMate 或
准备安装已验证的更新时停止。配置、密钥处理与上游许可见 [EasyTier 集成说明](./docs/EASYTIER.md#中文)。

## 桌面文件传输

SFTP 可直接在桌面应用中使用，不要求启动 MCP Bridge，也不要求配置 MCP 授权。连接一个已启用 SFTP 的 SSH 或 Tmux 会话后，可以打开 `工作区 -> 文件管理器`，使用双栏浏览、拖放和批量传输；也可以打开 `工具 -> 传输任务`，手动填写来源和目标。

上传时使用本地来源路径和类似 `remote:/tmp/file.bin` 的目标；下载时使用类似 `remote:/var/log/messages` 的来源和本地目标路径。桌面传输队列支持取消、重试、进度和限速。SFTP 下载可从已校验的本地断点续传；远端 SFTP 上传和复制会安全地重新创建旧断点文件，因为该协议无法提供断点文件的硬链接计数。

批量传输和外部拖放到远端时，名称冲突请选择停止、跳过或重命名。覆盖仅支持本地目标；
远端暂不支持安全替换，选择覆盖会在任务入队前被拒绝。

SFTP 上传、远端复制和禁止覆盖的文件移动在最终提交时要求服务端支持
`hardlink@openssh.com` 扩展。缺少此扩展的服务端（包括测试中的 Paramiko、SFTPGo
和 Erlang 配置），或宣告却拒绝执行此操作的服务端（测试中的 rclone 配置），会明确失败，
不会回退为可能覆盖目标的 rename；上传/复制的数据保留在
`.portmate-part` 文件中，下载仍可使用。SSH 兼容矩阵逐服务端固定此能力，验证成功提交，
或者验证明确拒绝、完整保留断点数据且未生成最终目标。
远端符号链接的移动/重命名会在修改前明确拒绝：不同服务端操作系统对符号链接源的 hardlink
语义不同，无法保证保留链接本身；删除最终符号链接且不跟随目标的能力保持不变。

## SSH 信任与凭据

对于接受 SSH 协议级 `none` 认证的设备，在会话设置的 SSH 认证列表中仅启用 `none`。
该方式无需密码或 Client Identity，服务端 Host Key 仍会按配置验证。

**会话设置 → 公钥** 中的认证列表统一提供五种方式，可只勾选一种，也可以勾选多种并用
上下按钮指定尝试顺序。GSSAPI / Kerberos 需要支持该功能的 Linux libssh 构建。
「记住成功方式」仅记录结果，不会覆盖列表顺序。客户端私钥同样编号并支持上下排序，
新增密钥追加到末尾；SSH Agent 在 Profile 密钥之前或之后尝试仍由独立设置控制。

PortMate 将两类密钥分开管理：

- **Host Key**：证明远端服务器身份。默认保存在 PortMate 自有信任库，不自动写入系统 `known_hosts`。
- **Client Identity**：用于登录远端的私钥或 agent 身份。可以限制尝试顺序，避免无关密钥耗尽服务端 `MaxAuthTries`。

SSH 密码、私钥口令、代理密码、OneKey Secret 和 Profile Vault 私钥统一保存在由用户主密码保护的 IOTA Stronghold 中；SQLite 只保存 `stronghold:` 引用，保存或使用前必须先解锁 Vault。系统原生 keyring 仅保留持久 MCP HTTP Token、bundle 签名身份等程序内部材料。已有用户 `keychain:` 引用仍可读取、删除并单向迁移到 Stronghold，但 PortMate 不再向系统 keyring 新建或覆盖用户凭据。短期桌面 IPC Token 会在每次启动时轮换，只写入原子更新且仅属主可读的 `portmate-ipc.json`，不会进入 SQLite。

创建密钥库时，点击工作区右上角的 `Stronghold` 状态按钮（或打开“工具 > 密钥管理器”），输入两次新的主密码并选择“创建 Stronghold”。创建是独立操作，不会因为误点“解锁”而隐式发生；已有密钥库必须使用当前主密码解锁。状态按钮会显示“未创建”“已锁定”或“已解锁”，桌面和窄屏布局都可以从这里进入管理界面。

SSH 建连期间，可信凭据弹窗提交后的明文只留在桌面后端；前端后续只持有绑定调用窗口、会话和当前 SSH 配置的短期一次性句柄。MCP 请求不能提交密码、私钥口令或凭据句柄。完整信任边界与限制见 [SECURITY.md](./SECURITY.md)。

Host Key 变化默认阻断连接。请在确认设备替换、系统重装或密钥轮换后，再使用一次性信任、追加或替换操作。

从 0.1.11 起，会话设置的 SSH/Tmux 连接页提供 **「自动重连时忽略指纹变化」**，默认关闭，需开启自动重连才能操作。开启后，自动重连会临时放行已信任端点（包括各级 Jump Host）的主机密钥变化，保留已保存的可信指纹，并通过系统事件记录本次实际指纹。首次连接、手动连接、指纹扫描和从未信任过的端点仍按原策略验证。该选项可能连接到冒充服务器或遭受中间人攻击。

## MCP Bridge

完整的当前 MCP 工具、资源、Prompt、参数、scope 和传输参考见
[MCP API 接口文档](./docs/MCP-API.zh-CN.md)。运行时 tools/list 返回值始终是最终 schema。

### 推荐配置方式

1. 保持 PortMate 桌面应用运行。
2. 打开 `工具 -> MCP Bridge -> 授权`，创建独立 Client ID，并选择权限和允许访问的会话。
3. 对写权限启用“每次确认”，由桌面端逐次批准或拒绝。
4. stdio 客户端使用界面显示的 bridge 与 Store 精确路径。
5. HTTP 客户端在 `HTTP` 页明确选择一个已保存且仍有效的授权，再设置监听 IP、接入地址、端口和 Origin。点击“保存并启动”会依次保存绑定、按需生成 Token 并启动托管服务。PortMate 不会根据授权数量推断 Client ID，也不会自动切换到其他客户端；更换绑定身份会使旧 Token 失效。

   接入地址下拉列出本机启用网卡的 IPv4／IPv6 地址（网卡名 + IP），默认匹配已有
   配置地址；`Custom — 自定义地址` 可手动输入 IP 或域名。会记住上次选择的网卡和
   地址族，应用重启后使用该网卡的当前地址；DHCP 地址变化只修改待保存草稿。
   网卡不可用时保留选择并提示，需重新选择或使用 Custom。已有手动地址会保留。
   切换接入地址不会自动开放非本机监听，运行中的服务配置也不会被自动更改。
6. Token 可用后，从 `HTTP` 页复制 CC Switch JSON。复制不会修改授权、绑定或服务状态。JSON 包含 Token，必须按敏感凭据保存。

授权页负责客户端权限、会话范围、到期时间和撤销；HTTP 页负责接入绑定、网络配置、Token 和托管服务。撤销需要先确认影响，再输入完整 Client ID 二次确认。撤销当前绑定身份会同时停止托管 HTTP Bridge 并使旧 Token 失效；清理失败会显示警告，但不会恢复已撤销的授权。

### stdio 示例

先构建开发 sidecar：

```bash
cargo build --locked -p portmate-mcp
```

多数 MCP Host 使用类似以下配置。请将路径替换为 MCP Bridge 页面显示的真实值：

```json
{
  "mcpServers": {
    "portmate": {
      "command": "/absolute/path/to/portmate-mcp",
      "args": ["--stdio"],
      "env": {
        "PORTMATE_STORE_PATH": "/absolute/path/to/portmate-store.sqlite3",
        "PORTMATE_MCP_CLIENT_ID": "my-mcp-client"
      }
    }
  }
}
```

bridge 会在每个 JSON-RPC envelope 前重新读取 Store 和桌面 IPC endpoint，因此桌面重启或 IPC Token 轮换通常不要求重启长驻 stdio 客户端。

如果 HTTP 能连接，但命令报告桌面 IPC 不可用，可调用 `mcp_bridge_status` 查看
`desktopIpcAvailable`、`desktopIpcIssue`、`bridgeVersion`、`bridgePid`、
`desktopParentPid` 与 `desktopIpcEndpointPath`。HTTP 可连接不代表桌面控制可用。
桌面监听或端点发布失败会自动重试，运行中每 250 ms 检查端点；属于当前实例的文件
丢失后会按原端口和 Token 重建，不重启 HTTP 或会话。不会覆盖新实例的端点或不安全／
无法识别的文件。桥接在发送请求前短暂重试并刷新端点；发送后结果未知的命令不会自动重发。

### HTTP 模式

- 默认监听 `127.0.0.1:8787`，端点为 `/mcp`。
- 支持 `127.0.0.1`、`0.0.0.0`、`::1`、`::` 和自定义数字 IP。
- 客户端地址与监听地址独立持久化，因此通配监听不会生成无法连接的 `0.0.0.0` 或 `::` 客户端 URL。
- 非回环监听必须显式启用远程访问。
- 每个请求都需要 Bearer Token 或 `X-PortMate-MCP-Token`，存在 Origin 时还会校验 allowlist。
- bridge 本身不终止 TLS。远程监听应只用于可信网络，或放在配置正确的 TLS 反向代理后方。

不要把 HTTP Token 写入 README、启动命令、issue、日志或 MCP 客户端的公开配置示例中。

### CC Switch

`HTTP` 页会生成 CC Switch 单服务器编辑器可直接使用的扁平 JSON。它不会添加外层 `mcpServers`。启动服务时会按需生成 Token，也可在服务停止后单独生成或轮换。JSON 会包含 Bearer Token：

```json
{
  "portmate": {
    "type": "http",
    "url": "http://192.168.33.222:8787/mcp",
    "headers": {
      "Authorization": "Bearer <PortMate 返回的 Token>"
    },
    "tool_timeout_sec": 180
  }
}
```

如果已保存的 HTTP 配置中存在 Token 且绑定授权有效，PortMate 会复用它生成 JSON。只有在没有
可用 Token 或需要使旧 Token 失效时，才应生成或轮换 Token。请把复制出的 JSON 当作密码
处理，不要提交到代码仓库、日志、截图或共享文档；轮换 Token 会使旧值失效。

### 权限范围

| Scope | 含义 |
| --- | --- |
| `read-sessions` | 读取已授权会话及运行状态 |
| `read-logs` | 读取和搜索已授权会话日志 |
| `read-transfers` | 列出并查看已脱敏的传输状态 |
| `read-tunnels` | 列出活动的 SSH 与 PortMate 主机转发和 SOCKS5 代理 |
| `read-scripts` | 发现明确开放给此客户端的主机脚本工具，不返回源码 |
| `write-input` | 向终端发送文本、按键或命令 |
| `transfer` | 启动、取消和重试文件传输，并隐含 `read-transfers` |
| `tunnel` | 创建和停止 SSH 或 PortMate 主机转发和 SOCKS5 代理，并隐含 `read-tunnels` |
| `manage-sessions` | 打开或关闭会话 |
| `run-scripts` | 在 PortMate 主机运行明确授权给此 Client 的脚本，并隐含 `read-scripts` |

授权可以设置到期时间、撤销状态、会话范围和写操作逐次确认。新建授权默认不授权任何会话；可以切换为全部会话，或明确勾选一个/多个会话。会话列表和无 `sessionId` 的查询会按范围返回可见子集，具体会话工具仍需提交已授权的 `sessionId`。主机路由没有会话目标，直接由 `tunnel`/`read-tunnels` scope 控制。所有 MCP 写操作都会进入审计记录。

### 终端字号缩放

串口 Insert 模式下，`Esc` 会发送到设备，不再切换本地模式；使用 `Shift+Esc` 或底部模式按钮进入 Normal 本地浏览。Normal 模式不会向设备发送按键，按 `i` 或点击终端工具栏“恢复输入”回到 Insert。SSH 等其他会话仍使用 `Esc / i` 切换。

终端工具栏中的 `− / 字号 / +` 可缩放当前文本视图；点击中间字号恢复会话设置。快捷键为 `Ctrl/Cmd + 加号`、`Ctrl/Cmd + 减号`、`Ctrl/Cmd + 0`，也支持在终端内按住 `Ctrl/Cmd` 滚动滚轮。字号范围 6–72px，按视图记忆，不改变其他分屏或整个应用界面；Hex 字节视图不受此缩放影响。

### 发送面板换行符

工作区的**发送**面板在文本模式下可选择**不追加 — 原样发送**（默认）、
**LF — 换行 (`\n`)**、**CR — 回车 (`\r`)**、**CRLF — 回车 + 换行 (`\r\n`)**。
下拉选项直接注明含义和转义表示，悬停也可查看当前选项的完整名称。
每个载荷末尾追加一次所选换行符，即使原文已以
换行结尾；不修改内部换行或输入草稿。内容为空时可只发送所选换行符，选择“不追加”
则不发送。4 MiB 的 UTF-8 载荷上限包含追加的换行符。重复或多目标发送在整项任务中
使用同一份内容与换行选项快照。选项在本次应用运行期间保留，发送期间或 Hex 模式下
不可修改；Hex 始终发送原始字节。该选项不影响终端按键、自由输入、快捷命令、MCP
或文件传输。

### 串口 TUI 与历史输出

串口不能协商远端 `TERM`；会话设置中的终端类型不会修改设备上的环境变量。
如果 nano 运行时设备使用 `TERM=linux`、`vt100` 等没有备用屏幕能力的终端定义，
它会直接清除普通屏幕。原本位于当前屏幕内的命令和输出会被覆盖，而较早的滚屏
历史仍保留，因此退出后可能只丢失一部分输出。这不是退出时重建终端。

在设备上用 `printf '%s\n' "$TERM"` 检查实际终端类型；确认已安装对应 terminfo
后，可用 `TERM=xterm-256color nano <文件>` 让 nano 使用备用屏幕，退出时恢复
原屏幕。仅修改 PortMate 的终端类型设置不能解决串口设备的环境配置问题。
PortMate 不会为此自动向设备发送配置命令，也不会忽略显式清屏或终端重置指令。

### 自定义脚本工具

通过 `工具 -> 自定义脚本` 创建 Python 3 或平台 Shell 脚本。脚本始终在 PortMate 主机的独立进程中运行，不依赖终端会话。默认解释器为 Linux/macOS 的 `python3`、`/bin/sh`，Windows 的 `python.exe`、PowerShell 7（`pwsh.exe`）。可配置解释器绝对路径（含虚拟环境）、工作目录和 1–60 秒超时；缺少解释器时提示安装，不自动安装。

每条脚本勾选一个或多个 MCP Client ID，并开启 MCP 暴露。客户端还必须拥有 `run-scripts` 授权；它不隐含 `write-input`，也不要求终端会话权限。`tools/list` 动态返回客户端可见的 `host_script_<脚本UUID去除连字符>` 工具及参数 schema；`list_custom_scripts` 返回同样的工具定义。保存/修改后需重新获取工具列表，不支持刷新的客户端需重连（当前不发送 `list_changed` 通知）。也可用 `run_custom_script` 提交 `scriptId` 和 `parameters`。MCP 不接受源码、解释器或工作目录覆盖，调用继续经过写操作确认、授权/版本复查和审计。

参数支持字符串、数字、整数、布尔值，可设必填；未知参数和类型错误会被拒绝。输入通过 stdin JSON、`PORTMATE_INPUT_JSON` 及每项的 `PORTMATE_PARAM_参数名` 环境变量传入，不拼接源码。Python 用 `json.load(sys.stdin)`；sh 用 `"$PORTMATE_PARAM_name"`；PowerShell 用 `$env:PORTMATE_PARAM_name`。结果包含 `exitCode`、`stdout`、`stderr`、`failure`。最多同时运行 4 个脚本，每路输出上限 128 KiB。桌面可停止任务；超时、脚本变更、授权撤销会终止进程树。MCP 取消通知尚未映射到运行任务，长任务请依赖超时或撤销授权。

脚本以 PortMate 当前用户权限运行，不是沙箱；Unix 进程组清理不能阻止恶意脚本主动脱离进程组。只保存可信代码，不在源码/输出中包含密码或 Token。环境变量采用白名单，但脚本仍可访问此用户有权访问的文件和网络。旧版终端脚本不兼容、不加载、不自动迁移；新格式使用独立 `hostScripts` 存储字段。

### MCP 串口 Break

`serial_send_break` 会让当前已连接串口的硬件 Break 条件保持约 250 ms 后清除。它不是文本输入、换行或 `Ctrl+C`，通常用于中断设备启动、进入 Bootloader，或触发设备定义的串口控制行为。目标 `sessionId` 必须对应串口 Profile 和当前活动的串口连接；USB 转串口芯片及驱动也必须支持 Break。

```json
{
  "sessionId": "board-uart"
}
```

该工具使用 `write-input` scope，遵循授权会话范围、写操作逐次确认、执行前二次授权校验和审计。成功结果包含 `sent: true`，同时写入不含设备数据的系统事件。桌面 IPC 不可用、会话断开、正在重连、目标不是串口或驱动拒绝 Break 时都会失败关闭，不会把未执行操作报告为成功。桌面端原有“发送 Break”按钮不依赖 MCP。

需要绕过终端文本处理、直接透传协议数据时，可以调用 `send_bytes`，并使用 `encoding: "base64"` 或 `encoding: "hex"`。PortMate 会解码后原样写入，不自动追加换行，返回值只包含脱敏后的字节摘要。它适用于二进制串口帧、Bootloader 数据包和 TCP/Telnet 原始载荷；只有协商后的 Telnet 传输确实需要时才会执行协议转义。载荷上限为 4 MiB，仍需要 `write-input` 授权。

```json
{
  "sessionId": "board-uart",
  "encoding": "hex",
  "data": "55 aa 00 ff"
}
```

### 文件传输工具

`list_transfers` 和 `get_transfer` 会返回任务 ID、协议、进度、状态和时间，但源路径与目标路径都会替换为 `<redacted-path>`。`start_transfer` 现在是 SFTP、SCP、TFTP、XModem、YModem 和 ZModem 唯一的启动工具。每次调用只能选择一种来源：字符串路径使用 `source`，虚拟 MCP 文件使用 `source: { kind: "mcp", fileName, contentBase64 }`，旧版内联内容使用顶层 `fileName + contentBase64`，大文件使用 `uploadId`。虚拟内容和 `uploadId` 只需要 `transfer` scope；直接读取或写入 PortMate 主机上的无前缀路径还必须显式授予高风险的 `host-files` scope。虚拟来源的字节直接随 MCP 请求透传，不会在 PortMate 桌面端解析客户端路径，也不要求用户选择或授权本地文件夹。至少一端必须使用 `remote:`、`ssh:` 或受约束的 `load:` 设备接收端点；无前缀字符串路径表示 PortMate 桌面端电脑上的路径，MCP 不暴露纯本地到本地复制。

SFTP 上传示例：

```json
{
  "sessionId": "edge-router",
  "protocol": "sftp",
  "source": "/home/operator/firmware.bin",
  "destination": "remote:/tmp/firmware.bin"
}
```

SCP 使用同一个工具，只需选择 `protocol: "scp"`。MCP 客户端持有的文件可以直接作为虚拟文件透传，无需先保存到 PortMate 主机路径：

```json
{
  "sessionId": "edge-router",
  "protocol": "scp",
  "source": { "kind": "mcp", "fileName": "firmware.bin", "contentBase64": "AAECAwQF" },
  "destination": "remote:/tmp/firmware.bin"
}
```

下载时交换两端，例如使用 `source: "remote:/var/log/messages"` 和 `destination: "/home/operator/messages"`。SFTP/SCP 也允许在同一个已授权会话内的两个 `remote:` 路径之间复制。用返回的任务 ID 调用 `get_transfer` 或 `cancel_transfer`。`retry_transfer` 只适用于持久路径任务；虚拟内容和 `uploadId` 任务结束后会删除私有暂存副本，必须重新提交 `start_transfer`。

对于 U-Boot 风格的设备接收命令，选择匹配的 Modem 协议，将本地文件上传目标设为 `load:loadx`、`load:loady` 或 `load:loadz`。`loadx` 和 `loady` 是标准 U-Boot 命令；只有目标固件确实提供该命令时才使用 `loadz`。可选且经过校验的查询参数可以附加加载地址和串口传输速率：

```json
{
  "sessionId": "board-uart",
  "protocol": "ymodem",
  "source": "/home/operator/firmware.bin",
  "destination": "load:loady?address=0x80000000&baud=115200"
}
```

PortMate 会先发送设备命令，再开始协议传输。`baud` 只允许用于已连接的串口会话；PortMate 会为传输切换本地串口速率，并在结束后恢复原速率。该端点语法不能携带任意 Shell 命令。

普通桌面模式也可直接在“传输任务”对话框中选择 TFTP。PortMate 会在本机启动一次性服务，并通过任意已连接的交互会话驱动 U-Boot。MCP 客户端在 `start_transfer` 中选择 `protocol: "tftp"`，并使用本地桌面端 `source` 或内联内容：

```json
{
  "sessionId": "board-uart",
  "protocol": "tftp",
  "source": {
    "kind": "mcp",
    "fileName": "firmware.bin",
    "contentBase64": "AAECAwQF..."
  },
  "destination": {
    "kind": "tftpboot",
    "address": "0x81800000",
    "deviceIp": "192.168.255.1",
    "serverIp": "192.168.255.2",
    "bindPort": 0
  }
}
```

`deviceIp` 必填。`address`、`fileName`、`serverIp`、`bindHost`、`bindPort`、`timeoutSeconds` 均可选：加载地址默认使用 `${loadaddr}`，请求文件名默认使用本地源文件名，`serverIp` 可按到设备的路由自动推断，绑定地址默认使用对设备公布的服务端 IP，TFTP 协议默认端口为 69，但桌面端对话框默认使用 `bindPort=0`，避免 Unix 普通用户权限不足或与系统 TFTP 服务冲突。如果显式指定 69 且端口不可用，PortMate 会自动回退到空闲高端口，并在 U-Boot 命令中显式使用 `serverIp:端口:文件名`。这对忽略 `tftpdstp` 的 LWIP 版 U-Boot 是必要的；同时仍发送 `setenv tftpdstp` 兼容旧版网络栈。总超时默认 60 秒。显式超时必须至少为 5 秒，PortMate 不再设置应用层上限。`bindPort=0` 会自动选择空闲端口。旧的 `"destination":"load:tftpboot?deviceIp=..."` 字符串仍然兼容。PortMate 只临时发送 `setenv ipaddr`、`setenv serverip`、`setenv tftpdstp` 和随后的 `tftpboot`，不会发送 `saveenv`。

一次性服务只接受来自 `deviceIp` 的 RRQ，只提供本次选定的文件名，支持常见的 `blksize`、`tsize`、`timeout`、`windowsize` 协商，并在完成、取消、失败或超时后关闭。Unix 上监听 1024 以下端口可能需要更高权限；当目标 U-Boot 支持显式 `serverIp:端口:文件名` 语法或 `tftpdstp` 时，可使用 `bindPort=0` 或大于 1023 的端口。启动传输是异步操作，请使用返回的任务 ID 调用 `get_transfer`；最终的 `bytesDone`、`status`、`message` 分别表示传输字节数、完成状态和错误信息。

实时字节数和进度条仍保留，按约 300 ms 节流刷新。`2f7bbe66`（2026-10-09）
移除了进度热路径中的全量 Store 写入；入队、开始、完成、失败和取消仍持久化。
最初的 0.1.12 构建早于该修复，慢 Store 写入会拖住每个 TFTP 块，因此不能只凭
版本号判断二进制是否包含修复。U-Boot 配置命令之间三次 500 ms 等待仅发生在启动阶段，
完成时显示的平均速度包含启动耗时。旧设备仍逐块确认（默认 512 字节，通过 `blksize` 最多协商到 1468 字节）。设备主动请求 RFC 7440 `windowsize` 时，最多每 8 块确认一次；PortMate 不会为此修改引导器配置。显式启用会话限速时仍逐块确认。

如果内容来自另一台电脑上的 MCP 客户端，使用 `start_transfer` 的虚拟来源形式。它直接发送一段标准 Base64，不要求源文件位于桌面端电脑，也不需要授权本地文件夹；解码后内容上限为 4 MiB。更大的文件请使用下面的可续传上传流程：

```json
{
  "sessionId": "board-uart",
  "protocol": "tftp",
  "source": {
    "kind": "mcp",
    "fileName": "firmware.bin",
    "contentBase64": "AAECAwQF..."
  },
  "destination": {
    "kind": "tftpboot",
    "deviceIp": "192.168.255.1",
    "serverIp": "192.168.255.2",
    "bindPort": 0
  }
}
```

文件最大为 512 MiB 时，先计算整个文件的 SHA-256，再使用可续传的分块上传流程。`begin_content_upload` 会返回 upload ID 和单块解码后的最大字节数：

```json
{
  "sessionId": "board-uart",
  "protocol": "tftp",
  "fileName": "firmware.bin",
  "sizeBytes": 8388608,
  "sha256": "0000000000000000000000000000000000000000000000000000000000000000",
  "destination": {
    "kind": "tftpboot",
    "deviceIp": "192.168.255.1",
    "serverIp": "192.168.255.2",
    "bindPort": 0
  }
}
```

按顺序调用 `append_content_upload` 追加标准 Base64 分块。`offset` 是解码后的字节偏移，必须等于上一次响应中的 `nextOffset`：

```json
{
  "uploadId": "begin调用返回的upload-id",
  "offset": 0,
  "contentBase64": "AAECAwQF..."
}
```

响应出现 `complete: true` 后，以 `{"uploadId":"..."}` 调用 `start_transfer`。TFTP 目标参数在 `begin_content_upload` 时已经校验并固定，不能在最终启动请求中追加顶层 `deviceIp` 等字段。需要放弃未完成上传时，用相同参数调用 `cancel_content_upload`。活跃上传共享 1 GiB 声明大小配额；开始新上传时会清理超过 24 小时的旧上传。

两种流程都会在桌面应用的私有数据目录中暂存内容，校验安全文件名与传输路由，并在使用后删除暂存内容。文件字节不会进入 MCP 审计记录，也不会作为客户端提供的路径返回。SFTP/SCP 目标使用 `remote:` 或 `ssh:`，例如 `remote:/tmp/firmware.bin`；TFTP 和 Modem 目标使用受约束的 `load:` 端点。只有最终启动传输时才遵循 MCP 写操作审批策略，追加分块不会反复弹出审批。暂存文件被删除后不能直接重试任务，需要重新开始上传。

### 指定路由转发与代理

在 **工具 → 端口转发** 中，**入口地址 / 端口** 是客户端连接的位置，
**目标服务地址 / 端口** 是被转发的原服务。本地模式在运行 PortMate 的电脑上监听，
由 SSH 主机连接目标；远程模式则相反。因此，目标中的 `127.0.0.1` 在本地模式指
SSH 主机，在远程模式指运行 PortMate 的电脑。动态模式提供本机 SOCKS5 入口，
由客户端指定目标。弹窗会实时预览转发方向，并说明监听地址、自动分配端口和服务端限制。

`create_tunnel`、`list_tunnels`、`stop_tunnel` 统一提供两类路由。使用 `egress: "ssh"` 加已连接且已授权的 SSH/Tmux `sessionId`，或使用 `egress: "portmate-host"` 且不填写 sessionId，直接访问 PortMate 运行主机可达的 TCP 目标。两类能力都不会修改操作系统路由表。

本地转发把一个本地监听端口经 SSH 送到固定目标：

```json
{
  "sessionId": "edge-router",
  "egress": "ssh",
  "mode": "local",
  "bindHost": "127.0.0.1",
  "bindPort": 15432,
  "targetHost": "db.internal",
  "targetPort": 5432,
  "label": "Database route"
}
```

SSH 服务端远程转发使用 `mode: "remote"`。指定路由的 SOCKS5 代理使用 `mode: "dynamic"`，不需要固定目标，并可把 `bindPort` 设为 `0` 自动选择可用的本地端口。SSH 动态模式可以省略 `routeRules` 以允许全部目标；非空数组只允许匹配的精确域名、`*.example.com` 后缀、IP 地址或 IPv4/IPv6 CIDR；每条规则还可限制一个端口。

```json
{
  "sessionId": "edge-router",
  "egress": "ssh",
  "mode": "dynamic",
  "bindHost": "127.0.0.1",
  "bindPort": 0,
  "routeRules": [
    { "host": "*.internal.example", "port": 443 },
    { "host": "10.20.0.0/16", "port": null },
    { "host": "2001:db8:42::/48", "port": 22 }
  ],
  "label": "Device network SOCKS5"
}
```

把本地监听绑定到非回环地址会向对应网络接口开放代理或转发。在完全信任 MCP 客户端和路由策略之前，应保留写操作逐次确认。

要暴露 PortMate 主机可达的固定路由，使用同一个工具并设置 `egress: "portmate-host"`，不要填写 `sessionId`。主机路由支持 `local` 和 `dynamic`，不支持 SSH 服务端远程转发：

```json
{
  "egress": "portmate-host",
  "mode": "local",
  "bindHost": "127.0.0.1",
  "bindPort": 0,
  "targetHost": "192.168.33.222",
  "targetPort": 443,
  "allowRemoteBind": false,
  "label": "PortMate host route"
}
```

使用 PortMate 主机出站的 SOCKS5 代理时，`routeRules` 至少要包含一条允许目标。除非同时显式设置 `allowRemoteBind: true`，否则 `0.0.0.0` 等非回环监听会被拒绝；该标志会显示在 MCP 审批目标与审计记录中。主机路由只在当前运行期有效，并按规范化后的 MCP Client ID 隔离，其他 Client 不能列出或停止。终端会话断开不会影响它；可调用 `stop_tunnel` 或退出 PortMate 停止，也不会从已保存的会话配置自动恢复。

当前所有 Tunnel 监听模式都是 TCP 语义：`local`/`remote` 转发使用 TCP，`dynamic` 是 TCP CONNECT 型 SOCKS5。UDP 数据报仅通过有界的 `udp_request` MCP 交换提供；持久 UDP 关联、SOCKS5 UDP ASSOCIATE、组播、广播、DTLS 和 QUIC 会话管理尚未实现。TFTP 使用独立的一次性 UDP 服务和 `start_transfer`。

```json
{
  "egress": "portmate-host",
  "mode": "dynamic",
  "bindHost": "0.0.0.0",
  "bindPort": 1080,
  "routeRules": [
    { "host": "192.168.33.0/24", "port": null },
    { "host": "service.internal", "port": 443 }
  ],
  "allowRemoteBind": true,
  "label": "Host network SOCKS5"
}
```

在容器或独立机器上运行的 MCP agent 无法访问桌面主机上绑定的监听端口。`tunnel_request` 就是为这种场景提供的数据面：它从桌面主机出发，通过一条已存在且属于当前 MCP Client 的 PortMate 主机路由发送一次有界原始 TCP 请求，并把响应字节以标准 Base64 原样返回，全程不依赖主机侧监听端口。固定 `local` 路由使用其配置目标；动态 SOCKS5 路由必须提供 `targetHost`/`targetPort` 并执行该隧道的 `routeRules`。只有创建该主机路由的 MCP Client 才能经它发送请求，每次调用都是一次 `tunnel` scope 写操作，带独立审计记录，也可按授权配置逐次确认：

```json
{
  "tunnelId": "2a24...route-id",
  "encoding": "base64",
  "data": "R0VUIC9oZWFsdGh6IEhUVFAvMS4xDQpIb3N0OiBkZXZpY2UuaW50ZXJuYWwNCg0K",
  "timeoutMs": 10000,
  "closeWrite": true
}
```

动态路由需额外传 `"targetHost"` 与 `"targetPort"` 指定 SOCKS5 目标。`closeWrite` 默认 `true`，写完请求后会半关闭写出方向，便于 HTTP 等请求/响应服务识别请求结束；对需要持续发送、以 `timeoutMs` 收尾的协议可设为 `false`。请求载荷上限 4 MiB，响应读取到远端关闭或 `timeoutMs`（100 ms 至 30 s）到期为止；结果包含 `sentBytes`、`receivedBytes`、`responseBase64`、`truncated` 与 `timedOut`。

`tunnel_request` 是一次 TCP 请求/响应数据面，不是长连接文件流。MCP Agent 如果能访问 PortMate 主机监听端口，应直接连接返回的 `bindPort`，使用普通 TCP/SFTP 客户端或 SOCKS5 客户端进行流式传输；无法访问监听端口时，文件应使用 `begin_content_upload`/`append_content_upload`/`start_transfer` 的分片流程。

udp_request 通过已有且属于当前 Client 的 PortMate-host 路由发送一个 UDP 数据报并等待一个响应数据报，单个数据报最多 65507 字节，超时范围为 100 ms 至 30 s。它可以承载单个 TFTP、QUIC 或 DTLS 包，但不会维护这些协议的连接状态，也不是 SOCKS5 UDP ASSOCIATE 控制通道；需要完整文件传输时使用 start_transfer 的 TFTP 或分片上传流程。

## 构建

前端生产构建：

```bash
npm run build
```

桌面安装包构建：

```bash
npm run desktop:build
```

在 Linux 上配置 MinGW-w64 工具链和 Windows GNU `libsodium.a` 后，可交叉构建未签名的
Windows GNU x86_64 便携包：

```bash
npm run desktop:build:windows-gnu
```

原生安装包位于 `target/release/bundle/`。Windows GNU 便携构建生成
`target/release-artifacts/PortMate-0.1.19-windows-x86_64-portable.zip`，并在同一目录
保留解压后的文件夹；设置 `CARGO_TARGET_DIR` 时改用指定的 target 根目录。
完整解压 ZIP 后运行 `portmate.exe`，保留同目录的 `portmate-mcp.exe`、
`WebView2Loader.dll` 和许可文件的原有位置。Windows 需要安装 Microsoft Edge WebView2 Runtime。

正式发布前必须在目标平台执行 [RELEASE.md](./RELEASE.md) 中的安装、升级、回滚、签名和产物校验，不应把一次本地源码构建直接视为可发布安装包。

## 验证

常规开发门禁：

```bash
npm test
npm run build
npm run test:release-source
npm run test:release-upgrade
npm run test:rustfmt
cargo test --locked --workspace --features portmate/test-probes
cargo clippy --locked --workspace --all-targets -- -D warnings
```

重点兼容门禁：

```bash
npm run test:terminal-compat
npm run test:vttest-compat
npm run test:tmux-workflow
npm run test:tmux-version-compat
npm run test:workspace-ui
npm run test:ssh-server-compat
npm run test:ssh-gssapi-compat
npm run test:tcp-telnet-server-compat
```

MCP 客户端矩阵：

```bash
npm run test:mcp-stdio-client
npm run test:mcp-http-client
npm run test:mcp-typescript-client
npm run test:mcp-python-client
npm run test:mcp-go-client
npm run test:mcp-rust-client
npm run test:mcp-ruby-client
npm run test:mcp-java-client
npm run test:mcp-kotlin-client
npm run test:mcp-csharp-client
npm run test:mcp-swift-client
npm run test:mcp-sdk-freshness
```

Docker 兼容矩阵、Chrome/Playwright、系统 keyring 和桌面打包测试需要额外工具或对应操作系统。完整发布命令以 [RELEASE.md](./RELEASE.md) 为准。

## 项目结构

```text
PortMate/
├── src/                    React/TypeScript 桌面工作区
├── src-tauri/              Tauri 应用、命令适配与平台集成
│   └── src/
│       ├── backend_application.rs
│       ├── backend_automation.rs
│       ├── backend_security.rs
│       ├── backend_storage.rs
│       └── backend_transport.rs
├── crates/
│   ├── portmate-core/      共享模型、Store、Host Key 与授权策略
│   ├── portmate-mcp/       MCP stdio/HTTP bridge
│   ├── portmate-kdf/       Portable Vault KDF 边界
│   ├── portmate-keyring/   跨平台原生 keyring 边界
│   └── russh-sftp/         项目使用的 SFTP 兼容实现
├── scripts/                生产构建与打包工具
├── test/                 全部测试、测试工具与夹具
└── .github/workflows/      Native CI 与 SDK freshness 工作流
```

Tauri 根 `lib.rs` 只保留模块注册与公开重导出。transport、security、storage、automation 和 application 的实现按各自 owner 维护，避免新的跨领域逻辑重新堆回根模块。

测试统一放在 [`test/`](./test/README.md)：`frontend/` 和 `scripts/` 保存 Vitest
用例，`rust/<package>/` 按包细分 Rust 用例、支持代码、集成测试和探针二进制，
`tooling/`、`compat/`、`fixtures/`、`setup/` 保存运行器及输入数据。Rust 源码只保留
`cfg(test)` 注册和必要的测试挂钩，私有模块访问与已有 Cargo 测试过滤器保持不变。
`npm test` 单独检查测试代码的类型，生产前端构建不再包含测试源码。
`tmp/` 下的本地审查复现不会由常规测试自动发现。

## 数据与隐私

- Profile、自定义脚本、运行状态、授权和索引数据保存在应用数据目录中的 `portmate-store.sqlite3`。
- JSON compatibility snapshot、日志、导出和 IPC endpoint 均使用有界、原子或私有权限写入策略。
- 原始终端日志可能包含敏感业务数据；只在确有需要时启用 Raw 日志，并在分享诊断包前检查脱敏范围。
- MCP 读取结果会移除凭据引用和本地敏感路径；写操作仍需权限，并记录来源 Client ID、动作、会话和最终结果。
- 漏洞请通过 GitHub Security Advisory 私下报告，不要在公开 issue 中提交凭据、私钥、生产主机名或未脱敏 Store。

更多说明见 [SECURITY.md](./SECURITY.md)。

## 已知限制

- 当前不是完整的 WindTerm 或 Bitvise 替代品，也没有正式稳定版本承诺。
- 真实 Microsoft Active Directory GSSAPI/PAC 尚待实证；当前 Samba 结果只代表 AD-compatible 协议覆盖。
- Windows OpenSSH 远端 Sysmon、真实 macOS/FreeBSD SSH/SFTP/SCP/remote-forward 仍需外部主机证据。
- 物理串口/USB 串口和 Modem 的断电、拔插及线路状态矩阵不能由虚拟 PTY 完全替代。
- Windows Authenticode、Apple Developer ID 与 notarization 凭据尚未用于最终发布产物。
- MCP HTTP 不提供内置 TLS。

这些限制不会用模拟结果替代。当前边界和所需资源持续记录在 [PROGRESS.md](./PROGRESS.md#剩余外部验证门槛)。

## 相关文档

- [PLAN.md](./PLAN.md)：产品目标与关键设计
- [PROGRESS.md](./PROGRESS.md)：实际实现、兼容矩阵与剩余门槛
- [RELEASE.md](./RELEASE.md)：发布检查清单
- [SECURITY.md](./SECURITY.md)：安全策略、依赖例外与漏洞报告

## 参与贡献

提交改动前请：

1. 先确认行为属于现有模块边界，避免无关重构。
2. 为用户可见行为或协议边界添加对应测试。
3. 运行与改动范围相称的前端、Rust 和兼容门禁。
4. 不提交真实凭据、私钥、Token、生产 Store、未脱敏日志或签名材料。
5. 对较大的协议、存储格式或安全策略变更先创建 issue 说明兼容性和迁移方案。

## 致谢

PortMate 的工作区和交互设计参考了 WindTerm，SSH 信任与密钥管理思路参考了 Bitvise 和 OpenSSH。终端使用 xterm.js，桌面框架使用 Tauri，默认等宽字体为 JetBrains Mono。

## 许可证

PortMate 使用 [Apache License 2.0](./LICENSE)。随应用分发的 JetBrains Mono 使用 SIL Open Font License 1.1，许可证位于 [THIRD_PARTY_LICENSES/JetBrainsMono-OFL.txt](./THIRD_PARTY_LICENSES/JetBrainsMono-OFL.txt)。
