import { type NextRequest, NextResponse } from "next/server";
import path from "node:path";
import fs from "node:fs/promises";

const RUNS_DIR = path.join(process.cwd(), "runs");

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const runId = searchParams.get("runId");
  if (!runId) {
    return NextResponse.json({ error: "runId is required" }, { status: 400 });
  }
  try {
    const metaPath = path.join(RUNS_DIR, runId, "meta.json");
    const raw = await fs.readFile(metaPath, "utf8");
    const meta = JSON.parse(raw);

    // Probe ComfyUI queue status
    let comfyReachable = false;
    let queueLen = 0;
    let runningLen = 0;
    let positionExact: number | null = null;
    let ownState: "running" | "queued" | "unknown" = "unknown";
    let probe: { type?: "timeout" | "http" | "network"; status?: number; message?: string } | undefined = undefined;
    try {
      const secure = process.env.COMFYUI_SECURE === "true";
      const base = process.env.COMFYUI_API_URL || "127.0.0.1:8188";
      const httpBase = secure ? "https://" : "http://";
      const url = `${httpBase}${base}/queue/status`;
      // Timeout can be tuned via env; default to 7000ms to be resilient under load
      const timeoutMs = Number(process.env.COMFY_STATUS_TIMEOUT_MS || 7000);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      let res = await fetch(url, { method: "GET", cache: "no-store", signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) {
        const js = await res.json();
        comfyReachable = true;
        const queueArr = (js && (Array.isArray(js.queue) ? js.queue : (Array.isArray(js.queue_pending) ? js.queue_pending : []))) || [];
        const runningArr = (js && (Array.isArray(js.running) ? js.running : (Array.isArray(js.queue_running) ? js.queue_running : []))) || [];
        queueLen = queueArr.length;
        runningLen = runningArr.length;

        // Compute exact position if we know promptId
        const promptId: string | undefined = meta?.promptId;
        if (promptId) {
          // helper to read id from different shapes
          const getId = (it: any): string | undefined => {
            if (!it) return undefined;
            if (typeof it === "string") return it;
            if (typeof it === "object") {
              if (typeof it.prompt_id === "string") return it.prompt_id;
              if (it.prompt && typeof it.prompt.prompt_id === "string") return it.prompt.prompt_id;
              if (typeof it.id === "string") return it.id;
            }
            return undefined;
          };
          const runningIds = runningArr.map(getId).filter(Boolean) as string[];
          const queueIds = queueArr.map(getId).filter(Boolean) as string[];
          const idxRunning = runningIds.indexOf(promptId);
          if (idxRunning !== -1) {
            positionExact = 1; // currently executing
            ownState = "running";
          } else {
            const idxQueue = queueIds.indexOf(promptId);
            if (idxQueue !== -1) {
              positionExact = runningIds.length + idxQueue + 1; // 1-based including currently running slots
              ownState = "queued";
            } else {
              positionExact = null; // not in queue; maybe finished or evicted
              ownState = "unknown";
            }
          }
        }
      } else {
        // Try legacy endpoint /queue (seen in some deployments)
        const legacyUrl = `${httpBase}${base}/queue`;
        const controller2 = new AbortController();
        const timer2 = setTimeout(() => controller2.abort(), timeoutMs);
        res = await fetch(legacyUrl, { method: "GET", cache: "no-store", signal: controller2.signal });
        clearTimeout(timer2);
        if (res.ok) {
          const js = await res.json();
          comfyReachable = true;
          const queueArr = (js && (Array.isArray(js.queue) ? js.queue : (Array.isArray(js.queue_pending) ? js.queue_pending : []))) || [];
          const runningArr = (js && (Array.isArray(js.running) ? js.running : (Array.isArray(js.queue_running) ? js.queue_running : []))) || [];
          queueLen = queueArr.length;
          runningLen = runningArr.length;
        } else {
          // HTTP error from ComfyUI
          probe = { type: "http", status: res.status, message: `HTTP ${res.status}` };
        }
      }
    } catch (e: unknown) {
      comfyReachable = false;
      const err = e as { name?: string; message?: string };
      if (err?.name === "AbortError") {
        probe = { type: "timeout", message: "request timeout" };
      } else {
        probe = { type: "network", message: err?.message || "network error" };
      }
    }

    return NextResponse.json(
      {
        ...meta,
        comfy: {
          reachable: comfyReachable,
          queue: queueLen,
          running: runningLen,
          position: positionExact,
          state: ownState,
          probe,
        },
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json({ error: "run not found" }, { status: 404 });
  }
}
