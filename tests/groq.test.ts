import { afterEach, describe, expect, it, vi } from "vitest";
import { chat, envKeys, GroqError, hasServerKey, synthesize } from "@/lib/groq";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}

function models(ids: string[]) {
  return json({ data: ids.map((id) => ({ id, active: true })) });
}

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
  vi.unstubAllGlobals();
});

describe("Groq client", () => {
  it("falls back across models on 404", async () => {
    const calls: { model: string; response_format?: unknown }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, init?: RequestInit) => {
        if (String(url).endsWith("/models")) return models(["openai/gpt-oss-120b", "llama-3.1-8b-instant"]);
        const body = JSON.parse(String(init?.body)) as { model: string; response_format?: unknown };
        calls.push(body);
        if (body.model === "openai/gpt-oss-120b") return json({ error: { message: "model not found" } }, 404);
        return json({ choices: [{ message: { content: '{"ok":true}' } }], usage: { total_tokens: 5 } });
      }),
    );
    const result = await chat({
      apiKeys: ["key-fallback-1"],
      messages: [{ role: "user", content: "hello" }],
      json: true,
    });
    expect(result.model).toBe("llama-3.1-8b-instant");
    expect(calls).toHaveLength(2);
    expect(calls[0].response_format).toEqual({ type: "json_object" });
  });

  it("retries without JSON mode when the model rejects it", async () => {
    const calls: { response_format?: unknown }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, init?: RequestInit) => {
        if (String(url).endsWith("/models")) return models(["openai/gpt-oss-120b"]);
        const body = JSON.parse(String(init?.body)) as { response_format?: unknown };
        calls.push(body);
        if (body.response_format) {
          return json({ error: { message: "response_format is not supported for this model" } }, 400);
        }
        return json({ choices: [{ message: { content: "plain text" } }] });
      }),
    );
    const result = await chat({
      apiKeys: ["key-json-2"],
      messages: [{ role: "user", content: "hello" }],
      json: true,
    });
    expect(result.text).toBe("plain text");
    expect(calls).toHaveLength(2);
    expect(calls[0].response_format).toBeDefined();
    expect(calls[1].response_format).toBeUndefined();
  });

  it("reports a bad key as a 401", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL) => {
        if (String(url).endsWith("/models")) return json({ error: { message: "invalid api key" } }, 401);
        return json({ error: { message: "invalid api key" } }, 401);
      }),
    );
    await expect(chat({ apiKeys: ["key-bad-3"], messages: [{ role: "user", content: "hi" }] })).rejects.toMatchObject({
      status: 401,
      code: "bad_key",
    });
  });

  it("throws when no key is supplied", async () => {
    await expect(chat({ apiKeys: [], messages: [] })).rejects.toBeInstanceOf(GroqError);
  });

  it("returns null when TTS is unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ error: { message: "no tts" } }, 400)));
    const result = await synthesize({ apiKey: "key-tts-4", text: "hello" });
    expect(result).toBeNull();
  });

  it("parses environment keys and suffixes", () => {
    process.env.GROQ_API_KEY = "a, b";
    process.env.GROQ_API_KEY_2 = "c";
    process.env.GROQ_API_KEY_3 = "a";
    expect(envKeys()).toEqual(["a", "b", "c"]);
    expect(hasServerKey()).toBe(true);
    delete process.env.GROQ_API_KEY;
    delete process.env.GROQ_API_KEY_2;
    delete process.env.GROQ_API_KEY_3;
    expect(hasServerKey()).toBe(false);
  });
});
