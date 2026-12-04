import { createHash } from "node:crypto";

const GROQ_URL = "https://api.groq.com/openai/v1";
const DEFAULT_MODELS = [
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b",
  "moonshotai/kimi-k2-instruct-0905",
  "qwen/qwen3-32b",
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant",
  "gemma2-9b-it",
];

const NON_CHAT = /whisper|tts|guard|embed|moderation|safety|prompt/i;

export type GroqMessage = { role: "system" | "user" | "assistant"; content: string };

export class GroqError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status = 500, code?: string) {
    super(message);
    this.name = "GroqError";
    this.status = status;
    this.code = code;
  }
}

/** Keys from the environment: comma-separated GROQ_API_KEY plus _2/_3/_4. */
export function envKeys(): string[] {
  const keys: string[] = [];
  const add = (v: string | undefined) => {
    if (!v) return;
    for (const part of v.split(",")) {
      const key = part.trim();
      if (key && !keys.includes(key)) keys.push(key);
    }
  };
  add(process.env.GROQ_API_KEY);
  add(process.env.GROQ_API_KEY_2);
  add(process.env.GROQ_API_KEY_3);
  add(process.env.GROQ_API_KEY_4);
  return keys;
}

export function hasServerKey(): boolean {
  return envKeys().length > 0;
}

export function keyFingerprint(key: string): string {
  return createHash("sha256").update(key).digest("hex").slice(0, 16);
}

const modelCache = new Map<string, { at: number; models: string[] }>();
const MODEL_TTL = 10 * 60 * 1000;

function preferenceRank(model: string, preferred: string[]): number {
  const idx = preferred.indexOf(model);
  if (idx >= 0) return idx;
  if (model.startsWith("openai/gpt-oss")) return 20;
  if (/qwen|kimi|llama|gemma|mixtral|deepseek/.test(model)) return 40;
  return 80;
}

