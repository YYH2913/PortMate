# EasyTier integration / EasyTier 集成

## English

PortMate includes the unmodified [EasyTier 2.6.4](https://github.com/EasyTier/EasyTier/releases/tag/v2.6.4)
core and CLI inside the desktop executable. Windows/Linux x64 and macOS ARM64
installers, portable archives and signed updater packages all carry this payload.
The EasyTier core needs no separate download or system service. Windows additionally
requires the user’s separately licensed Npcap installation (see below).
Networking starts only when requested by the user.

### Configuration and operation

Open **Tools → EasyTier networking**. The layout follows the official
[configuration](https://github.com/EasyTier/EasyTier/blob/v2.6.4/assets/config-page.png)
and [running-status](https://github.com/EasyTier/EasyTier/blob/v2.6.4/assets/running-page.png)
screens. Enter matching network names and secrets on each device, select DHCP or
a static virtual IPv4, and choose a networking method:

- **Public server** selects the official TCP or UDP `public.easytier.top:11010` endpoint.
- **Manual connection** accepts up to 32 peer addresses, with add/remove controls.
- **Standalone** starts without outbound peers; other devices join via this device's listener.

Public peers are added only when selected. Upstream NAT discovery may still contact
STUN servers. **Advanced settings** contains the hostname, address mode, listeners,
MTU and latency preference. Clearing all listeners disables inbound connections.
UPnP port mapping and relaying for unrelated networks are disabled.

DHCP and static mode request administrator approval when EasyTier needs a virtual
adapter. Windows uses UAC, macOS uses the system administrator dialog, and Linux
uses polkit. Linux requires a desktop authentication agent and access to
`/dev/net/tun`. If you dismiss the prompt, click **Connect network** to retry.
**Relay only** avoids creating an adapter, so local SSH and other applications cannot
use a virtual IP from that mode.

**Connect network** prepares the built-in core locally, starts it as an owned child
process and opens **Running status**. This page shows the local node, connected
peers, routes, latency, cumulative traffic and redacted logs. For a connection
started by the authorization dialog, the page shows peer IDs and omits peer IP,
route, latency and traffic details. The local node is
excluded from the peer count. A single configuration is saved; **New configuration**
resets the draft, which replaces saved settings only on Save or Connect.

Closing the dialog keeps the network running. **Disconnect network**, normal PortMate
exit and verified updater preparation stop the owned process tree. No separate
service or automatic restart outside PortMate is installed.

### Built-in runtime and source builds

The first connection writes the embedded, target-specific core, CLI and required
Windows Wintun/WinDivert files into a private `easytier/builtin-2.6.4-<payload-id>/` directory
under PortMate's application data. Every subsequent start verifies file sizes,
SHA-256 hashes and executable permissions; missing or altered files are restored
from the built-in payload. An intact runtime is reused. Preparing the bundled
payload needs no network connection; first-time Npcap setup on Windows is separate. Early development settings containing an external binary
directory migrate to the built-in core.

The Tauri development and production build hooks run `npm run easytier:prepare`.
This build-time command caches the official archive and checks the pinned SHA-256
in `src-tauri/easytier-manifest.json`; the Rust build checks the archive again and
embeds only required files. Unsupported targets or missing/mismatched archives fail
the desktop build. No incomplete desktop package is produced silently.

For direct desktop Cargo builds, run `npm run easytier:prepare` first. Add
`-- --target x86_64-pc-windows-gnu` for a Windows cross build, for example.
An offline builder can import an already downloaded, matching archive using
`-- --archive /absolute/path/to/archive.zip`; subsequent builds reuse the verified cache.
Archives and generated executables are ignored by Git. Headless library builds
using `--no-default-features` do not require this payload; tests can explicitly
enable the `bundled-easytier` feature without the desktop window runtime.

### Secrets, control and licensing

Saved settings contain no network secret. Enter the secret on each start; the form
clears it after successful launch. The core reads a temporary configuration in a
private directory (0700 directory and 0600 file on Unix), which normal stop/exit
removes. The authorized helper uses its own administrator-only working directory.
Abrupt power loss or forced termination of the helper can leave
this file behind. Status responses omit the raw core configuration; logs redact
credentials. The management RPC uses a random loopback port, accepts only loopback
addresses and verifies the expected instance identity on queries. For connections
launched by the authorization dialog, the helper rejects all management RPC clients
and gets status from the core’s console events.

The built-in EasyTier executables remain separate processes, unmodified and
independent of PortMate's Rust libraries. EasyTier uses
[LGPL-3.0](../licenses/EasyTier-LGPL-3.0.txt), incorporating
[GPL-3.0](../licenses/GPL-3.0.txt). Both texts and the matching
[upstream source reference](https://github.com/EasyTier/EasyTier/tree/v2.6.4)
are embedded and written alongside the runtime. Installer and portable resources
also expose these texts, the integration notice and the separate Wintun/WinDivert
licenses without starting networking. PortMate retains its Apache-2.0 license.
PortMate is an independent integration, not an official EasyTier or Nmap product
and not endorsed by them. See [the full attribution notice](../licenses/EasyTier-NOTICE.txt).

### Windows: Npcap is not bundled

Npcap (by the Nmap Project) is **not** LGPL software and is not included in PortMate
installers, portable packages or embedded payloads. Its Packet.dll is excluded even
though it occurs in the upstream EasyTier ZIP. Windows loads Packet.dll before
the EasyTier 2.6.4 core reads its configuration, so relay mode also needs the
local Npcap installation. This dependency applies only to Windows.

In **Component settings**, review the official [Npcap EULA](https://github.com/nmap/npcap/blob/v1.90/LICENSE)
and [download source](https://npcap.com/#download). Click **Download and install Npcap**
and confirm the download. PortMate downloads the pinned 1.90 installer directly
from `https://npcap.com/dist/npcap-1.90.exe`, with a size/deadline limit and no redirects,
and verifies SHA-256, Windows Authenticode and the Nmap/Insecure.Com publisher.
After verification, a second confirmation opens the official installer. If you
decline, **Open interactive installer** resumes setup using the verified download.
Review the EULA and driver options in the installer and confirm Windows UAC yourself.
After completion, click **Recheck installation**; restart Windows if requested.
Cancelling or failing setup never starts networking. An already installed copy is reused.

Detection uses the native Windows system directory, not PATH, the current directory
or a downloaded DLL. The installed Packet.dll is signature-checked, pinned against
replacement and loaded directly from its official installation, without another disk
copy. Core/CLI children use an explicit system-only DLL search path; a conflicting
WinPcap/Packet.dll in a higher-priority Windows search directory is rejected.
An active official installer remains independent:
PortMate does not terminate it halfway through driver changes, and app updates wait
for the user to finish or cancel it. A cancelled download cleans its temporary files.

Read the EULA before downloading: Npcap's terms state that downloading, installing
or using it constitutes agreement. Continue only if you agree and qualify.
Its free license normally permits five
installations, with specified exceptions; users must meet its applicable deployment
limits and any separately required [OEM authorization](https://npcap.com/oem/).
PortMate does not grant redistribution or silent-install rights and does not install
Npcap automatically at startup, from an MCP request, or during CI tests.

Use EasyTier only for lawful purposes and only on networks/devices you are authorized
to connect to and administer, as stated in the upstream [responsible-use notice](https://github.com/EasyTier/EasyTier/blob/main/README_CN.md).

## 中文

PortMate 将未修改的 [EasyTier 2.6.4](https://github.com/EasyTier/EasyTier/releases/tag/v2.6.4)
核心、CLI 和必要运行库内置到桌面可执行程序。Windows/Linux x64 与 macOS ARM64 的安装包、
便携版和自动更新包均包含 EasyTier 核心，无需选择程序目录或安装系统服务；Windows
另需由用户单独安装 Npcap。组网由用户主动启动。

### 配置与使用

打开 **工具 → EasyTier 组网**，填写各设备相同的网络名称与密钥，设置 DHCP 或静态虚拟 IPv4，
选择公共服务器、手动连接或独立组网。公共节点仅在明确选择后添加，EasyTier 的 NAT 探测仍可能访问 STUN。
高级设置提供设备名称、地址模式、监听地址、MTU 和低延迟优先；清空监听地址会关闭入站监听，
UPnP 端口映射和其他网络的中继转发默认关闭。

点击 **连接组网** 会从本地准备内置核心、启动托管子进程并进入 **运行状态**，显示本机信息、
对等节点、路由、延迟、累计收发量与脱敏日志。当前保存一份配置，“新建配置”重置草稿，保存或连接后才替换。
关闭窗口后网络继续运行；断开、正常退出 PortMate 或准备安装已验证的更新时停止托管进程树。

DHCP 和静态地址模式创建虚拟网卡时会按需请求系统授权。Windows 使用 UAC，macOS 使用系统管理员对话框，
Linux 使用 polkit，需要运行桌面认证代理并能访问 `/dev/net/tun`。取消授权后可重新点击「连接组网」。
仅中继模式无需网卡或授权，本机 SSH 等应用也无法通过该模式的虚拟 IP 访问组网。
通过授权对话框启动的组网显示节点 ID 和脱敏日志，节点地址、路由、延迟和流量明细暂不可用。

### 内置组件与源码构建

首次连接将内置核心、CLI、Windows 的 Wintun/WinDivert 文件写入应用数据目录下的
`easytier/builtin-2.6.4-<payload-id>/`。每次启动校验大小、SHA-256 与可执行权限，
缺失或修改时从内置内容恢复，完整文件直接复用。准备内置内容无需网络；Windows 首次安装 Npcap 是独立流程。早期开发版本的外部目录配置自动迁移到内置核心。

Tauri 开发和生产构建自动运行 `npm run easytier:prepare`，构建阶段缓存官方归档，
校验 `src-tauri/easytier-manifest.json` 中的固定 SHA-256，Rust 再次校验后仅嵌入所需文件。
不支持的平台或缺失、损坏的归档会使桌面构建失败，避免输出不包含核心的安装包。
直接使用 Cargo 构建桌面程序前先执行该命令；交叉编译可加 `-- --target <Rust triple>`，
离线构建可加 `-- --archive /绝对路径/官方归档.zip` 导入已下载的同版文件。
归档和生成文件不加入 Git。`--no-default-features` 的无界面库构建无需组件；测试可单独开启
`bundled-easytier` 功能验证内置核心。

### 密钥与许可

偏好配置不保存网络密钥，每次启动需重新填写，启动成功后输入框清空。
运行期私有临时配置正常停止时删除。Unix 目录权限为 0700，密钥文件为 0600。提权后台使用单独的管理员专用目录，
强制结束后台进程或断电可能留下临时文件。日志密钥脱敏。普通连接的管理 RPC 只监听随机本机回环端口
并核对实例身份。系统授权启动的后台拒绝所有管理 RPC 客户端，从核心的控制台事件获取状态。

内置上游程序作为独立进程执行，未链接到 PortMate 的 Rust 库中。EasyTier 遵循 LGPL-3.0
（包含 GPL-3.0 条款），两份许可文本与对应源码链接一并内置，并写入运行目录。
安装包和便携包的第三方资源目录也直接提供许可文本及[完整引用声明](../licenses/EasyTier-NOTICE.txt)，
不必先启动组网。PortMate 自身仍使用 Apache-2.0，不代表 EasyTier、Nmap/Npcap 或 WireGuard 官方产品或其背书。

### Windows：Npcap 独立安装

Npcap 由 Nmap Project 提供，**并非 LGPL 软件**。PortMate 安装包、便携包和内置载荷均
不包含 Npcap 或 Packet.dll；即使上游 EasyTier ZIP 内带有该 DLL，也会在构建时排除。
Windows 会在 EasyTier 2.6.4 核心读取配置前加载 Packet.dll，因此仅中继模式也要求本机安装 Npcap。
这项依赖仅适用于 Windows。

进入组件设置，阅读 [Npcap 自身许可](https://github.com/nmap/npcap/blob/v1.90/LICENSE) 与
[官方下载来源](https://npcap.com/#download)。点击「下载并安装 Npcap」并确认下载后，仅从
`https://npcap.com/dist/npcap-1.90.exe` 获取固定版本安装器，限制大小与超时、禁止跳转，
核对 SHA-256、Windows Authenticode 和 Nmap/Insecure.Com 发布者。校验通过后再次确认即可打开官方安装器。
如果取消打开，可点击「打开交互式安装器」继续使用已校验的下载。
请在安装时自行确认 EULA、驱动选项与 Windows UAC。安装结束后重新检测，按要求重启 Windows。
取消或失败不会自动开始组网；已安装时复用本机组件。

检测仅使用 Windows 原生系统目录，不搜索 PATH、当前目录或网上拆出的 DLL。
本机 Packet.dll 通过签名校验并锁定后，直接从官方安装目录加载，不再创建磁盘副本。
核心/CLI 使用显式的系统 DLL 搜索路径；Windows 优先搜索目录中如有冲突的 WinPcap/Packet.dll，
将拒绝启动并提示修复安装。官方安装器是独立进程，
PortMate 不会在其修改驱动时强杀它；应用更新需先完成或取消该安装器。取消下载会清理临时文件。

下载前请阅读 Npcap EULA：其条款规定下载、安装或使用即表示同意；仅在同意并符合许可时继续。
免费许可通常最多允许五台安装（另有明确例外），
使用者须遵守适用范围及部署限制，需要时另行获得 [OEM 授权](https://npcap.com/oem/)。
PortMate 不授予再分发或静默安装权利，不在启动、MCP 调用或 CI 测试中自动安装 Npcap。

仅将组网用于合法用途，遵守适用法律法规，并确保已获授权连接和管理相关网络及设备；
参见上游[使用规范](https://github.com/EasyTier/EasyTier/blob/main/README_CN.md)。
