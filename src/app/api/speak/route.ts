import { NextResponse } from "next/server";
import { envKeys, synthesize } from "@/lib/groq";
import { clientId, rateLimit } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req: Request) {
  let body: { text?: unknown; voice?: unknown };
  try {
    body = (await req.json()) as { text?: unknown; voice?: unknown };
  } catch {
    return NextResponse.json({ error: "Send a JSON body." }, { status: 400 });
  }
  const text = typeof body.text === "string" ? body.text.trim().slice(0, 1200) : "";
  if (!text) return NextResponse.json({ error: "Nothing to say." }, { status: 400 });

  const rl = rateLimit(`speak:${clientId(req)}`, 60, 60_000);
  if (!rl.ok) return NextResponse.json({ error: "Too many voice requests." }, { status: 429 });

  const headerKey = (req.headers.get("x-groq-key") || "").trim();
  const keys = headerKey ? [headerKey] : envKeys();
  if (!keys.length) {
    return NextResponse.json({ error: "no_key", fallback: true }, { status: 503 });
  }

  const voice = typeof body.voice === "string" ? body.voice.slice(0, 40) : undefined;
  for (const key of keys) {
    const result = await synthesize({ apiKey: key, text, voice });
    if (result) {
      return new Response(result.audio, {
        headers: {
          "Content-Type": result.contentType,
          "Cache-Control": "private, max-age=3600",
          "X-Voice": result.voice,
        },
      });
    }
  }
  return NextResponse.json({ error: "tts_unavailable", fallback: true }, { status: 503 });
}
