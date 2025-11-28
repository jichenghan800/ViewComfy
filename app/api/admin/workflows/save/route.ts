import { type NextRequest, NextResponse } from "next/server";
import path from "node:path";
import fs from "node:fs/promises";
import crypto from "node:crypto";

const ROOT = process.cwd();
const ACTIVE_DIR = path.join(ROOT, "server_workflows", "active");
const ARCHIVE_DIR = path.join(ROOT, "server_workflows", "archive");
const ACTIVE_FILE = path.join(ACTIVE_DIR, "view_comfy.json");

async function ensureDir(dir: string) {
  try {
    await fs.mkdir(dir, { recursive: true });
  } catch {
    // ignore
  }
}

export async function POST(request: NextRequest) {
  try {
    // Optional simple protection using ADMIN_TOKEN. If not set, allow writes.
    const adminToken = process.env.ADMIN_TOKEN;
    if (adminToken) {
      const provided = request.headers.get("x-admin-token") || "";
      if (!provided || provided !== adminToken) {
        return NextResponse.json({ error: "unauthorized" }, { status: 401 });
      }
    }

    // Accept either raw view_comfy.json or wrapped { viewComfyJSON }
    const body = await request.json().catch(() => ({}));
    const viewComfy = body?.viewComfyJSON ?? body;
    if (!viewComfy || typeof viewComfy !== "object" || !Array.isArray(viewComfy.workflows)) {
      return NextResponse.json({ error: "invalid payload: expected view_comfy.json structure" }, { status: 400 });
    }

    try {
      const titles = viewComfy.workflows
        .map((wf: any) => wf?.viewComfyJSON?.title || "")
        .filter((t: string) => t)
        .slice(0, 10);
      // eslint-disable-next-line no-console
      console.info("[workflows/save]", {
        count: viewComfy.workflows.length,
        titles
      });
    } catch {
      // best-effort logging only
    }

    await ensureDir(ACTIVE_DIR);
    await ensureDir(ARCHIVE_DIR);

    // Archive previous active if exists
    try {
      const prev = await fs.readFile(ACTIVE_FILE, "utf8");
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const name = `view_comfy_${stamp}_${crypto.randomUUID()}.json`;
      await fs.writeFile(path.join(ARCHIVE_DIR, name), prev, "utf8");
    } catch {
      // no previous file; ignore
    }

    // Write new active
    await fs.writeFile(ACTIVE_FILE, JSON.stringify(viewComfy, null, 2), "utf8");

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error("Save workflow failed:", e);
    return NextResponse.json({ error: "internal error" }, { status: 500 });
  }
}
