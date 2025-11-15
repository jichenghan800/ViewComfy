#!/usr/bin/env node
/**
 * Integration probe for Next /api/comfy/status
 * - Ensures a dummy runs/<runId>/meta.json exists (so API returns 200)
 * - Calls http://localhost:<PORT>/api/comfy/status?runId=<runId>
 * - Prints comfy queue/running/position/state and exits 0 if total >= threshold (default 40), else 1
 *
 * Usage:
 *   node scripts/check-next-status.mjs --threshold 40 --port 9188 --runId test-run
 */
import fs from "node:fs/promises";
import path from "node:path";

const argv = process.argv.slice(2);
function getArg(name, def) {
  const idx = argv.findIndex(a => a === `--${name}`);
  if (idx >= 0 && argv[idx + 1]) return argv[idx + 1];
  const kv = argv.find(a => a.startsWith(`--${name}=`));
  if (kv) return kv.split("=")[1];
  return def;
}

const threshold = Number(getArg("threshold", process.env.COMFY_CHECK_THRESHOLD || 40));
const port = Number(getArg("port", process.env.PORT || 9188));
const runId = String(getArg("runId", "test-run"));
const base = `http://localhost:${port}`;

async function ensureMeta() {
  const runsDir = path.join(process.cwd(), "runs", runId);
  const metaPath = path.join(runsDir, "meta.json");
  try {
    await fs.mkdir(runsDir, { recursive: true });
  } catch { /* ignore */ }
  // Minimal meta file
  const meta = {
    runId,
    status: "running",
    createdAt: Date.now()
  };
  await fs.writeFile(metaPath, JSON.stringify(meta, null, 2), "utf8");
  return metaPath;
}

async function main() {
  try {
    await ensureMeta();
    const url = `${base}/api/comfy/status?runId=${encodeURIComponent(runId)}`;
    const res = await fetch(url, { method: "GET", cache: "no-store" });
    if (!res.ok) {
      console.error(JSON.stringify({ ok: false, error: `HTTP ${res.status}`, url }, null, 2));
      process.exit(2);
    }
    const js = await res.json();
    const comfy = js?.comfy || {};
    const queue = Number(comfy.queue || 0);
    const running = Number(comfy.running || 0);
    const total = queue + running;
    const out = { url, queue, running, total, threshold, reachable: !!comfy.reachable, probe: comfy.probe || null, ok: total >= threshold };
    console.log(JSON.stringify(out, null, 2));
    process.exit(total >= threshold ? 0 : 1);
  } catch (e) {
    console.error(JSON.stringify({ ok: false, error: String(e) }, null, 2));
    process.exit(2);
  }
}

main();

