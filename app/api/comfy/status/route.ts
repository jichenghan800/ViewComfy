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
    try {
      const secure = process.env.COMFYUI_SECURE === "true";
      const base = process.env.COMFYUI_API_URL || "127.0.0.1:8188";
      const httpBase = secure ? "https://" : "http://";
      const url = `${httpBase}${base}/queue/status`;
      const res = await fetch(url, { method: "GET", cache: "no-store" });
      if (res.ok) {
        const js = await res.json();
        comfyReachable = true;
        if (js) {
          queueLen = Array.isArray(js.queue) ? js.queue.length : 0;
          runningLen = Array.isArray(js.running) ? js.running.length : 0;
        }
      }
    } catch {
      comfyReachable = false;
    }

    return NextResponse.json(
      {
        ...meta,
        comfy: {
          reachable: comfyReachable,
          queue: queueLen,
          running: runningLen,
        },
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json({ error: "run not found" }, { status: 404 });
  }
}
