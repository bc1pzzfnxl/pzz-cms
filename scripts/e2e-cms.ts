/**
 * Run the CMS Playwright suite from a clean local D1/R2 state.
 *
 *   bun run e2e:cms
 *   bun run e2e:cms -- tests/cms/admin.spec.ts
 *
 * The script refuses to run while `bun run dev` is already listening: it owns
 * the workers, resets `.wrangler/state`, starts the local stack, runs the tests,
 * then stops the stack and clears the test data again.
 */
import { closeSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const state = join(root, ".wrangler", "state");
const log = join(tmpdir(), "pzz-cms-e2e-dev.log");
const siteUrl = "http://127.0.0.1:8787/";
const cmsUrl = "http://127.0.0.1:8788/admin/";

const reachable = async (url: string): Promise<boolean> => {
  try {
    await fetch(url, { signal: AbortSignal.timeout(1500) });
    return true;
  } catch {
    return false;
  }
};

if ((await reachable(cmsUrl)) || (await reachable(siteUrl))) {
  console.error("[e2e:cms] The local stack is already running; stop `bun run dev` first.");
  process.exit(1);
}

rmSync(state, { recursive: true, force: true });
mkdirSync(tmpdir(), { recursive: true });
writeFileSync(log, "");
const logFd = openSync(log, "a");

console.log("[e2e:cms] reset local D1/R2");
console.log("[e2e:cms] starting the local stack…");

const dev = Bun.spawn(["bun", "run", "dev"], {
  cwd: root,
  stdin: "ignore",
  stdout: logFd,
  stderr: logFd,
  env: { ...process.env, PZZ_E2E: "1" },
  detached: process.platform !== "win32",
});

let stopped = false;
const stop = async () => {
  if (stopped) return;
  stopped = true;
  if (process.platform === "win32") {
    Bun.spawnSync(["taskkill", "/PID", String(dev.pid), "/T", "/F"], {
      stdout: "ignore",
      stderr: "ignore",
    });
  } else {
    try {
      process.kill(-dev.pid, "SIGTERM");
    } catch {
      dev.kill();
    }
    await Bun.sleep(1500);
    if (dev.exitCode === null) {
      try {
        process.kill(-dev.pid, "SIGKILL");
      } catch {
        dev.kill("SIGKILL");
      }
    }
  }
  closeSync(logFd);
};

const showLog = () => {
  const text = readFileSync(log, "utf8").trim();
  if (!text) return;
  console.error("[e2e:cms] last dev output:");
  console.error(text.split(/\r?\n/).slice(-40).join("\n"));
};

let exitCode = 0;
try {
  const deadline = Date.now() + 240_000;
  while (!(await reachable(cmsUrl))) {
    if (dev.exitCode !== null) throw new Error("the local stack exited before it was ready");
    if (Date.now() > deadline) throw new Error("the local stack did not answer within 4 minutes");
    await Bun.sleep(1000);
  }

  console.log("[e2e:cms] stack ready; running Playwright");
  const args = ["bunx", "playwright", "test", "--project=cms", ...process.argv.slice(2)];
  const tests = Bun.spawn(args, {
    cwd: root,
    stdin: "inherit",
    stdout: "inherit",
    stderr: "inherit",
    env: process.env,
  });
  exitCode = await tests.exited;
} catch (error) {
  console.error(`[e2e:cms] ${error instanceof Error ? error.message : String(error)}`);
  showLog();
  exitCode = 1;
} finally {
  await stop();
  rmSync(state, { recursive: true, force: true });
  console.log("[e2e:cms] stopped the local stack and cleared the test data");
}

process.exit(exitCode);
