import { spawnSync } from "node:child_process";
import { closeSync, mkdtempSync, openSync, readFileSync, readSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { findAppImageRuntimeSize } from "../../scripts/appimage-runtime.mjs";

// Fully updated Ubuntu 22.04 LTS uses glibc 2.35 and the GCC 12 libstdc++ ABI.
const maximum = { GLIBC: "2.35", GLIBCXX: "3.4.30", CXXABI: "1.3.13" };
const namedVersions = new Set(["CXXABI_TM_1", "CXXABI_FLOAT128"]);
const elfMagic = Buffer.from([0x7f, 0x45, 0x4c, 0x46]);

export function appImageAbiViolations(readelfOutput) {
  const needs = readelfOutput.split(/^Version needs section[^\n]*$/m)[1] ?? "";
  return [...new Set(Array.from(needs.matchAll(/\bName: ((?:GLIBCXX|GLIBC|CXXABI)_\S+)/g), ([, name]) => name)
    .filter((name) => {
      if (namedVersions.has(name)) return false;
      const [family, version] = name.split("_");
      if (!/^\d+(?:\.\d+)*$/.test(name.slice(family.length + 1))) return true;
      const actual = version.split(".").map(Number);
      const limit = maximum[family].split(".").map(Number);
      for (let index = 0; index < Math.max(actual.length, limit.length); index += 1) {
        const difference = (actual[index] ?? 0) - (limit[index] ?? 0);
        if (difference !== 0) return difference > 0;
      }
      return false;
    }))];
}

function run(command, args) {
  const result = spawnSync(command, args, {
    encoding: "utf8",
    env: { ...process.env, LC_ALL: "C" },
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} failed for ${args.at(-1)}: ${result.stderr.trim()}`);
  }
  return result.stdout;
}

function isElf(path) {
  const fd = openSync(path, "r");
  try {
    const magic = Buffer.alloc(4);
    return readSync(fd, magic, 0, magic.length, 0) === magic.length && magic.equals(elfMagic);
  } finally {
    closeSync(fd);
  }
}

function main() {
  if (process.platform !== "linux" || process.arch !== "x64") {
    throw new Error("The AppImage ABI check requires x86_64 Linux");
  }
  const project = fileURLToPath(new URL("../../", import.meta.url));
  const { version } = JSON.parse(readFileSync(join(project, "package.json"), "utf8"));
  const target = resolve(project, process.env.CARGO_TARGET_DIR || "target");
  const image = resolve(process.env.PORTMATE_APPIMAGE_PATH
    || join(target, "release/bundle/appimage", `PortMate_${version}_amd64.AppImage`));
  const temporary = mkdtempSync(join(tmpdir(), "portmate-appimage-abi-"));
  const appDir = join(temporary, "appdir");
  try {
    // Extract with squashfs-tools so an incompatible runtime can still be inspected.
    run("unsquashfs", ["-quiet", "-no-progress", "-d", appDir, "-o", String(findAppImageRuntimeSize(image)), image]);
    const files = readdirSync(appDir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
      .filter(isElf)
      .sort();
    for (const executable of ["portmate", "portmate-mcp"]) {
      if (!files.includes(join(appDir, "usr/bin", executable))) throw new Error(`AppImage is missing ${executable}`);
    }
    const failures = [];
    for (const path of [image, ...files]) {
      const unsupported = appImageAbiViolations(run("readelf", ["--wide", "--version-info", path]));
      if (unsupported.length) {
        const name = path === image ? "AppImage runtime" : path.slice(appDir.length + 1);
        failures.push(`${name}: ${unsupported.join(", ")}`);
      }
    }
    if (failures.length) {
      throw new Error(`AppImage requires symbols outside the Ubuntu 22.04 ABI:\n${failures.join("\n")}`);
    }
    console.log(`Ubuntu 22.04 ABI verified for the AppImage runtime and ${files.length} ELF files (${JSON.stringify(maximum)})`);
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
