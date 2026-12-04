import { describe, expect, it } from "vitest";
import {
  actionsUpTo,
  boardContextFor,
  estimateSpeechMs,
  pickBestVoice,
  sceneAt,
  spokenWordIndex,
  tokenizeCaption,
} from "@/lib/player";
import { demoLesson } from "@/lib/demo";

describe("player helpers", () => {
  it("estimates longer speech for longer text", () => {
    const short = estimateSpeechMs("Hello.");
    const long = estimateSpeechMs("Hello there, this is a much longer sentence with many more words in it.");
    expect(long).toBeGreaterThan(short);
    expect(short).toBeGreaterThanOrEqual(1400);
    expect(Number.isFinite(estimateSpeechMs("Hello there.", Number.NaN))).toBe(true);
  });

  it("carries the last scene forward", () => {
    const lesson = demoLesson("Show me the solar system");
    const firstScene = lesson.steps.findIndex((s) => s.scene);
    expect(sceneAt(lesson.steps, firstScene + 1)).not.toBeNull();
    const flat = demoLesson("Explain the quadratic formula");
    expect(sceneAt(flat.steps, 2)).toBeNull();
  });

  it("collects board actions up to a step", () => {
    const lesson = demoLesson("Explain the quadratic formula");
    const all = actionsUpTo(lesson.steps, lesson.steps.length - 1);
    const first = actionsUpTo(lesson.steps, 0);
    expect(all.length).toBeGreaterThan(first.length);
  });

  it("describes the board for follow-ups", () => {
    const lesson = demoLesson("Explain the quadratic formula");
    const context = boardContextFor(lesson, 1);
    expect(context).toContain("Lesson:");
    expect(context.length).toBeGreaterThan(20);
  });

  it("tokenises and highlights captions", () => {
    const caption = "A parabola can cross zero twice";
    const tokens = tokenizeCaption(caption);
    expect(tokens).toHaveLength(6);
    expect(tokens[0]).toEqual({ text: "A", start: 0, end: 1 });
    expect(spokenWordIndex(caption, 0)).toBe(0);
    expect(spokenWordIndex(caption, 10)).toBe(2);
    expect(spokenWordIndex(caption, 999)).toBe(5);
  });

  it("prefers natural voices", () => {
    const voices = [
      { name: "Basic", lang: "en-US", voiceURI: "1", default: true, localService: true },
      { name: "Samantha", lang: "en-US", voiceURI: "2", default: false, localService: true },
      { name: "Google US English", lang: "en-US", voiceURI: "3", default: false, localService: false },
    ] as SpeechSynthesisVoice[];
    expect(pickBestVoice(voices)?.name).toBe("Google US English");
    expect(pickBestVoice([])).toBeNull();
  });
});
