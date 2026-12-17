import { describe, expect, it } from "vitest";
import { demoLesson } from "@/lib/demo";
import {
  extractJson,
  normalizeLesson,
  normalizeScene,
  LessonError,
  type Lesson,
} from "@/lib/lesson";

const raw = {
  title: "  Testing 101 ",
  greeting: "Hello there.",
  mode: "new",
  steps: [
    {
      say: "First, we draw a circle.",
      caption: "A circle",
      board: [
        { op: "circle", x: 400, y: 300, r: 80, color: "amber", label: "hi" },
        { op: "text", x: 100, y: 100, text: "Title", size: 40 },
        { op: "nonsense", x: 1 },
      ],
    },
    {
      say: "Then a plot.",
      board: [{ op: "plot", expr: "x^2", box: [100, 300, 500, 300], xr: [-3, 3] }],
      scene: { preset: "surface", fn: "sin(x)*cos(y)", range: 4 },
    },
    { say: "" },
    "not a step",
  ],
  takeaway: "Circles are nice.",
};

describe("lesson normalisation", () => {
  it("sanitises a raw lesson and drops junk", () => {
    const lesson = normalizeLesson(raw);
    expect(lesson.title).toBe("Testing 101");
    expect(lesson.steps).toHaveLength(2);
    expect(lesson.steps[0].board).toHaveLength(2);
    expect(lesson.steps[1].scene?.preset).toBe("surface");
    expect(lesson.takeaway).toBe("Circles are nice.");
  });

  it("clamps out-of-range coordinates", () => {
    const lesson = normalizeLesson({
      steps: [{ say: "hi", board: [{ op: "point", x: 99999, y: -99999 }] }],
    });
    const point = lesson.steps[0].board[0];
    expect(point.op).toBe("point");
    if (point.op === "point") {
      expect(point.x).toBeLessThanOrEqual(2200);
      expect(point.y).toBeGreaterThanOrEqual(-400);
    }
  });

  it("throws when there is nothing usable", () => {
    expect(() => normalizeLesson({ steps: [] })).toThrow(LessonError);
    expect(() => normalizeLesson(null)).toThrow(LessonError);
  });

  it("extracts JSON from fences and prose", () => {
    expect(extractJson('Here you go:\n```json\n{"a":1}\n```\nDone.')).toEqual({ a: 1 });
    expect(extractJson('noise {"a":{"b":2}} trailing')).toEqual({ a: { b: 2 } });
    expect(() => extractJson("nothing here")).toThrow();
  });

  it("normalises the idle 3D scene", () => {
    const scene = normalizeScene({ preset: "custom", objects: [{ type: "sphere" }] });
    expect(scene?.preset).toBe("custom");
    expect(scene?.objects[0].radius).toBe(1);
    expect(normalizeScene("nope")).toBeNull();
  });
});

describe("preview lessons", () => {
  const questions = [
    "Explain the quadratic formula",
    "Show me the solar system",
    "What is an atom?",
    "Why is the sky blue?",
    "How do vectors add?",
    "Teach me derivatives",
    "Show me a 3D surface for z = sin(x)cos(y)",
    "hello",
  ];

  it.each(questions)("produces a usable lesson for %s", (question) => {
    const lesson: Lesson = demoLesson(question);
    expect(lesson.steps.length).toBeGreaterThanOrEqual(4);
    expect(lesson.greeting.length).toBeGreaterThan(20);
    expect(lesson.greeting.toLowerCase()).not.toContain("preview mode");
    for (const step of lesson.steps) {
      expect(step.say.length).toBeGreaterThan(10);
      expect(step.caption.length).toBeGreaterThan(0);
      expect(step.board.length).toBeGreaterThan(0);
    }
  });

  it("uses a 3D scene for spatial questions", () => {
    expect(demoLesson("Show me a carbon atom in 3D").steps.some((s) => s.scene?.preset === "atom")).toBe(true);
    expect(demoLesson("Show me the solar system").steps.some((s) => s.scene?.preset === "solar")).toBe(true);
    expect(demoLesson("How do vectors add?").steps.some((s) => s.scene?.preset === "vectors")).toBe(true);
    expect(demoLesson("Show me a 3D surface for z = sin(x)cos(y)").steps.some((s) => s.scene?.preset === "surface")).toBe(true);
  });

  it("keeps the board between steps when a lesson asks for it", () => {
    expect(demoLesson("Explain the quadratic formula").steps.some((s) => s.keep)).toBe(true);
  });

  it("round-trips through JSON", () => {
    const lesson = demoLesson("Explain the quadratic formula");
    const copy = normalizeLesson(JSON.parse(JSON.stringify(lesson)));
    expect(copy.steps.length).toBe(lesson.steps.length);
  });
});
