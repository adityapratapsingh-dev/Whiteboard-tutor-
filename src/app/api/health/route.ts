import { NextResponse } from "next/server";
import { envKeys, hasServerKey, verifyKey, GroqError } from "@/lib/groq";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    {
      ok: true,
      serverKey: hasServerKey(),
      demo: !hasServerKey(),
      tts: !!(process.env.GROQ_TTS_MODEL || hasServerKey()),
      version: "1.0.0",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(req: Request) {
  const headerKey = (req.headers.get("x-groq-key") || "").trim();
  const key = headerKey || envKeys()[0];
  if (!key) return NextResponse.json({ ok: false, error: "No key to test." }, { status: 400 });
  try {
    const models = await verifyKey(key);
    return NextResponse.json(
      { ok: true, models, serverKey: hasServerKey() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    const message = err instanceof GroqError ? err.message : "That key could not be verified.";
    return NextResponse.json({ ok: false, error: message }, { status: 401 });
  }
}
