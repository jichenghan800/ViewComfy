import { NextResponse } from "next/server";

function isProtectionEnabled() {
  return Boolean(process.env.SETTINGS_PASSWORD && process.env.SETTINGS_PASSWORD.trim() !== "");
}

export async function GET() {
  return NextResponse.json({ enabled: isProtectionEnabled() });
}

export async function POST(request: Request) {
  const enabled = isProtectionEnabled();
  if (!enabled) {
    return NextResponse.json({ ok: true, enabled: false }, { status: 200 });
  }

  try {
    const body = await request.json().catch(() => ({})) as { password?: string };
    const provided = body?.password || "";
    if (provided === process.env.SETTINGS_PASSWORD) {
      return NextResponse.json({ ok: true, enabled: true }, { status: 200 });
    }
    return NextResponse.json({ ok: false, error: "invalid_password" }, { status: 401 });
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_request" }, { status: 400 });
  }
}
