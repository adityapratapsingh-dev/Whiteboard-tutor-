import { NextResponse } from "next/server";
import { buildMessages, type ChatTurn } from "@/lib/prompt";
import { chat, envKeys, GroqError } from "@/lib/groq";
import { demoLesson } from "@/lib/demo";
import { extractJson, LessonError, normalizeLesson, type Lesson } from "@/lib/lesson";
import { clientId, rateLimit } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Body = {
  question?: unknown;
  history?: unknown;
  boardContext?: unknown;
  extend?: unknown;
};

const lessonCache = new Map<string, { at: number; lesson: Lesson; model: string }>();
const CACHE_TTL = 15 * 60 * 1000;

function badRequest(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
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

  const history: ChatTurn[] = Array.isArray(body.history)
    ? body.history
        .filter((t): t is ChatTurn => !!t && typeof t === "object" && (t as ChatTurn).role !== undefined)
        .map((t) => ({
          role: (t.role === "assistant" ? "assistant" : "user") as "user" | "assistant",
          content: String(t.content ?? "").slice(0, 600),
        }))
        .slice(-6)
    : [];
  const boardContext = typeof body.boardContext === "string" ? body.boardContext.slice(0, 6000) : "";
  const extend = body.extend === true;

  const headerKey = (req.headers.get("x-groq-key") || "").trim();
  if (headerKey && (headerKey.length < 20 || /\s/.test(headerKey))) {
    return badRequest("That Groq key doesn't look right. Copy it from console.groq.com/keys.", 401);
  }
  const keys = headerKey ? [headerKey] : envKeys();
  const usingServerKey = !headerKey;
  const limit = Number(process.env.TUTOR_RATE_LIMIT) || 20;
  const rl = rateLimit(`tutor:${clientId(req)}`, usingServerKey ? limit : limit * 3, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: `Easy there. Try again in ${rl.retryAfter}s, or add your own key in Settings.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfter), "Cache-Control": "no-store" } },
    );
  }

  if (!keys.length) {
    return NextResponse.json(
      { lesson: demoLesson(question), model: "preview", demo: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const cacheKey = `${question.toLowerCase()}|${extend ? boardContext.slice(0, 200) : ""}`;
  if (!extend && history.length === 0) {
    const hit = lessonCache.get(cacheKey);
    if (hit && Date.now() - hit.at < CACHE_TTL) {
      return NextResponse.json(
        { lesson: hit.lesson, model: hit.model, cached: true },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  const messages = buildMessages({ question, history, boardContext, extend });

  try {
    let result = await chat({ apiKeys: keys, messages, json: true, maxTokens: 5200, temperature: 0.7 });
    let lesson: Lesson;
    try {
      lesson = normalizeLesson(extractJson(result.text));
    } catch {
      // One cheap repair attempt: models occasionally add prose or a stray
      // comma even in JSON mode.
      const repair = await chat({
        apiKeys: keys,
        messages: [
          ...messages,
          { role: "assistant", content: result.text.slice(0, 6000) },
          {
            role: "user",
            content:
              "That was not valid JSON for the lesson schema. Reply with ONLY the corrected JSON object. Keep the same content, fix the syntax, and include title, greeting, mode, steps, takeaway.",
          },
        ],
        json: true,
        maxTokens: 5200,
        temperature: 0.2,
      });
      result = repair;
      lesson = normalizeLesson(extractJson(result.text));
    }

    if (!extend && history.length === 0) {
      if (lessonCache.size > 120) lessonCache.clear();
      lessonCache.set(cacheKey, { at: Date.now(), lesson, model: result.model });
    }

    return NextResponse.json(
      { lesson, model: result.model, usage: result.usage },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    if (err instanceof GroqError) {
      const status = err.status === 401 || err.status === 403 ? 401 : err.status === 429 ? 429 : 502;
      const message =
        status === 401
          ? "Groq rejected that key. Check it in Settings — keys start with gsk_."
          : status === 429
            ? "Groq is rate-limiting this key. Give it a few seconds, or try another key."
            : err.message;
      // Keep the demo usable when the upstream is down, but tell the client.
      if (status !== 401) {
        return NextResponse.json(
          { lesson: demoLesson(question), model: "preview", demo: true, warning: message },
          { status: 200, headers: { "Cache-Control": "no-store" } },
        );
      }
      return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
    }
    if (err instanceof LessonError) {
      return NextResponse.json(
        {
          lesson: demoLesson(question),
          model: "preview",
          demo: true,
          warning: "The model returned a lesson I couldn't read, so here's a preview lesson instead.",
        },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }
    console.error("tutor route failed", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { lesson: demoLesson(question), model: "preview", demo: true, warning: "Something went wrong upstream. Here's a preview lesson." },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }
}
