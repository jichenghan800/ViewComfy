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
  try {
    const metaPath = path.join(RUNS_DIR, runId, "meta.json");
    const raw = await fs.readFile(metaPath, "utf8");
    const meta = JSON.parse(raw);
    const next = { ...meta, status: "error", error: "cancelled" };
    await fs.writeFile(metaPath, JSON.stringify(next, null, 2), "utf8");
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch {
    return NextResponse.json({ error: "run not found" }, { status: 404 });
  }
}

export async function GET(request: NextRequest) {
  return POST(request);
}
