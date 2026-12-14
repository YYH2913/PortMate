import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const server = await createServer({ server: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  await server.listen();
  const url = `http://127.0.0.1:${server.httpServer.address().port}/test/fixtures/easytier/ui.html`;
  browser = await chromium.launch({ executablePath: process.env.PORTMATE_CHROME || "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox"] });
  async function pageFor(mode = "desktop", viewport = { width: 1200, height: 850 }, locale = "en") {
    const page = await browser.newPage({ viewport });
    await page.addInitScript(mode => {
      if (mode === "browser") return;
      const config = { networkName: "PortMate", hostname: "", addressMode: "dhcp", virtualIpv4: "", peers: [], listeners: ["tcp://0.0.0.0:11010", "udp://0.0.0.0:11010"], latencyFirst: false, mtu: 1360 };
      window.calls = [];
      window.network = { config, componentReady: true, componentVersion: "2.6.4", elevationNeeded: true, status: { phase: "idle", pid: null, virtualIpv4: "", hostname: "", peers: [], logs: [], error: null, limitedStatus: false } };
      if (mode === "windows") window.network.npcap = { required: true, installed: false, phase: "missing", downloaded: 0, total: null, installerVersion: "1.90", downloadUrl: "https://npcap.com/dist/npcap-1.90.exe", licenseUrl: "https://github.com/nmap/npcap/blob/v1.90/LICENSE", error: null };
      window.__TAURI_INTERNALS__ = {
        transformCallback: () => 1, unregisterCallback() {},
        async invoke(command, args) {
          window.calls.push(command);
          if (command === "easy_tier_status") return structuredClone(window.network);
          if (command === "download_npcap_installer") {
            // Simulates native consent and a local fixture transfer; never
            // downloads, installs Npcap, accepts its EULA or triggers UAC in CI.
            if (window.declineNpcapDownload) throw { code: "cancelled", detail: "native consent declined" };
            assertEmptyArgs(args);
            window.network.npcap.phase = "downloading";
            window.network.npcap.total = 100;
            await new Promise(resolve => { window.finishNpcapDownload = resolve; });
            window.finishNpcapDownload = null;
            if (window.rejectNpcapVerification) {
              window.network.npcap.phase = "failed";
              throw { code: "npcap-verification", detail: "fixture signature mismatch" };
            }
            window.network.npcap.phase = "downloaded";
            window.network.npcap.downloaded = 100;
            return structuredClone(window.network.npcap);
          }
          if (command === "cancel_npcap_download") {
            // Simulate a cancellation arriving after the backend verified the
            // download but before the frontend receives the response.
            window.finishNpcapDownload?.();
            return null;
          }
          if (command === "launch_npcap_installer") {
            assertEmptyArgs(args);
            if (window.declineNpcapLaunch) throw { code: "cancelled", detail: "native install confirmation declined" };
            window.network.npcap.phase = "installing";
            return structuredClone(window.network.npcap);
          }
          if (command === "recheck_npcap") {
            window.network.npcap.phase = window.network.npcap.installed ? "detected" : "missing";
            return structuredClone(window.network.npcap);
          }
          if (command === "save_easy_tier_config") {
            if ("networkSecret" in args.config) throw Error("secret persisted in configuration");
            window.network.config = args.config;
            return structuredClone(window.network);
          }
          if (command === "start_easy_tier") {
            window.lastStart = args;
            if (window.failStart) throw { code: "component-missing", detail: "missing" };
            await new Promise(resolve => { window.startFinished = resolve; });
            if (window.cancelAuthorization) throw { code: "authorization-cancelled", detail: "user cancelled" };
            window.network.config = args.config;
            window.network.status.phase = "starting";
            return structuredClone(window.network);
          }
          if (command === "stop_easy_tier") {
            window.network.status = { ...window.network.status, phase: "idle", pid: null, peers: [], virtualIpv4: "" };
            return structuredClone(window.network);
          }
          throw Error(`Unexpected command ${command}`);
        },
      };
      function assertEmptyArgs(args) { if (Object.keys(args ?? {}).length) throw Error("frontend must not supply download URLs, paths or installer switches"); }
    }, mode);
    await page.goto(`${url}?lang=${locale}`);
    return page;
  }
  const page = await pageFor();
  const dialog = page.getByRole("dialog", { name: "EasyTier networking" });
  const connect = dialog.getByRole("button", { name: "Connect network", exact: true });
  await dialog.getByText("Disconnected", { exact: true }).waitFor();
  assert(await connect.isDisabled());
  await dialog.getByRole("button", { name: "Public server", exact: true }).click();
  assert.equal(await dialog.getByLabel("Peer addresses", { exact: true }).inputValue(), "tcp://public.easytier.top:11010");
  await dialog.getByRole("button", { name: "Manual connection", exact: true }).click();
  await dialog.getByLabel("Network name", { exact: true }).fill("Private lab");
  await dialog.getByLabel("Network secret", { exact: true }).fill("test-only-password");
  await dialog.getByRole("button", { name: "Show secret", exact: true }).click();
  assert.equal(await dialog.getByLabel("Network secret", { exact: true }).getAttribute("type"), "text");
  await dialog.getByRole("button", { name: "Hide secret", exact: true }).click();
  await dialog.getByLabel("Peer addresses 1", { exact: true }).fill("udp://192.168.1.20:11010");
  await dialog.getByRole("button", { name: "Add address", exact: true }).click();
  await dialog.getByLabel("Peer addresses 2", { exact: true }).fill("tcp://192.168.1.21:11010");
  await dialog.getByRole("button", { name: "Remove address 2", exact: true }).click();
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await page.waitForFunction(() => window.network.config.networkName === "Private lab");
  assert.equal(await page.evaluate(() => JSON.stringify(window.network.config).includes("test-only-password")), false);
  await connect.dblclick();
  await page.waitForFunction(() => window.lastStart);
  assert.equal(await page.evaluate(() => window.calls.filter(command => command === "start_easy_tier").length), 1);
  assert.equal(await page.evaluate(() => window.lastStart.networkSecret), "test-only-password");
  await dialog.getByRole("button", { name: "Waiting for system authorization…" }).waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await page.evaluate(() => document.body.dataset.closed), undefined, "busy start must not be dismissed");
  await page.evaluate(() => window.startFinished());
  await dialog.getByRole("button", { name: "Disconnect network" }).waitFor();
  assert.equal(await dialog.getByRole("tab", { name: "2 Running status" }).getAttribute("aria-selected"), "true");
  await dialog.getByRole("tab", { name: "1 Configure network" }).click();
  assert.equal(await dialog.getByLabel("Network secret", { exact: true }).inputValue(), "");
  assert(await dialog.getByLabel("Network name", { exact: true }).isDisabled());
  await dialog.getByRole("tab", { name: "2 Running status" }).click();
  await page.evaluate(() => {
    window.network.status = { ...window.network.status, phase: "running", virtualIpv4: "10.10.10.2", hostname: "local-device", peers: [{ id: "12", hostname: "Router", ipv4: "10.10.10.3", route: "p2p", latency: "2.10", received: "24.1 KiB", sent: "8.2 KiB", protocol: "udp" }], logs: ["Peer connected", "[network credentials omitted]"] };
  });
  await dialog.getByRole("button", { name: "Refresh", exact: true }).click();
  await dialog.getByText("Connected · 1 peer(s)", { exact: true }).waitFor();
  await dialog.getByText("Router", { exact: true }).waitFor();
  await mkdir(resolve("tmp/easytier-review"), { recursive: true });
  await page.screenshot({ path: resolve("tmp/easytier-review/network-connected.png") });
  await dialog.getByRole("button", { name: "Disconnect network" }).click();
  await dialog.getByText("Disconnected", { exact: true }).waitFor();
  await dialog.getByRole("button", { name: "Settings", exact: true }).click();
  await dialog.getByText("EasyTier 2.6.4 is built into PortMate.", { exact: true }).waitFor();
  assert.equal(await dialog.getByRole("button", { name: /download|install component/i }).count(), 0);
  assert.equal(await dialog.getByRole("textbox").count(), 0, "built-in networking must not require an external program directory");
  await page.evaluate(() => { window.failStart = true; });
  await dialog.getByRole("tab", { name: "1 Configure network" }).click();
  await dialog.getByLabel("Network secret", { exact: true }).fill("retry-secret");
  await connect.click();
  await dialog.getByRole("alert").getByText(/bundled EasyTier core is unavailable/).waitFor();
  await dialog.getByRole("tab", { name: "2 Running status" }).click();
  await dialog.getByRole("button", { name: "Refresh", exact: true }).click();
  assert(await dialog.getByRole("alert").isVisible(), "a periodic refresh must not erase action errors");
  await dialog.getByRole("tab", { name: "1 Configure network" }).click();
  await dialog.locator("summary").click();
  await dialog.getByLabel("Address mode", { exact: true }).selectOption("static");
  await dialog.getByLabel("Virtual IPv4", { exact: true }).fill("127.0.0.1");
  assert(await connect.isDisabled());
  await dialog.getByLabel("Address mode", { exact: true }).selectOption("relay");
  await dialog.getByText(/Local applications cannot connect through a virtual IP/).waitFor();
  await page.close();

  const cancelled = await pageFor();
  const cancelledDialog = cancelled.getByRole("dialog");
  const retry = cancelledDialog.getByRole("button", { name: "Connect network", exact: true });
  const secret = cancelledDialog.getByLabel("Network secret", { exact: true });
  await secret.fill("retry-test-fixture");
  await cancelled.evaluate(() => { window.cancelAuthorization = true; });
  await retry.click();
  await cancelledDialog.getByRole("button", { name: "Waiting for system authorization…" }).waitFor();
  await cancelled.waitForFunction(() => typeof window.startFinished === "function");
  await cancelled.evaluate(() => { window.startFinished(); window.startFinished = null; });
  await cancelledDialog.getByRole("alert").getByText(/Authorization was cancelled/).waitFor();
  assert.equal(await secret.inputValue(), "retry-test-fixture");
  assert(await retry.isEnabled());
  await cancelled.evaluate(() => { window.cancelAuthorization = false; });
  await retry.click();
  await cancelled.waitForFunction(() => typeof window.startFinished === "function");
  await cancelled.evaluate(() => window.startFinished());
  await cancelledDialog.getByRole("button", { name: "Disconnect network", exact: true }).waitFor();
  await cancelled.close();

  for (const viewport of [{ width: 560, height: 620 }, { width: 1100, height: 540 }]) {
    const compact = await pageFor("desktop", viewport);
    await compact.getByRole("dialog").waitFor();
    assert(await compact.getByRole("dialog").evaluate(element => {
      const rect = element.getBoundingClientRect();
      return rect.top >= 0 && rect.bottom <= innerHeight && element.scrollWidth <= element.clientWidth;
    }), "the dialog must fit and scroll within compact viewports");
    assert(await compact.locator(".easytier-actions").evaluate(element => {
      const rect = element.getBoundingClientRect();
      return rect.top >= 0 && rect.bottom <= innerHeight;
    }), "network actions must remain visible without scrolling");
    await compact.screenshot({ path: resolve(`tmp/easytier-review/network-${viewport.width}.png`) });
    await compact.close();
  }
  const chinese = await pageFor("desktop", { width: 1200, height: 850 }, "zh");
  await chinese.getByRole("button", { name: "手动连接", exact: true }).click();
  await chinese.getByLabel("网络名称", { exact: true }).fill("PortMate Lab");
  await chinese.getByLabel("对等节点地址 1", { exact: true }).fill("tcp://192.168.1.20:11010");
  await chinese.screenshot({ path: resolve("tmp/easytier-review/network-config-zh.png") });
  await chinese.evaluate(() => {
    window.network.config.networkName = "PortMate Lab";
    window.network.componentReady = true;
    window.network.status = { phase: "running", virtualIpv4: "10.144.144.2", hostname: "PortMate-PC", peers: [{ id: "12", hostname: "Dragino", ipv4: "10.144.144.3", route: "p2p", latency: "1.42", received: "24.1 KiB", sent: "8.2 KiB", protocol: "udp" }], logs: [] };
  });
  await chinese.getByRole("tab", { name: "2 运行状态" }).click();
  await chinese.getByRole("button", { name: "刷新", exact: true }).click();
  await chinese.getByText("Dragino", { exact: true }).waitFor();
  await chinese.screenshot({ path: resolve("tmp/easytier-review/network-running-zh.png") });
  await chinese.getByRole("tab", { name: "2 运行状态" }).focus();
  await chinese.keyboard.press("Home");
  assert.equal(await chinese.getByRole("tab", { name: "1 配置网络" }).getAttribute("aria-selected"), "true");
  await chinese.getByRole("button", { name: "设置", exact: true }).click();
  await chinese.screenshot({ path: resolve("tmp/easytier-review/network-settings-zh.png") });
  await chinese.close();
  const preview = await pageFor("browser");
  await preview.getByText("EasyTier networking is available in the desktop application.", { exact: true }).waitFor();
  assert(await preview.getByRole("button", { name: "Connect network", exact: true }).isDisabled());
  await preview.close();
  const windows = await pageFor("windows");
  const win = windows.getByRole("dialog");
  const setupButton = win.getByRole("button", { name: "Set up Npcap", exact: true });
  await setupButton.waitFor();
  assert.equal(await windows.evaluate(() => window.calls.filter(command => command.includes("npcap")).length), 0, "mounting must not download or launch anything");
  // Npcap setup must be available even while the network draft is invalid.
  await win.getByLabel("Network name", { exact: true }).fill("");
  await setupButton.click();
  const setup = win.getByRole("region", { name: "Set up Npcap", exact: true });
  const download = setup.getByRole("button", { name: "Download and install Npcap 1.90…", exact: true });
  const launch = setup.getByRole("button", { name: "Open interactive installer…", exact: true });
  const setupReady = () => windows.waitForFunction(() => document.querySelector(".npcap-controls .primary")?.disabled === false);
  assert.equal(await launch.count(), 0, "installer must not be offered before download verification");
  assert((await setup.innerText()).includes("its terms treat downloading, installing or using as agreement"));
  assert(!(await setup.innerText()).includes("does not accept the license"));
  assert.equal(await setup.getByRole("link", { name: "Npcap EULA", exact: true }).getAttribute("href"), "https://github.com/nmap/npcap/blob/v1.90/LICENSE");
  assert.equal(await setup.getByRole("link", { name: "Official downloads", exact: true }).getAttribute("rel"), "noopener noreferrer");
  await windows.evaluate(() => { window.declineNpcapDownload = true; });
  await download.click();
  await windows.waitForFunction(() => window.calls.includes("download_npcap_installer"));
  await setupReady();
  assert.equal(await windows.evaluate(() => window.calls.includes("launch_npcap_installer")), false, "declining download must not launch setup");
  await windows.evaluate(() => { window.declineNpcapDownload = false; });
  await windows.evaluate(() => { window.rejectNpcapVerification = true; });
  await download.dblclick();
  await windows.waitForFunction(() => window.finishNpcapDownload);
  await setup.getByRole("progressbar", { name: "Npcap download progress" }).waitFor();
  assert(await download.isDisabled(), "only one download may be pending");
  assert.equal(await windows.evaluate(() => window.calls.filter(command => command === "download_npcap_installer").length), 2);
  await windows.evaluate(() => window.finishNpcapDownload());
  await win.getByRole("alert").getByText(/signature or publisher verification failed/).waitFor();
  await setupReady();
  assert.equal(await windows.evaluate(() => window.calls.includes("launch_npcap_installer")), false, "failed verification must not request launch");
  await windows.evaluate(() => { window.rejectNpcapVerification = false; });
  await download.click();
  await setup.getByRole("button", { name: "Cancel", exact: true }).click();
  await launch.waitFor();
  await setupReady();
  assert.equal(await windows.evaluate(() => window.calls.includes("launch_npcap_installer")), false, "late cancellation must not request launch");

  // A fresh setup action advances directly to the native install confirmation
  // and lets the user resume from the verified installer if they decline.
  await windows.evaluate(() => {
    Object.assign(window.network.npcap, { phase: "missing", downloaded: 0, total: null });
    window.declineNpcapLaunch = true;
  });
  await download.click();
  await windows.waitForFunction(() => window.finishNpcapDownload);
  await windows.evaluate(() => window.finishNpcapDownload());
  await windows.waitForFunction(() => window.calls.filter(command => command === "launch_npcap_installer").length === 1);
  await launch.waitFor();
  await setupReady();
  assert.equal(await windows.evaluate(() => window.network.npcap.phase), "downloaded");
  const downloadCount = await windows.evaluate(() => window.calls.filter(command => command === "download_npcap_installer").length);
  await windows.evaluate(() => { window.declineNpcapLaunch = false; });
  await launch.click();
  await setup.getByText(/Complete or cancel the official installer/).waitFor();
  assert.equal(await windows.evaluate(() => window.calls.filter(command => command === "download_npcap_installer").length), downloadCount, "resuming must reuse the verified download");
  assert(await download.isDisabled());
  assert(await setup.getByRole("button", { name: "Recheck installation", exact: true }).isDisabled());
  assert.equal(await windows.evaluate(() => window.calls.includes("start_easy_tier")), false);
  await windows.evaluate(() => { window.network.npcap.phase = "completed"; window.network.npcap.installed = true; });
  await setup.getByText(/Installer closed successfully/).waitFor();
  await setup.getByRole("button", { name: "Recheck installation", exact: true }).click();
  await setup.getByText(/Detected locally; signature/).waitFor();
  assert.equal(await windows.evaluate(() => window.calls.includes("start_easy_tier")), false, "installation or recheck must not connect automatically");
  await windows.setViewportSize({ width: 560, height: 620 });
  assert(await win.evaluate(element => { const rect = element.getBoundingClientRect(); return rect.top >= 0 && rect.bottom <= innerHeight && element.scrollWidth <= element.clientWidth; }));
  await windows.screenshot({ path: resolve("tmp/easytier-review/npcap-setup-windows.png") });
  await windows.close();
  const winZh = await pageFor("windows", { width: 1100, height: 720 }, "zh");
  await winZh.getByRole("button", { name: "设置", exact: true }).click();
  await winZh.getByRole("region", { name: "配置 Npcap", exact: true }).waitFor();
  await winZh.screenshot({ path: resolve("tmp/easytier-review/npcap-setup-windows-zh.png") });
  await winZh.close();
  console.log("EasyTier UI passed: networking, privacy, compact layouts, attribution and separate Npcap download and launch confirmations in a single setup flow. Npcap and UAC were mocked.");
} finally {
  await browser?.close();
  await server.close();
}
