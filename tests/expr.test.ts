import { describe, expect, it } from "vitest";
import { compile, evaluate, tryEvaluate } from "@/lib/expr";

describe("expression compiler", () => {
  it("handles precedence and parentheses", () => {
    expect(evaluate("2 + 3 * 4")).toBe(14);
    expect(evaluate("(2 + 3) * 4")).toBe(20);
    expect(evaluate("10 / 4")).toBe(2.5);
    expect(evaluate("2^3^2")).toBe(512);
    expect(evaluate("-2^2")).toBe(-4);
    expect(evaluate("(-2)^2")).toBe(4);
  });

  it("supports implicit multiplication", () => {
    expect(evaluate("2x", { x: 5 })).toBe(10);
    expect(evaluate("3(x + 1)", { x: 2 })).toBe(9);
    expect(evaluate("x sin(y)", { x: 2, y: Math.PI / 2 })).toBe(2);
  });

  it("supports functions and constants", () => {
    expect(evaluate("sqrt(9) + abs(-2)")).toBe(5);
    expect(evaluate("sin(pi / 2)")).toBeCloseTo(1);
    expect(evaluate("ln(e)")).toBeCloseTo(1);
    expect(evaluate("max(1, 7, 3)")).toBe(7);
    expect(evaluate("clamp(12, 0, 10)")).toBe(10);
    expect(evaluate("log(1000)")).toBe(3);
  });

  it("normalises unicode operators", () => {
    expect(evaluate("2 × 3 − 1")).toBe(5);
    expect(evaluate("√16")).toBe(4);
    expect(evaluate("2π")).toBeCloseTo(Math.PI * 2);
  });

  it("rejects bad input safely", () => {
    expect(() => evaluate("2 +")).toThrow();
    expect(() => evaluate("foo(2)")).toThrow();
    expect(() => evaluate("x", {})).toThrow();
    expect(() => evaluate("2".repeat(300))).toThrow();
    expect(tryEvaluate("1 / 0")).toBeNull();
    expect(tryEvaluate("sqrt(-1)")).toBeNull();
  });

  it("caches compiled expressions", () => {
    const a = compile("x^2 + 1");
    const b = compile("x^2 + 1");
    expect(a).toBe(b);
    expect(a({ x: 3 })).toBe(10);
  });
});
