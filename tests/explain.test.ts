import { describe, expect, it } from "vitest";
import { demoAside, demoLesson } from "@/lib/demo";
import { buildExplainMessages } from "@/lib/prompt";

describe("interruption explanations", () => {
  it("repeats the current step when the learner says they are lost", () => {
    const lesson = demoLesson("Why is the sky blue?");
    const answer = demoAside("I didn't get that, can you explain again?", lesson, 1);
    expect(answer.say).toContain("one more time");
    expect(answer.say).toContain(lesson.steps[1].say);
    expect(answer.caption.length).toBeGreaterThan(0);
  });

  it("finds the matching part of the lesson for a keyword question", () => {
    const lesson = demoLesson("Why is the sky blue?");
    const answer = demoAside("why do shorter waves scatter more?", lesson, 0);
    expect(answer.say.length).toBeGreaterThan(20);
    expect(lesson.steps.some((step) => answer.say === step.say)).toBe(true);
  });

  it("keeps the answer short and on-screen friendly", () => {
    const lesson = demoLesson("Explain the quadratic formula");
    const answer = demoAside("what does the discriminant tell us?", lesson, 2);
    expect(answer.say.length).toBeLessThanOrEqual(700);
    expect(answer.caption.length).toBeLessThanOrEqual(180);
  });

  it("asks for a key when there is no lesson yet", () => {
    const answer = demoAside("what is entropy?", null, 0);
    expect(answer.say).toContain("Settings");
    expect(answer.say.toLowerCase()).not.toContain("preview mode");
  });

  it("gives the model the current board context and question", () => {
    const messages = buildExplainMessages({
      question: "why does the discriminant matter?",
      lessonTitle: "The quadratic formula",
      stepSay: "The part under the root decides.",
      stepCaption: "The discriminant decides",
      boardContext: "latex \\Delta = b^2 - 4ac",
    });
    expect(messages[0].role).toBe("system");
    expect(messages[0].content).toContain("2 to 4 short spoken sentences");
    expect(messages[1].content).toContain("The quadratic formula");
    expect(messages[1].content).toContain("why does the discriminant matter?");
    expect(messages[1].content).toContain("\\Delta");
  });
});