/** Ask Groq which chat models this key can use, then rank them. Cached per key. */
export async function resolveModels(apiKey: string): Promise<string[]> {
  const override = (process.env.GROQ_MODELS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (override.length) return override;

  const fp = keyFingerprint(apiKey);
  const hit = modelCache.get(fp);
  if (hit && Date.now() - hit.at < MODEL_TTL) return hit.models;

  try {
    const res = await fetch(`${GROQ_URL}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(12_000),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`models ${res.status}`);
    const data = (await res.json()) as { data?: { id?: string; active?: boolean }[] };
    const ids = (data.data ?? [])
      .filter((m) => typeof m.id === "string" && m.active !== false && !NON_CHAT.test(m.id))
      .map((m) => m.id as string);
    if (!ids.length) throw new Error("empty model list");
    const models = ids.sort((a, b) => preferenceRank(a, DEFAULT_MODELS) - preferenceRank(b, DEFAULT_MODELS));
    modelCache.set(fp, { at: Date.now(), models });
    return models;
  } catch {
    // Network or permission issue: fall back to a sensible list. The request
    // loop skips models the account cannot use.
    return DEFAULT_MODELS;
  }
}

type CallOptions = {
  apiKeys: string[];
  messages: GroqMessage[];
  maxTokens?: number;
  temperature?: number;
  json?: boolean;
  timeoutMs?: number;
};

type ChatResult = { text: string; model: string; usage?: Record<string, number> };

function safeError(raw: string, status: number): GroqError {
  let message = `Groq returned ${status}.`;
  let code: string | undefined;
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string; code?: string; type?: string } };
    if (parsed.error?.message) message = parsed.error.message;
    code = parsed.error?.code ?? parsed.error?.type;
  } catch {
    if (raw && raw.length < 300) message = raw;
  }
  // Never echo anything that looks like a key.
  message = message.replace(/gsk_[A-Za-z0-9]+/g, "gsk_***");
  return new GroqError(message, status, code);
}

async function postChat(
  apiKey: string,
  body: Record<string, unknown>,
  timeoutMs: number,
): Promise<{ res: Response; raw: string }> {
  const res = await fetch(`${GROQ_URL}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  const raw = await res.text();
  return { res, raw };
}

/**
 * Generate a completion with automatic model + key fallback and JSON-mode
 * fallback. Throws GroqError with a user-safe message.
 */
export async function chat(opts: CallOptions): Promise<ChatResult> {
  const keys = [...new Set(opts.apiKeys.filter(Boolean))];
  if (!keys.length) throw new GroqError("No Groq API key provided.", 401, "no_key");
  const maxTokens = opts.maxTokens ?? 5000;
  const timeoutMs = opts.timeoutMs ?? 60_000;
  const errors: string[] = [];
  let authFailed = false;

  for (const key of keys) {
    const models = await resolveModels(key);
    for (const model of models) {
      const body: Record<string, unknown> = {
        model,
        messages: opts.messages,
        temperature: opts.temperature ?? 0.65,
        top_p: 0.95,
        max_completion_tokens: maxTokens,
        stream: false,
      };
      if (opts.json) body.response_format = { type: "json_object" };
      if (model.includes("gpt-oss")) body.reasoning_effort = "low";

      let { res, raw } = await postChat(key, body, timeoutMs);
      let err = res.ok ? null : safeError(raw, res.status);

      // Some models reject JSON mode or reasoning_effort. Retry without the
      // optional knobs before giving up on the model.
      if (err && res.status === 400 && /response_format|json_object/i.test(err.message) && opts.json) {
        delete body.response_format;
        ({ res, raw } = await postChat(key, body, timeoutMs));
        err = res.ok ? null : safeError(raw, res.status);
      }
      if (err && res.status === 400 && /reasoning_effort|unsupported parameter/i.test(err.message)) {
        delete body.reasoning_effort;
        ({ res, raw } = await postChat(key, body, timeoutMs));
        err = res.ok ? null : safeError(raw, res.status);
      }

      if (!err) {
        try {
          const data = JSON.parse(raw) as {
            choices?: { message?: { content?: string } }[];
            usage?: Record<string, number>;
          };
          const text = data.choices?.[0]?.message?.content ?? "";
          if (!text.trim()) throw new Error("empty completion");
          return { text, model, usage: data.usage };
        } catch {
          err = new GroqError("Groq returned an empty response.", 502, "empty");
        }
      }

      errors.push(`${model}: ${err.message}`);
      if (err.status === 401 || err.status === 403) {
        authFailed = true;
        break;
      }

      const retryableModel =
        err.status === 404 ||
        err.status === 400 ||
        err.status === 422 ||
        err.status === 429 ||
        err.status >= 500 ||
        /model|not found|decommissioned|does not exist/i.test(err.message);
      if (!retryableModel) throw err;
    }
  }

  if (authFailed) {
    throw new GroqError("Groq rejected that API key. Check it and try again.", 401, "bad_key");
  }
  const last = errors[errors.length - 1] ?? "Groq request failed.";
  throw new GroqError(`I couldn't reach a working Groq model. ${last}`.slice(0, 400), 502, "all_models_failed");
}

export type TtsResult = { audio: ArrayBuffer; contentType: string; voice: string };

/** Groq PlayAI TTS. Returns null when the key or model does not support it. */
export async function synthesize(opts: {
  apiKey: string;
  text: string;
  voice?: string;
  timeoutMs?: number;
}): Promise<TtsResult | null> {
  const model = process.env.GROQ_TTS_MODEL || "playai-tts";
  const voice = opts.voice || process.env.GROQ_TTS_VOICE || "Celeste-PlayAI";
  try {
    const res = await fetch(`${GROQ_URL}/audio/speech`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${opts.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        voice,
        input: opts.text.slice(0, 1200),
        response_format: "wav",
      }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 30_000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const audio = await res.arrayBuffer();
    if (audio.byteLength < 200) return null;
    return { audio, contentType: res.headers.get("content-type") || "audio/wav", voice };
  } catch {
    return null;
  }
}

/** Verify a key and return its usable chat models. */
export async function verifyKey(apiKey: string): Promise<string[]> {
  const res = await fetch(`${GROQ_URL}/models`, {
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(12_000),
    cache: "no-store",
  });
  if (!res.ok) throw safeError(await res.text(), res.status);
  const data = (await res.json()) as { data?: { id?: string; active?: boolean }[] };
  return (data.data ?? [])
    .filter((m) => m.id && m.active !== false && !NON_CHAT.test(m.id))
    .map((m) => m.id as string)
    .sort((a, b) => preferenceRank(a, DEFAULT_MODELS) - preferenceRank(b, DEFAULT_MODELS));
}
