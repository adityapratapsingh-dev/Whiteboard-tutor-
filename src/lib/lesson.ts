import { z } from "zod";

/**
 * The lesson DSL shared by the model, the API sanitiser, and the renderers.
 * World coordinates are 1600 x 900 (x right, y down).
 */

export const BOARD_W = 1600;
export const BOARD_H = 900;
export const MAX_STEPS = 16;
export const MAX_ACTIONS = 60;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const num = (def: number, lo = -1e6, hi = 1e6) =>
  z.coerce
    .number()
    .catch(def)
    .transform((v) => clamp(Number.isFinite(v) ? v : def, lo, hi));

const text = (max: number) =>
  z
    .preprocess(
      (v) => (v == null ? "" : typeof v === "string" ? v : typeof v === "number" ? String(v) : ""),
      z.string(),
    )
    .transform((s) => s.replace(/\u0000/g, "").slice(0, max))
    .catch("");

const bool = (def: boolean) =>
  z
    .preprocess((v) => {
      if (v === true || v === "true" || v === 1 || v === "1") return true;
      if (v === false || v === "false" || v === 0 || v === "0") return false;
      return def;
    }, z.boolean())
    .catch(def);

const hexColor = (def: string) =>
  text(40)
    .transform((s) => (s && /^(#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,20}|rgba?\([\d.,\s%]+\))$/.test(s.trim()) ? s.trim() : def))
    .catch(def);

const vec2 = z.tuple([num(0, -600, 2200), num(0, -400, 1400)]).catch([0, 0] as [number, number]);
const vec3 = z.tuple([num(0, -500, 500), num(0, -500, 500), num(0, -500, 500)]).catch([0, 0, 0] as [number, number, number]);
const points = z.array(vec2).catch([]).transform((p) => p.slice(0, 400));

const base = {
  color: hexColor("chalk"),
  opacity: num(1, 0, 1),
  width: num(4, 0.5, 40),
  dash: bool(false),
};

const actionSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("clear") }),
  z.object({
    op: z.literal("text"),
    x: num(80, -400, 2000),
    y: num(120, -300, 1300),
    text: text(500),
    size: num(34, 8, 160),
    color: base.color,
    opacity: base.opacity,
    weight: text(10).transform((s) => (/^(400|500|600|700|800)$/.test(s) ? s : "600")).catch("600"),
    align: text(10).transform((s) => (s === "center" || s === "right" ? s : "left")).catch("left"),
    font: text(10).transform((s) => (s === "hand" || s === "sans" ? s : "serif")).catch("serif"),
    maxWidth: num(0, 0, 1500),
    lineHeight: num(1.28, 0.8, 2.5),
  }),
  z.object({
    op: z.literal("arrow"),
    from: vec2,
    to: vec2,
    color: base.color,
    width: base.width,
    opacity: base.opacity,
    dash: base.dash,
    label: text(80),
    curve: num(0, -0.9, 0.9),
  }),
  z.object({
    op: z.literal("line"),
    from: vec2,
    to: vec2,
    color: base.color,
    width: base.width,
    opacity: base.opacity,
    dash: base.dash,
  }),
  z.object({
    op: z.literal("rect"),
    x: num(0, -400, 2000),
    y: num(0, -300, 1300),
    w: num(200, -2000, 2000),
    h: num(120, -2000, 2000),
    color: base.color,
    width: base.width,
    opacity: base.opacity,
    dash: base.dash,
    fill: hexColor("none"),
    radius: num(0, 0, 200),
    label: text(120),
  }),
  z.object({
    op: z.literal("circle"),
    x: num(0, -400, 2000),
    y: num(0, -300, 1300),
    r: num(60, 1, 900),
    color: base.color,
    width: base.width,
    opacity: base.opacity,
    dash: base.dash,
    fill: hexColor("none"),
    label: text(120),
  }),
  z.object({
    op: z.literal("ellipse"),
    x: num(0, -400, 2000),
    y: num(0, -300, 1300),
    rx: num(100, 1, 1200),
    ry: num(60, 1, 900),
    color: base.color,
    width: base.width,
    opacity: base.opacity,
    dash: base.dash,
    fill: hexColor("none"),
    label: text(120),
  }),
  z.object({
    op: z.literal("polygon"),
    points,
    color: base.color,
    width: base.width,
    opacity: base.opacity,
    dash: base.dash,
    fill: hexColor("none"),
    label: text(120),
  }),
  z.object({
    op: z.literal("path"),
    points,
    color: base.color,
    width: base.width,
    opacity: base.opacity,
    dash: base.dash,
    smooth: bool(true),
    fill: hexColor("none"),
    closed: bool(false),
  }),
  z.object({
    op: z.literal("plot"),
    expr: text(200),
    box: z.tuple([num(0, -400, 2000), num(0, -300, 1300), num(400, 20, 1600), num(300, 20, 1000)]).catch([300, 300, 700, 400]),
    xr: z.tuple([num(-10), num(10)]).catch([-10, 10]),
    yr: z.tuple([num(-10), num(10)]).catch([-10, 10]),
    autoY: bool(true),
    color: base.color,
    width: base.width,
    opacity: base.opacity,
    dash: base.dash,
    label: text(120),
    grid: bool(true),
  }),
  z.object({
    op: z.literal("latex"),
    x: num(0, -400, 2000),
    y: num(0, -300, 1300),
    tex: text(300),
    size: num(34, 10, 120),
    color: base.color,
    opacity: base.opacity,
    align: text(10).transform((s) => (s === "center" || s === "right" ? s : "left")).catch("left"),
  }),
  z.object({
    op: z.literal("point"),
    x: num(0, -400, 2000),
    y: num(0, -300, 1300),
    label: text(120),
    color: base.color,
    size: num(7, 2, 30),
    opacity: base.opacity,
  }),
  z.object({
    op: z.literal("highlight"),
    x: num(0, -400, 2000),
    y: num(0, -300, 1300),
    w: num(300, 4, 2000),
    h: num(90, 4, 1000),
    color: hexColor("amber"),
    opacity: num(0.16, 0, 0.8),
    radius: num(10, 0, 200),
  }),
  z.object({
    op: z.literal("table"),
    x: num(0, -400, 2000),
    y: num(0, -300, 1300),
    cols: z.array(text(80)).catch([]).transform((a) => a.slice(0, 8)),
    rows: z
      .array(z.array(text(80)).catch([]).transform((a) => a.slice(0, 8)))
      .catch([])
      .transform((a) => a.slice(0, 14)),
    color: base.color,
    width: num(2, 0.5, 12),
    opacity: base.opacity,
    fontSize: num(24, 10, 60),
    rowHeight: num(52, 24, 120),
  }),
  z.object({
    op: z.literal("stamp"),
    x: num(0, -400, 2000),
    y: num(0, -300, 1300),
    icon: text(20).transform((s) => (["check", "star", "bulb", "warn", "heart", "spark"].includes(s) ? s : "star")).catch("star"),
    label: text(80),
    color: base.color,
    size: num(36, 10, 120),
    opacity: base.opacity,
  }),
  z.object({
    op: z.literal("focus"),
    x: num(800, -600, 2200),
    y: num(450, -400, 1400),
    zoom: num(1, 0.3, 4),
  }),
]);

