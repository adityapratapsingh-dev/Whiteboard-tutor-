import { NextResponse } from "next/server";
import { buildExplainMessages } from "@/lib/prompt";
import { chat, envKeys, GroqError } from "@/lib/groq";
import { demoAside } from "@/lib/demo";
import { extractJson, type Lesson } from "@/lib/lesson";
import { clientId, rateLimit } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

type Body = {
  question?: unknown;
  lessonTitle?: unknown;
  stepSay?: unknown;
  stepCaption?: unknown;
  boardContext?: unknown;
};

function badRequest(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

function normalizeAside(raw: unknown): { say: string; caption: string } {
  const obj = raw as { say?: unknown; caption?: unknown };
  const say = typeof obj.say === "string" ? obj.say.trim().slice(0, 700) : "";
  const caption = typeof obj.caption === "string" ? obj.caption.trim().slice(0, 180) : "";
  if (!say) throw new Error("The explanation had no words.");
  return { say, caption: caption || say.slice(0, 120) };
}

export async function POST(req: Request) {
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return badRequest("Send a JSON body.");
  }

  const question = typeof body.question === "string" ? body.question.trim().slice(0, 800) : "";
  if (!question) return badRequest("Ask a question first.");

  const lessonTitle = typeof body.lessonTitle === "string" ? body.lessonTitle.slice(0, 200) : "";
  const stepSay = typeof body.stepSay === "string" ? body.stepSay.slice(0, 1200) : "";
  const stepCaption = typeof body.stepCaption === "string" ? body.stepCaption.slice(0, 300) : "";
  const boardContext = typeof body.boardContext === "string" ? body.boardContext.slice(0, 4000) : "";

  const headerKey = (req.headers.get("x-groq-key") || "").trim();
  if (headerKey && (headerKey.length < 20 || /\s/.test(headerKey))) {
    return badRequest("That Groq key doesn't look right. Copy it from console.groq.com/keys.", 401);
  }
  const keys = headerKey ? [headerKey] : envKeys();
  const usingServerKey = !headerKey;
  const limit = Number(process.env.TUTOR_RATE_LIMIT) || 20;
  const rl = rateLimit(`explain:${clientId(req)}`, usingServerKey ? limit * 2 : limit * 4, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: `Easy there. Try again in ${rl.retryAfter}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfter), "Cache-Control": "no-store" } },
    );
  }

  const currentStep: Lesson | null = stepSay || stepCaption
    ? {
        title: lessonTitle || "This lesson",
        greeting: "",
        mode: "new",
        takeaway: "",
        steps: [{ say: stepSay || stepCaption, caption: stepCaption, board: [], keep: false, wait: 0 }],
      }
    : null;

  if (!keys.length) {
    return NextResponse.json(
      { aside: demoAside(question, currentStep, 0), demo: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const messages = buildExplainMessages({ question, lessonTitle, stepSay, stepCaption, boardContext });

  try {
    const result = await chat({ apiKeys: keys, messages, json: true, maxTokens: 700, temperature: 0.6 });
    return NextResponse.json(
      { aside: normalizeAside(extractJson(result.text)), model: result.model },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    if (err instanceof GroqError) {
      const status = err.status === 401 || err.status === 403 ? 401 : err.status === 429 ? 429 : 502;
      const message =
        status === 401
          ? "Groq rejected that key. Check it in Settings — keys start with gsk_."
          : status === 429
            ? "Groq is rate-limiting this key. Give it a few seconds."
            : err.message;
      if (status !== 401) {
        return NextResponse.json(
          { aside: demoAside(question, currentStep, 0), demo: true, warning: message },
          { headers: { "Cache-Control": "no-store" } },
        );
      }
      return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
    }
    console.error("explain route failed", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { aside: demoAside(question, currentStep, 0), demo: true, warning: "I couldn't reach the model, so here's the short version." },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
}
