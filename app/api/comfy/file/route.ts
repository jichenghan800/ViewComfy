import { type NextRequest, NextResponse } from "next/server";
import path from "node:path";
import fs from "node:fs/promises";
import mime from "mime-types";

const RUNS_DIR = path.join(process.cwd(), "runs");

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const runId = searchParams.get("runId");
  const name = searchParams.get("name");
  if (!runId || !name) {
    return NextResponse.json({ error: "runId and name are required" }, { status: 400 });
  }
  try {
    const fpath = path.join(RUNS_DIR, runId, "files", name);
    const data = await fs.readFile(fpath);
    const contentType = mime.lookup(name) || "application/octet-stream";
    return new NextResponse(data, {
      status: 200,
      headers: {
        "Content-Type": String(contentType),
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "file not found" }, { status: 404 });
  }
}