const sceneObjectSchema = z.object({
  type: text(20)
    .transform((s) =>
      ["sphere", "box", "cylinder", "cone", "torus", "plane", "arrow", "line", "ring", "label"].includes(s) ? s : "sphere",
    )
    .catch("sphere"),
  position: vec3,
  rotation: vec3,
  scale: z.tuple([num(1, 0.01, 50), num(1, 0.01, 50), num(1, 0.01, 50)]).catch([1, 1, 1]),
  size: z.tuple([num(1, 0.01, 60), num(1, 0.01, 60), num(1, 0.01, 60)]).catch([1, 1, 1]),
  radius: num(1, 0.01, 60),
  height: num(2, 0.01, 80),
  tube: num(0.3, 0.01, 20),
  color: hexColor("#8ce3c3"),
  opacity: num(1, 0, 1),
  wireframe: bool(false),
  emissive: num(0, 0, 2),
  label: text(80),
  from: vec3,
  to: vec3,
  points: z.array(vec3).catch([]).transform((a) => a.slice(0, 300)),
  orbit: z
    .object({
      radius: num(3, 0.1, 60),
      speed: num(0.4, -5, 5),
      phase: num(0, -Math.PI * 4, Math.PI * 4),
      axis: text(2).transform((s) => (s === "x" || s === "z" ? s : "y")).catch("y"),
    })
    .optional()
    .catch(undefined),
});

const sceneSchema = z.object({
  preset: text(20)
    .transform((s) => (["atom", "solar", "dna", "surface", "vectors", "molecule", "custom"].includes(s) ? s : "custom"))
    .catch("custom"),
  title: text(120),
  caption: text(300),
  fn: text(200),
  range: num(6, 0.5, 20),
  resolution: num(52, 10, 100),
  molecule: z
    .object({
      atoms: z
        .array(
          z.object({
            el: text(4).transform((s) => s.toUpperCase()).catch("C"),
            pos: vec3,
          }),
        )
        .catch([])
        .transform((a) => a.slice(0, 40)),
      bonds: z
        .array(z.tuple([num(0, 0, 40), num(0, 0, 40)]))
        .catch([])
        .transform((a) => a.slice(0, 80)),
    })
    .optional()
    .catch(undefined),
  vectors: z
    .array(
      z.object({
        from: vec3,
        to: vec3,
        color: hexColor("#f5c26b"),
        label: text(60),
      }),
    )
    .catch([])
    .transform((a) => a.slice(0, 24)),
  objects: z.array(sceneObjectSchema).catch([]).transform((a) => a.slice(0, 60)),
  camera: z
    .object({
      position: vec3,
      target: vec3,
    })
    .optional()
    .catch(undefined),
  autoRotate: bool(true),
  axes: bool(true),
  grid: bool(true),
  background: hexColor("#0b1220"),
  animate: text(10)
    .transform((s) => (["auto", "orbit", "spin", "pulse", "none"].includes(s) ? s : "auto"))
    .catch("auto"),
});

