import { normalizeLesson, type Lesson } from "./lesson";

export type SavedSession = {
  lesson: Lesson;
  stepIndex: number;
};

const KEY = "lumen.session.v1";

export function saveSession(lesson: Lesson, stepIndex: number) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      KEY,
      JSON.stringify({
        lesson,
        stepIndex: Math.max(0, Math.min(lesson.steps.length - 1, stepIndex)),
        at: Date.now(),
      }),
    );
  } catch {
    // Private mode or a full quota: progress simply won't persist.
  }
}

export function loadSession(): SavedSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { lesson?: unknown; stepIndex?: unknown };
    const lesson = normalizeLesson(parsed.lesson);
    const stepIndex = Number(parsed.stepIndex);
    return {
      lesson,
      stepIndex: Number.isFinite(stepIndex)
        ? Math.max(0, Math.min(lesson.steps.length - 1, Math.round(stepIndex)))
        : 0,
    };
  } catch {
    return null;
  }
}

export function clearSession() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to do.
  }
}
