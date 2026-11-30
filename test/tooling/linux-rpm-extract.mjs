import { spawnSync } from "node:child_process";
import { closeSync, mkdirSync, openSync } from "node:fs";

export function extractLinuxRpm(archive, destination, {
  environment = process.env,
  run = spawnSync,
} = {}) {
  mkdirSync(destination, { recursive: true });
  // rpm-rs omits the legacy archive-size tag. rpm2cpio 4.18 compares its
  // output size against that absent tag and exits 1 even for a valid payload.
  // rpm2archive reads the actual RPM entries. Use its stdin/stdout mode:
  // RPM 4.17 writes a sibling tar file when it receives a filename.
  const rpmFd = openSync(archive, "r");
  let payload;
  try {
    payload = run("rpm2archive", ["-n", "-"], {
      env: environment,
      stdio: [rpmFd, "pipe", "pipe"],
      encoding: null,
      maxBuffer: 256 * 1024 * 1024,
    });
  } finally {
    closeSync(rpmFd);
  }
  assertResult("rpm2archive", payload);
  const unpack = run("tar", ["--extract", "--file", "-", "--no-same-owner", "--same-permissions"], {
    cwd: destination,
    env: environment,
    input: payload.stdout,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  assertResult("tar", unpack);
}

function assertResult(command, result) {
  if (result.error) throw result.error;
  if (result.signal || result.status !== 0) {
    throw new Error(`${command} failed: ${result.signal ?? `exit code ${result.status ?? 1}`}${result.stderr?.length ? `\n${result.stderr}` : ""}`);
  }
}
