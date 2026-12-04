import type { BoardAction, Lesson, LessonStep, SceneSpec } from "./lesson";

export const DEFAULT_WAIT = 350;

/** Rough, deliberately generous estimate used for captions and safety timers. */
export function estimateSpeechMs(text: string, rate = 1): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const safeRate = Number.isFinite(rate) && rate > 0 ? rate : 1;
  const base = (words / (2.55 * Math.max(0.5, safeRate))) * 1000;
  const pauses = (text.match(/[.,;:!?—]/g)?.length ?? 0) * 120;
  return Math.max(1400, Math.min(30_000, base + pauses));
}

export function sceneAt(steps: LessonStep[], index: number): SceneSpec | null {
  for (let i = Math.min(index, steps.length - 1); i >= 0; i--) {
    if (steps[i].scene) return steps[i].scene ?? null;
  }
  return null;
}

export function actionsUpTo(steps: LessonStep[], index: number): BoardAction[] {
  const out: BoardAction[] = [];
  for (let i = 0; i <= Math.min(index, steps.length - 1); i++) {
    out.push(...steps[i].board);
  }
  return out;
}

export function stepActions(steps: LessonStep[], index: number): BoardAction[] {
  return steps[index]?.board ?? [];
}

export function boardContextFor(lesson: Lesson | null, stepIndex: number): string {
  if (!lesson) return "";
  const lines: string[] = [`Lesson: ${lesson.title}`];
  for (let i = 0; i <= Math.min(stepIndex, lesson.steps.length - 1); i++) {
    for (const action of lesson.steps[i].board) {
      if (action.op === "text" && action.text.trim()) {
        lines.push(`text "${action.text.trim().slice(0, 70)}" at (${Math.round(action.x)},${Math.round(action.y)})`);
      } else if (action.op === "latex" && action.tex.trim()) {
        lines.push(`latex ${action.tex.trim().slice(0, 70)}`);
      } else if (action.op === "table" && action.cols.length) {
        lines.push(`table ${action.cols.join(" | ")}`);
      } else if ((action.op === "rect" || action.op === "circle") && action.label) {
        lines.push(`${action.op} "${action.label}" at (${Math.round(action.x)},${Math.round(action.y)})`);
      }
    }
    if (lesson.steps[i].scene) lines.push(`3D scene: ${lesson.steps[i].scene?.preset}`);
  }
  return lines.slice(-36).join("\n");
}

export type CaptionToken = { text: string; start: number; end: number };

export function tokenizeCaption(caption: string): CaptionToken[] {
  const tokens: CaptionToken[] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(caption))) {
    tokens.push({ text: m[0], start: m.index, end: m.index + m[0].length });
  }
  return tokens;
}

export function spokenWordIndex(caption: string, charIndex: number): number {
  const tokens = tokenizeCaption(caption);
  for (let i = 0; i < tokens.length; i++) {
    if (charIndex < tokens[i].end) return i;
  }
  return tokens.length - 1;
}

/** Score system voices by how human they tend to sound, not by list order. */
function voiceScore(voice: SpeechSynthesisVoice): number {
  const name = voice.name.toLowerCase();
  let score = 0;
  if (/natural|neural/.test(name)) score += 100;
  if (/premium|enhanced/.test(name)) score += 35;
  if (/google/.test(name)) score += 80;
  if (/samantha|aria|jenny|libby|sonia|serena|moira|karen|daniel|guy|zira|allison|ava|susan|tom/.test(name)) score += 60;
  if (voice.default) score += 5;
  if (/^en-us/i.test(voice.lang)) score += 8;
  else if (/^en/i.test(voice.lang)) score += 4;
  // Local voices are dependable, but the remote Google/neural voices are
  // usually warmer. Prefer them while keeping local voices as a fallback.
  if (voice.localService) score -= 15;
  return score;
}

/** Pick a warm, natural-sounding system voice when the user has not chosen one. */
export function pickBestVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const english = voices.filter((v) => /^en/i.test(v.lang));
  const pool = english.length ? english : voices;
  return [...pool].sort((a, b) => voiceScore(b) - voiceScore(a))[0] ?? null;
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