const stepSchema = z.object({
  say: text(1400),
  caption: text(400),
  board: z.array(z.unknown()).catch([]).transform((a) => a.slice(0, MAX_ACTIONS)),
  scene: z.unknown().optional(),
  keep: bool(false),
  wait: num(350, 0, 8000),
});

const rawLessonSchema = z.object({
  title: text(160),
  greeting: text(800),
  mode: text(10)
    .transform((s) => (s === "extend" ? "extend" : "new"))
    .catch("new"),
  steps: z.array(z.unknown()).catch([]).transform((a) => a.slice(0, MAX_STEPS)),
  takeaway: text(500),
});

export type BoardAction = z.infer<typeof actionSchema>;
export type SceneObject = z.infer<typeof sceneObjectSchema>;
export type SceneSpec = z.infer<typeof sceneSchema>;
export type LessonStep = {
  say: string;
  caption: string;
  board: BoardAction[];
  scene?: SceneSpec;
  keep: boolean;
  wait: number;
};
export type Lesson = {
  title: string;
  greeting: string;
  mode: "new" | "extend";
  steps: LessonStep[];
  takeaway: string;
};

export class LessonError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LessonError";
  }
}

/** Parse + sanitise a model response. Drops malformed actions/steps rather than failing. */
export function normalizeLesson(raw: unknown): Lesson {
  const parsed = rawLessonSchema.safeParse(raw);
  if (!parsed.success) throw new LessonError("That response was not a lesson.");

  const steps: LessonStep[] = [];
  for (const rawStep of parsed.data.steps) {
    const step = stepSchema.safeParse(rawStep);
    if (!step.success) continue;
    const say = step.data.say.trim();
    const caption = step.data.caption.trim();
    if (!say && !caption) continue;

    const board: BoardAction[] = [];
    for (const rawAction of step.data.board) {
      const action = actionSchema.safeParse(rawAction);
      if (action.success) board.push(action.data);
    }

    let scene: SceneSpec | undefined;
    if (step.data.scene != null) {
      const parsedScene = sceneSchema.safeParse(step.data.scene);
      if (parsedScene.success) scene = parsedScene.data;
    }

    steps.push({
      say: say || caption,
      caption: caption || shorten(say, 180),
      board,
      scene,
      keep: step.data.keep,
      wait: step.data.wait,
    });
  }

  if (steps.length === 0) throw new LessonError("The lesson had no usable steps.");

  return {
    title: parsed.data.title.trim() || "A little lesson",
    greeting: parsed.data.greeting.trim(),
    mode: parsed.data.mode,
    steps,
    takeaway: parsed.data.takeaway.trim(),
  };
}

function shorten(s: string, max: number): string {
  const clean = s.replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
}

/** Extract a JSON object from a model response that may contain fences or prose. */
export function extractJson(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : trimmed;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) throw new LessonError("No JSON object found in the response.");
  return JSON.parse(candidate.slice(start, end + 1));
}

/** A compact list of what is already on the board, for follow-up questions. */
export function describeBoard(lesson: Lesson | null, uptoStep: number): string {
  if (!lesson) return "";
  const lines: string[] = [`Lesson: ${lesson.title}`];
  const steps = lesson.steps.slice(0, Math.max(0, uptoStep + 1));
  for (const step of steps) {
    for (const action of step.board) {
      if (action.op === "text" && action.text.trim()) lines.push(`text "${action.text.trim().slice(0, 80)}" at (${Math.round(action.x)},${Math.round(action.y)})`);
      if (action.op === "latex" && action.tex.trim()) lines.push(`latex ${action.tex.trim().slice(0, 80)}`);
      if (action.op === "table" && action.cols.length) lines.push(`table ${action.cols.join(" | ")}`);
      if (action.op === "rect" && action.label) lines.push(`box "${action.label}" at (${Math.round(action.x)},${Math.round(action.y)})`);
      if (action.op === "circle" && action.label) lines.push(`circle "${action.label}" at (${Math.round(action.x)},${Math.round(action.y)})`);
    }
    if (step.scene) lines.push(`3D scene: ${step.scene.preset}${step.scene.title ? ` "${step.scene.title}"` : ""}`);
  }
  return lines.slice(-40).join("\n");
}

/** Parse a single scene (used for the idle stage). Returns null when invalid. */
export function normalizeScene(raw: unknown): SceneSpec | null {
  const parsed = sceneSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}
