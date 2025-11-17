import { type NextRequest, NextResponse } from "next/server";
import path from "node:path";
import fs from "node:fs/promises";

const RUNS_DIR = path.join(process.cwd(), "runs");

export async function POST(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const runId = searchParams.get("runId");
  if (!runId) {
    return NextResponse.json({ error: "runId is required" }, { status: 400 });
  }
  const metaPath = path.join(RUNS_DIR, runId, "meta.json");
  let metaRaw: string;
  try {
    metaRaw = await fs.readFile(metaPath, "utf8");
  } catch {
    return NextResponse.json({ error: "run not found" }, { status: 404 });
  }
  let meta = JSON.parse(metaRaw) as {
    promptId?: string;
    clientId?: string;
    status?: string;
    [key: string]: unknown;
  };

  if (meta.status === "error" && meta.error === "cancelled") {
    return NextResponse.json(
      {
        ok: true,
        promptId: meta.promptId,
        clientId: meta.clientId,
        alreadyCancelled: true,
      },
      { status: 200 }
    );
  }

  let promptId = meta?.promptId;
  if (!promptId) {
    const waitUntil = Date.now() + 2000; // wait up to 2s for prompt to be persisted
    while (!promptId && Date.now() < waitUntil) {
      await new Promise((resolve) => setTimeout(resolve, 150));
      try {
        metaRaw = await fs.readFile(metaPath, "utf8");
        meta = JSON.parse(metaRaw) as typeof meta;
        promptId = meta.promptId;
      } catch {
        break;
      }
    }
  }

  if (!promptId) {
    return NextResponse.json({ error: "promptId missing for run" }, { status: 409 });
  }

  const secure = process.env.COMFYUI_SECURE === "true";
  const base = process.env.COMFYUI_API_URL || "127.0.0.1:8188";
  const httpBase = secure ? "https://" : "http://";
  const timeoutMs = Number(process.env.COMFY_CANCEL_TIMEOUT_MS || 7000);

  const postWithTimeout = async (url: string, body: Record<string, unknown>) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      return { ok: res.ok, status: res.status };
    } catch (e: unknown) {
      const err = e as { name?: string };
      const isTimeout = err?.name === "AbortError";
      return { ok: false, status: isTimeout ? 408 : 0 };
    } finally {
      clearTimeout(timer);
    }
  };

  const fetchQueueSnapshot = async (): Promise<{ queue: unknown[]; running: unknown[] }> => {
    const empty = { queue: [] as unknown[], running: [] as unknown[] };
    // Try /queue/status first
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const res = await fetch(`${httpBase}${base}/queue/status`, { method: "GET", cache: "no-store", signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) {
        const js = await res.json();
        const queueArr = (js && (Array.isArray(js.queue) ? js.queue : (Array.isArray(js.queue_pending) ? js.queue_pending : []))) || [];
        const runningArr = (js && (Array.isArray(js.running) ? js.running : (Array.isArray(js.queue_running) ? js.queue_running : []))) || [];
        return { queue: queueArr, running: runningArr };
      }
    } catch { /* ignore */ }
    // Fallback /queue
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const res = await fetch(`${httpBase}${base}/queue`, { method: "GET", cache: "no-store", signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) {
        const js = await res.json();
        const queueArr = (js && (Array.isArray(js.queue) ? js.queue : (Array.isArray(js.queue_pending) ? js.queue_pending : []))) || [];
        const runningArr = (js && (Array.isArray(js.running) ? js.running : (Array.isArray(js.queue_running) ? js.queue_running : []))) || [];
        return { queue: queueArr, running: runningArr };
      }
    } catch { /* ignore */ }
    return empty;
  };

  const extractPromptId = (it: unknown): string | undefined => {
    if (!it) return undefined;
    if (typeof it === "string") return it;
    if (Array.isArray(it)) {
      // tuple case: [number, prompt_id, prompt, extra_data, outputs_to_execute, sensitive]
      const pid = it[1];
      if (typeof pid === "string") return pid;
    }
    if (typeof it === "object") {
      const obj = it as { [k: string]: unknown };
      if (typeof obj.prompt_id === "string") return obj.prompt_id;
      if (obj.prompt && typeof (obj.prompt as { prompt_id?: unknown }).prompt_id === "string") {
        return (obj.prompt as { prompt_id?: string }).prompt_id;
      }
      if (typeof obj.id === "string") return obj.id;
    }
    return undefined;
  };

  const extractClientIdMatch = (it: unknown): string | undefined => {
    if (!meta.clientId) return undefined;
    if (Array.isArray(it)) {
      const extra = it[3];
      if (extra && typeof extra === "object" && (extra as { client_id?: unknown }).client_id === meta.clientId) {
        return extractPromptId(it);
      }
    }
    if (typeof it === "object" && it) {
      const obj = it as { [k: string]: unknown };
      if (obj.extra_data && typeof obj.extra_data === "object" && (obj.extra_data as { client_id?: unknown }).client_id === meta.clientId) {
        return extractPromptId(it);
      }
    }
    return undefined;
  };

  const snapshot = await fetchQueueSnapshot();

  const targetPromptIds = new Set<string>();
  targetPromptIds.add(promptId);
  // Also collect by clientId to clean up any lingering prompts from previous instances
  for (const item of [...snapshot.queue, ...snapshot.running]) {
    const byClient = extractClientIdMatch(item);
    if (byClient) targetPromptIds.add(byClient);
  }

  const targetIdsArr = Array.from(targetPromptIds).filter(Boolean);
  // Remove from pending queue (if present)
  const queueRes = targetIdsArr.length > 0
    ? await postWithTimeout(`${httpBase}${base}/queue`, { delete: targetIdsArr })
    : { ok: false, status: 0 };

  // Interrupt if currently running
  let interruptedAny = false;
  for (const pid of targetIdsArr) {
    const res = await postWithTimeout(`${httpBase}${base}/interrupt`, { prompt_id: pid });
    interruptedAny = interruptedAny || res.ok;
  }

  const cancelled = queueRes.ok || interruptedAny;
  if (!cancelled) {
    return NextResponse.json({ error: "failed to cancel prompt in ComfyUI queue" }, { status: 502 });
  }

  const next = { ...meta, status: "error", error: "cancelled", cancelledAt: Date.now() };
  await fs.writeFile(metaPath, JSON.stringify(next, null, 2), "utf8");
  return NextResponse.json(
    {
      ok: true,
      promptId,
      clientId: meta?.clientId,
      queueDeleted: queueRes.ok,
      interrupted: interruptedAny,
      targets: targetIdsArr,
    },
    { status: 200 }
  );
}

export async function GET(request: NextRequest) {
  return POST(request);
}
