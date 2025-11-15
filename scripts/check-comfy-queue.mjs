#!/usr/bin/env node
/**
 * Quick probe for ComfyUI /queue/status.
 * - Reads COMFYUI_API_URL and COMFYUI_SECURE from environment
 * - Fetches queue status with timeout (default 7000ms)
 * - Prints counts and exits 0 if total >= threshold (default 40), else 1
 *
 * Usage:
 *   node scripts/check-comfy-queue.mjs --threshold 40 --timeout 7000
 */

const argv = process.argv.slice(2);
function getArg(name, def) {
  const idx = argv.findIndex(a => a === `--${name}`);
  if (idx >= 0 && argv[idx + 1]) return argv[idx + 1];
  const kv = argv.find(a => a.startsWith(`--${name}=`));
  if (kv) return kv.split("=")[1];
  return def;
}

import fs from "node:fs";
import path from "node:path";

function loadDotEnv() {
  try {
    const p = path.join(process.cwd(), ".env");
    const txt = fs.readFileSync(p, "utf8");
    for (const line of txt.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*\"?([^"]*)\"?\s*$/);
      if (m) {
        const k = m[1]; const v = m[2];
        if (!process.env[k]) process.env[k] = v;
      }
    }
  } catch { /* ignore */ }
}

loadDotEnv();

const threshold = Number(getArg("threshold", process.env.COMFY_CHECK_THRESHOLD || 40));
const timeoutMs = Number(getArg("timeout", process.env.COMFY_STATUS_TIMEOUT_MS || 7000));
const secure = (process.env.COMFYUI_SECURE || "false").toLowerCase() === "true";
const base = getArg("api", process.env.COMFYUI_API_URL || "127.0.0.1:8188");
const httpBase = secure ? "https://" : "http://";
const url = `${httpBase}${base}/queue/status`;

function withTimeout(ms, signal) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  const clear = () => clearTimeout(timer);
  return { signal: controller.signal, clear };
}

async function main() {
  try {
    const { signal, clear } = withTimeout(timeoutMs);
    let res = await fetch(url, { method: "GET", cache: "no-store", signal });
    clear();
    let js;
    if (!res.ok) {
      // Fallback to /queue for legacy deployments
      const legacy = url.replace(/\/queue\/status$/, "/queue");
      const { signal: s2, clear: c2 } = withTimeout(timeoutMs);
      res = await fetch(legacy, { method: "GET", cache: "no-store", signal: s2 });
      c2();
      if (!res.ok) {
        console.error(JSON.stringify({ ok: false, error: `HTTP ${res.status}`, url: legacy }, null, 2));
        process.exit(2);
      }
      js = await res.json();
    } else {
      js = await res.json();
    }
    const queueArr = Array.isArray(js.queue) ? js.queue : (Array.isArray(js.queue_pending) ? js.queue_pending : []);
    const runningArr = Array.isArray(js.running) ? js.running : (Array.isArray(js.queue_running) ? js.queue_running : []);
    const queue = queueArr.length;
    const running = runningArr.length;
    const total = queue + running;
    const out = { url, queue, running, total, threshold, ok: total >= threshold };
    console.log(JSON.stringify(out, null, 2));
    process.exit(total >= threshold ? 0 : 1);
  } catch (e) {
    const err = e && typeof e === "object" ? e : { message: String(e) };
    const timeout = err && err.name === "AbortError";
    console.error(JSON.stringify({ ok: false, error: timeout ? "timeout" : (err.message || "network error"), url, timeoutMs }, null, 2));
    process.exit(2);
  }
}

main();
