import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { clearSession, loadSession, saveSession } from "@/lib/session";
import { demoLesson } from "@/lib/demo";

const store = new Map<string, string>();

beforeEach(() => {
  store.clear();
  (globalThis as unknown as { window: unknown }).window = {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
  };
});

afterEach(() => {
  delete (globalThis as unknown as { window?: unknown }).window;
});

describe("session memory", () => {
  it("remembers the lesson and the step the learner stopped on", () => {
    const lesson = demoLesson("Why is the sky blue?");
    saveSession(lesson, 2);
    const saved = loadSession();
    expect(saved?.lesson.title).toBe(lesson.title);
    expect(saved?.stepIndex).toBe(2);
    expect(saved?.lesson.steps.length).toBe(lesson.steps.length);
  });

  it("clamps an out-of-range step instead of losing the session", () => {
    const lesson = demoLesson("Teach me derivatives");
    saveSession(lesson, 999);
    expect(loadSession()?.stepIndex).toBe(lesson.steps.length - 1);
    saveSession(lesson, -4);
    expect(loadSession()?.stepIndex).toBe(0);
  });

  it("ignores corrupt saved data", () => {
    store.set("lumen.session.v1", "{not json");
    expect(loadSession()).toBeNull();
    store.set("lumen.session.v1", JSON.stringify({ lesson: { nope: true }, stepIndex: 1 }));
    expect(loadSession()).toBeNull();
  });

  it("clears the session on a new lesson", () => {
    saveSession(demoLesson("hello"), 1);
    clearSession();
    expect(loadSession()).toBeNull();
  });

  it("does nothing without a browser", () => {
    delete (globalThis as unknown as { window?: unknown }).window;
    const lesson = demoLesson("hello");
    expect(() => saveSession(lesson, 0)).not.toThrow();
    expect(loadSession()).toBeNull();
    expect(() => clearSession()).not.toThrow();
  });
});
