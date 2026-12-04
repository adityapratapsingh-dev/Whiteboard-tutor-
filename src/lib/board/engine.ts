import katex from "katex";
import type { BoardAction } from "@/lib/lesson";
import { BOARD_W, BOARD_H } from "@/lib/lesson";
import {
  arrowPoints,
  drawArrowHead,
  easeInOut,
  easeOut,
  easeOutBack,
  partialPolyline,
  plotPoints,
  smoothPath,
  stampPath,
  wrapText,
} from "./draw";
import { resolveColor, withAlpha, type BoardThemeId, type Palette, THEMES } from "./theme";

export type Camera = { x: number; y: number; zoom: number };
export type AiItem = { action: BoardAction; at: number; duration: number };
export type UserStroke = { points: [number, number][]; color: string; width: number };
export type AddOptions = { instant?: boolean; gapMs?: number; startDelay?: number };

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function actionDuration(action: BoardAction): number {
  switch (action.op) {
    case "plot":
      return 950;
    case "table":
      return 800;
    case "latex":
      return 420;
    case "text":
      return 500;
    case "stamp":
      return 430;
    case "highlight":
      return 520;
    case "focus":
    case "clear":
      return 1;
    default:
      return 560;
  }
}

function anchorOf(action: BoardAction): [number, number] | null {
  switch (action.op) {
    case "text":
      return [action.x, action.y - action.size * 0.5];
    case "latex":
      return [action.x, action.y];
    case "arrow":
    case "line":
      return [(action.from[0] + action.to[0]) / 2, (action.from[1] + action.to[1]) / 2];
    case "rect":
      return [action.x + action.w / 2, action.y + action.h / 2];
    case "circle":
    case "ellipse":
      return [action.x, action.y];
    case "polygon":
    case "path":
      return action.points[0] ?? null;
    case "plot":
      return [action.box[0] + action.box[2] / 2, action.box[1] + action.box[3] / 2];
    case "table":
      return [action.x, action.y];
    case "point":
      return [action.x, action.y];
    case "highlight":
      return [action.x + action.w / 2, action.y + action.h / 2];
    case "stamp":
      return [action.x, action.y];
    case "focus":
      return [action.x, action.y];
    default:
      return null;
  }
}

function roundTick(v: number): string {
  if (!Number.isFinite(v)) return "";
  const abs = Math.abs(v);
  if (abs >= 1000) return v.toExponential(0);
  if (abs >= 10) return String(Math.round(v));
  if (abs >= 1) return String(Math.round(v * 10) / 10);
  return String(Math.round(v * 100) / 100);
}

export class BoardEngine {
  private canvas: HTMLCanvasElement;
  private overlay: HTMLDivElement;
  private ctx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private palette: Palette;
  private themeId: BoardThemeId;
  private items: AiItem[] = [];
  private strokes: UserStroke[] = [];
  private live: UserStroke | null = null;
  private latex = new Map<AiItem, HTMLDivElement>();
  private camAnim: { from: Camera; to: Camera; start: number; dur: number } | null = null;
  private focusSeen = new Set<AiItem>();
  private activeUntil = 0;
  private raf = 0;
  private dirty = true;
  private reduced = false;
  private noise: CanvasPattern | null = null;
  private fontCache: Record<string, string> = {};
  private fitted = false;
  private onCamera?: (cam: Camera) => void;
  private handEl: HTMLElement | null = null;
  private speaking = false;
  private awake = false;
  private hand = {
    x: 0,
    y: 0,
    prevX: 0,
    prevY: 0,
    angle: -18,
    key: "",
    fromX: 0,
    fromY: 0,
    travelStart: 0,
    travelDur: 1,
    init: false,
  };

  camera: Camera = { x: BOARD_W / 2, y: BOARD_H / 2, zoom: 1 };

  constructor(canvas: HTMLCanvasElement, overlay: HTMLDivElement, theme: BoardThemeId) {
    this.canvas = canvas;
    this.overlay = overlay;
    this.themeId = theme;
    this.palette = THEMES[theme];
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D is unavailable");
    this.ctx = ctx;
    this.noise = this.makeNoise();
    if (typeof document !== "undefined" && "fonts" in document) {
      document.fonts.ready.then(() => this.invalidate()).catch(() => undefined);
    }
    this.resize();
  }

  onCameraChange(cb: (cam: Camera) => void) {
    this.onCamera = cb;
  }

  attachHand(el: HTMLElement | null) {
    this.handEl = el;
    this.invalidate();
  }

  setSpeaking(speaking: boolean) {
    this.speaking = speaking;
    this.activeUntil = Math.max(this.activeUntil, now() + (speaking ? 1200 : 600));
    this.invalidate();
  }

  setAwake(awake: boolean) {
    this.awake = awake;
    this.activeUntil = Math.max(this.activeUntil, now() + 600);
    this.invalidate();
  }

  start() {
    if (this.raf) return;
    const tick = () => {
      this.raf = requestAnimationFrame(tick);
      if (!this.dirty && !this.camAnim && !this.live && !this.speaking && now() >= this.activeUntil) {
        if (this.activeUntil > 0) {
          this.activeUntil = 0;
          this.dirty = true;
        } else return;
      }
      this.paintNow();
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  setReducedMotion(reduced: boolean) {
    this.reduced = reduced;
    this.invalidate();
  }

  setTheme(theme: BoardThemeId) {
    this.themeId = theme;
    this.palette = THEMES[theme];
    this.fontCache = {};
    for (const [item, el] of this.latex) {
      if (item.action.op === "latex") el.style.color = resolveColor(item.action.color, this.palette);
    }
    this.invalidate();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    this.dpr = Math.min(2, typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    const wasTiny = this.w <= 2 || this.h <= 2;
    this.w = w;
    this.h = h;
    if (!this.fitted || wasTiny) {
      this.fitted = true;
      this.fit(false);
    }
    this.invalidate();
  }

  invalidate() {
    this.dirty = true;
  }

  fit(animate = true) {
    const narrow = this.w < 620;
    const gutterLeft = narrow ? 12 : 76;
    const gutterRight = narrow ? 12 : 24;
    const gutterTop = 18;
    const gutterBottom = 18;
    const zoom = Math.max(
      0.2,
      Math.min(4, Math.min((this.w - gutterLeft - gutterRight) / BOARD_W, (this.h - gutterTop - gutterBottom) / BOARD_H)),
    );
    const pageW = BOARD_W * zoom;
    const pageH = BOARD_H * zoom;
    const pageLeft = Math.max(gutterLeft, (this.w - pageW) / 2);
    const pageTop = Math.max(gutterTop, (this.h - pageH) / 2);
    const target = {
      x: (this.w / 2 - pageLeft) / zoom,
      y: (this.h / 2 - pageTop) / zoom,
      zoom,
    };
    if (animate && !this.reduced) this.animateCamera(target);
    else {
      this.camera = target;
      this.camAnim = null;
      this.emitCamera();
      this.invalidate();
    }
  }

  private emitCamera() {
    this.onCamera?.({ ...this.camera });
  }

  private animateCamera(to: Camera) {
    this.camAnim = { from: { ...this.camera }, to, start: now(), dur: 700 };
    this.activeUntil = Math.max(this.activeUntil, now() + 750);
    this.invalidate();
  }

  focusOn(x: number, y: number, zoom: number) {
    const z = Math.max(0.3, Math.min(3.2, zoom || this.camera.zoom));
    if (this.reduced) {
      this.camera = { x, y, zoom: z };
      this.emitCamera();
      this.invalidate();
      return;
    }
    this.animateCamera({ x, y, zoom: z });
  }

  clearAi() {
    this.items = [];
    for (const el of this.latex.values()) el.remove();
    this.latex.clear();
    this.focusSeen.clear();
    this.camAnim = null;
    this.activeUntil = 0;
    this.invalidate();
  }

  clearUser() {
    this.strokes = [];
    this.live = null;
    this.invalidate();
  }

  undoUser() {
    this.strokes.pop();
    this.invalidate();
  }

  addActions(actions: BoardAction[], opts: AddOptions = {}): number {
    if (!actions.length) return 0;
    const instant = opts.instant || this.reduced;
    const gap = opts.gapMs ?? 460;
    const t0 = now() + (opts.startDelay ?? 80);
    let cursor = t0;
    for (const action of actions) {
      const duration = instant ? 1 : actionDuration(action);
      const at = instant ? now() - 10_000 : cursor;
      this.items.push({ action, at, duration });
      if (!instant) {
        cursor += Math.max(80, gap);
        this.activeUntil = Math.max(this.activeUntil, at + duration + 120);
      }
    }
    this.invalidate();
    return instant ? 0 : cursor - t0;
  }

  getCamera(): Camera {
    return { ...this.camera };
  }

  setCamera(cam: Camera) {
    this.camera = { ...cam };
    this.camAnim = null;
    this.emitCamera();
    this.invalidate();
  }

  zoomBy(factor: number, screen?: [number, number]) {
    const anchor = screen ?? [this.w / 2, this.h / 2];
    const world = this.screenToWorld(anchor[0], anchor[1]);
    const zoom = Math.max(0.2, Math.min(4, this.camera.zoom * factor));
    this.camera.zoom = zoom;
    const after = this.screenToWorld(anchor[0], anchor[1]);
    this.camera.x += world[0] - after[0];
    this.camera.y += world[1] - after[1];
    this.camAnim = null;
    this.emitCamera();
    this.invalidate();
  }

  panBy(dx: number, dy: number) {
    this.camera.x -= dx / this.camera.zoom;
    this.camera.y -= dy / this.camera.zoom;
    this.camAnim = null;
    this.emitCamera();
    this.invalidate();
  }

  screenToWorld(sx: number, sy: number): [number, number] {
    return [(sx - this.w / 2) / this.camera.zoom + this.camera.x, (sy - this.h / 2) / this.camera.zoom + this.camera.y];
  }

  worldToScreen(wx: number, wy: number): [number, number] {
    return [(wx - this.camera.x) * this.camera.zoom + this.w / 2, (wy - this.camera.y) * this.camera.zoom + this.h / 2];
  }

  beginStroke(color: string, width: number, world: [number, number]) {
    this.live = { color, width, points: [world] };
    this.invalidate();
  }

  extendStroke(world: [number, number]) {
    if (!this.live) return;
    const last = this.live.points[this.live.points.length - 1];
    if (!last || Math.hypot(world[0] - last[0], world[1] - last[1]) > 1.2 / this.camera.zoom) {
      this.live.points.push(world);
      this.invalidate();
    }
  }

  endStroke() {
    if (!this.live) return;
    if (this.live.points.length > 1) this.strokes.push(this.live);
    this.live = null;
    this.invalidate();
  }

  eraseAt(world: [number, number], radius: number) {
    const r2 = radius * radius;
    const before = this.strokes.length;
    this.strokes = this.strokes.filter(
      (stroke) =>
        !stroke.points.some((p) => {
          const dx = p[0] - world[0];
          const dy = p[1] - world[1];
          return dx * dx + dy * dy <= r2;
        }),
    );
    if (this.strokes.length !== before) this.invalidate();
  }

  userStrokeCount() {
    return this.strokes.length;
  }

  private font(kind: "serif" | "sans" | "hand", weight: string, size: number): string {
    const key = `${kind}|${weight}|${Math.round(size)}`;
    if (this.fontCache[key]) return this.fontCache[key];
    let family = "Georgia, 'Times New Roman', serif";
    if (typeof document !== "undefined") {
      const styles = getComputedStyle(document.documentElement);
      const varName = kind === "hand" ? "--font-hand" : kind === "sans" ? "--font-sans" : "--font-display";
      const value = styles.getPropertyValue(varName).trim();
      if (value) family = value;
      else if (kind === "sans") family = "system-ui, -apple-system, 'Segoe UI', sans-serif";
      else if (kind === "hand") family = "'Segoe Print', 'Bradley Hand', cursive";
    }
    const font = `${weight} ${size}px ${family}`;
    this.fontCache[key] = font;
    return font;
  }

  private makeNoise(): CanvasPattern | null {
    if (typeof document === "undefined") return null;
    const tile = document.createElement("canvas");
    tile.width = 96;
    tile.height = 96;
    const tctx = tile.getContext("2d");
    if (!tctx) return null;
    const img = tctx.createImageData(96, 96);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random();
      const alpha = v > 0.86 ? 26 : v > 0.7 ? 10 : 0;
      img.data[i] = 255;
      img.data[i + 1] = 255;
      img.data[i + 2] = 255;
      img.data[i + 3] = alpha;
    }
    tctx.putImageData(img, 0, 0);
    return this.ctx.createPattern(tile, "repeat");
  }

  private paintNow() {
    const t = now();
    if (this.camAnim) {
      const p = Math.min(1, (t - this.camAnim.start) / this.camAnim.dur);
      const e = easeInOut(p);
      this.camera = {
        x: this.camAnim.from.x + (this.camAnim.to.x - this.camAnim.from.x) * e,
        y: this.camAnim.from.y + (this.camAnim.to.y - this.camAnim.from.y) * e,
        zoom: this.camAnim.from.zoom + (this.camAnim.to.zoom - this.camAnim.from.zoom) * e,
      };
      this.emitCamera();
      if (p >= 1) this.camAnim = null;
    }
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.clearRect(0, 0, this.w, this.h);
    this.paint(this.ctx, this.w, this.h, this.camera, t, false);
    this.syncLatex(t);
    this.syncHand(t);
    this.dirty = false;
  }

  /** Paint the board into any 2D context. Coordinates are CSS pixels. */
  paint(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    cam: Camera,
    time: number,
    exportMode: boolean,
  ) {
    const pal = this.palette;
    const glow = this.reduced ? 0 : pal.glow;
    ctx.save();
    ctx.fillStyle = pal.bgBottom;
    ctx.fillRect(0, 0, w, h);

    const [px0, py0] = this.toScreen(0, 0, cam, w, h);
    const [px1, py1] = this.toScreen(BOARD_W, BOARD_H, cam, w, h);
    const pw = px1 - px0;
    const ph = py1 - py0;
    const radius = Math.min(30, Math.max(6, 22 * cam.zoom));

    ctx.save();
    ctx.shadowColor = this.themeId === "paper" ? "rgba(60,45,20,0.22)" : "rgba(0,0,0,0.55)";
    ctx.shadowBlur = Math.max(0, 26 * cam.zoom);
    ctx.shadowOffsetY = Math.max(0, 8 * cam.zoom);
    const grad = ctx.createLinearGradient(px0, py0, px0, py1);
    grad.addColorStop(0, pal.bgTop);
    grad.addColorStop(1, pal.bgBottom);
    ctx.fillStyle = grad;
    roundRect(ctx, px0, py0, pw, ph, radius);
    ctx.fill();
    ctx.restore();

    ctx.save();
    roundRect(ctx, px0, py0, pw, ph, radius);
    ctx.clip();

    this.drawGrid(ctx, cam, w, h);

    if (this.noise) {
      ctx.save();
      ctx.globalAlpha = this.themeId === "paper" ? 0.05 : 0.055;
      ctx.fillStyle = this.noise;
      ctx.fillRect(px0, py0, pw, ph);
      ctx.restore();
    }

    const vg = ctx.createRadialGradient(
      px0 + pw / 2,
      py0 + ph / 2,
      Math.min(pw, ph) * 0.15,
      px0 + pw / 2,
      py0 + ph / 2,
      Math.max(pw, ph) * 0.72,
    );
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, pal.vignette);
    ctx.save();
    ctx.fillStyle = vg;
    ctx.fillRect(px0, py0, pw, ph);
    ctx.restore();

    const visible = this.visibleItems(time, exportMode);
    for (const item of visible) {
      if (item.action.op === "clear") continue;
      const p = exportMode ? 1 : Math.max(0, Math.min(1, (time - item.at) / item.duration));
      this.drawAction(ctx, item.action, p, cam, glow, w, h);
    }

    this.drawStrokes(ctx, cam, glow, w, h);

    if (!exportMode && !this.reduced) {
      const active = visible.find((item) => {
        const p = (time - item.at) / item.duration;
        return p > 0 && p < 1 && item.action.op !== "focus" && item.action.op !== "clear";
      });
      if (active) {
        const anchor = anchorOf(active.action);
        if (anchor) {
          const [sx, sy] = this.toScreen(anchor[0], anchor[1], cam, w, h);
          const pulse = 0.6 + 0.4 * Math.sin(time / 160);
          ctx.save();
          ctx.globalAlpha = 0.75 * pulse;
          ctx.fillStyle = resolveColor(active.action.op === "text" ? active.action.color : "amber", pal);
          ctx.shadowColor = ctx.fillStyle;
          ctx.shadowBlur = 18;
          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(2.5, 4 * cam.zoom), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    ctx.restore();

    ctx.save();
    ctx.strokeStyle = this.themeId === "paper" ? "rgba(70,55,30,0.14)" : "rgba(255,255,255,0.10)";
    ctx.lineWidth = 1.2;
    roundRect(ctx, px0, py0, pw, ph, radius);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  /** Move the visible piece of chalk to the action currently being drawn. */
  private syncHand(t: number) {
    const el = this.handEl;
    if (!el) return;
    if (this.reduced) {
      el.style.opacity = "0";
      el.classList.remove("is-writing", "is-speaking", "is-resting");
      return;
    }

    const items = this.visibleItems(t, false).filter((item) => item.action.op !== "clear");
    let active: AiItem | null = null;
    let activeP = 0;
    for (const item of items) {
      if (item.action.op === "focus") continue;
      const p = (t - item.at) / item.duration;
      if (p > 0 && p < 1) {
        active = item;
        activeP = p;
        break;
      }
    }

    let target: [number, number] | null = null;
    let key = "";
    if (active) {
      target = this.handPoint(active.action, activeP);
      key = `active-${this.items.indexOf(active)}`;
    } else if (this.speaking) {
      const focus = [...items].reverse().find((item) => item.action.op === "focus" && t - item.at < 1000);
      if (focus && focus.action.op === "focus") {
        target = this.toScreen(focus.action.x, focus.action.y, this.camera, this.w, this.h);
        key = `focus-${this.items.indexOf(focus)}`;
      } else {
        const last = [...items].reverse().find((item) => item.action.op !== "focus");
        if (last) {
          target = this.handPoint(last.action, 1);
          key = `rest-${this.items.indexOf(last)}`;
        } else {
          target = [this.w * 0.26, this.h * 0.3];
          key = "rest";
        }
      }
    } else if (this.awake) {
      const last = [...items].reverse().find((item) => item.action.op !== "focus");
      if (last) {
        target = this.handPoint(last.action, 1);
        key = `idle-${this.items.indexOf(last)}`;
      }
    }

    if (!target) {
      el.style.opacity = "0";
      el.classList.remove("is-writing", "is-speaking", "is-resting");
      return;
    }

    if (!this.hand.init) {
      this.hand.init = true;
      this.hand.x = target[0];
      this.hand.y = target[1];
      this.hand.prevX = this.hand.x;
      this.hand.prevY = this.hand.y;
      this.hand.key = key;
      this.hand.travelStart = t;
      this.hand.travelDur = 1;
    } else if (this.hand.key !== key) {
      this.hand.key = key;
      this.hand.fromX = this.hand.x;
      this.hand.fromY = this.hand.y;
      this.hand.travelStart = t;
      this.hand.travelDur = active ? 380 : 560;
    }

    const idle = !active && this.speaking;
    const resting = !active && !this.speaking && this.awake;
    const targetX = target[0] + (idle ? Math.sin(t / 900) * 2.5 : 0);
    const targetY = target[1] + (idle ? Math.cos(t / 1100) * 2 : 0);
    const travel = Math.min(1, Math.max(0, (t - this.hand.travelStart) / this.hand.travelDur));
    if (travel < 1) {
      const e = easeInOut(travel);
      this.hand.x = this.hand.fromX + (targetX - this.hand.fromX) * e;
      this.hand.y = this.hand.fromY + (targetY - this.hand.fromY) * e - Math.sin(e * Math.PI) * 12;
    } else {
      this.hand.x += (targetX - this.hand.x) * 0.45;
      this.hand.y += (targetY - this.hand.y) * 0.45;
    }

    const dx = this.hand.x - this.hand.prevX;
    this.hand.angle = -18 + Math.max(-12, Math.min(12, dx * 0.9));
    this.hand.prevX = this.hand.x;
    this.hand.prevY = this.hand.y;

    el.style.opacity = String(active ? 1 : this.speaking ? 0.92 : resting ? 0.45 : 0);
    el.style.transform = `translate3d(${this.hand.x - 5}px, ${this.hand.y - 6}px, 0) rotate(${this.hand.angle}deg)`;
    el.classList.toggle("is-writing", !!active);
    el.classList.toggle("is-speaking", idle);
    el.classList.toggle("is-resting", resting);
  }

  private perimeterPoint(x: number, y: number, w: number, h: number, progress: number): [number, number] {
    const perimeter = 2 * (w + h);
    let d = Math.max(0, Math.min(1, progress)) * perimeter;
    if (d <= w) return [x + d, y];
    d -= w;
    if (d <= h) return [x + w, y + d];
    d -= h;
    if (d <= w) return [x + w - d, y + h];
    d -= w;
    return [x, y + h - d];
  }

  /** Screen-space position of the chalk tip for a given action and reveal. */
  private handPoint(action: BoardAction, progress: number): [number, number] {
    const cam = this.camera;
    const e = easeOut(Math.max(0, Math.min(1, progress)));
    const screen = (x: number, y: number): [number, number] => this.toScreen(x, y, cam, this.w, this.h);

    switch (action.op) {
      case "arrow": {
        const points = arrowPoints(action.from, action.to, action.curve).map(([x, y]) => screen(x, y));
        const part = partialPolyline(points, e);
        return part[part.length - 1] ?? screen(action.from[0], action.from[1]);
      }
      case "line": {
        const points = [screen(action.from[0], action.from[1]), screen(action.to[0], action.to[1])];
        const part = partialPolyline(points, e);
        return part[part.length - 1] ?? points[0];
      }
      case "polygon":
      case "path": {
        if (!action.points.length) return [this.w / 2, this.h / 2];
        const points = action.points.map(([x, y]) => screen(x, y));
        const closed = action.op === "polygon" || (action.op === "path" && action.closed);
        if (closed) points.push(points[0]);
        const part = partialPolyline(points, e);
        return part[part.length - 1] ?? points[0];
      }
      case "circle":
      case "ellipse": {
        const [sx, sy] = screen(action.x, action.y);
        const rx = (action.op === "circle" ? action.r : action.rx) * cam.zoom;
        const ry = (action.op === "circle" ? action.r : action.ry) * cam.zoom;
        const angle = -Math.PI / 2 + Math.PI * 2 * e;
        return [sx + Math.cos(angle) * rx, sy + Math.sin(angle) * ry];
      }
      case "rect": {
        let x = action.x;
        let y = action.y;
        let rw = action.w;
        let rh = action.h;
        if (rw < 0) {
          x += rw;
          rw = -rw;
        }
        if (rh < 0) {
          y += rh;
          rh = -rh;
        }
        const [sx, sy] = screen(x, y);
        return this.perimeterPoint(sx, sy, rw * cam.zoom, rh * cam.zoom, e);
      }
      case "plot": {
        const [bx, by] = screen(action.box[0], action.box[1]);
        return [bx + action.box[2] * cam.zoom * e, by + action.box[3] * cam.zoom * 0.5];
      }
      case "text": {
        const [sx, sy] = screen(action.x, action.y);
        const width = Math.min(620, action.text.length * action.size * 0.5) * cam.zoom;
        return [sx + width * e, sy];
      }
      case "table": {
        const [sx, sy] = screen(action.x, action.y);
        return [sx + Math.min(620, action.cols.length * 170) * cam.zoom * e, sy + 24 * cam.zoom];
      }
      case "highlight": {
        const [sx, sy] = screen(action.x, action.y);
        return [sx + action.w * cam.zoom * e, sy + action.h * cam.zoom * 0.5];
      }
      default: {
        const anchor = anchorOf(action);
        return anchor ? screen(anchor[0], anchor[1]) : [this.w / 2, this.h / 2];
      }
    }
  }

  private visibleItems(time: number, exportMode: boolean): AiItem[] {
    let start = 0;
    const upTo = exportMode ? Infinity : time;
    for (let i = 0; i < this.items.length; i++) {
      if (this.items[i].action.op === "clear" && this.items[i].at <= upTo) start = i + 1;
    }
    const out: AiItem[] = [];
    for (let i = start; i < this.items.length; i++) {
      const item = this.items[i];
      if (exportMode || item.at <= time) out.push(item);
    }
    return out;
  }

  private toScreen(wx: number, wy: number, cam: Camera, w: number, h: number): [number, number] {
    return [(wx - cam.x) * cam.zoom + w / 2, (wy - cam.y) * cam.zoom + h / 2];
  }

  private drawGrid(ctx: CanvasRenderingContext2D, cam: Camera, w: number, h: number) {
    const pal = this.palette;
    let spacing = 50;
    while (spacing * cam.zoom < 15) spacing *= 2;
    while (spacing * cam.zoom > 90) spacing /= 2;
    const [left, top] = this.toScreen(0, 0, cam, w, h);
    const [right, bottom] = this.toScreen(BOARD_W, BOARD_H, cam, w, h);
    ctx.save();
    ctx.fillStyle = pal.grid;
    const size = Math.max(1, Math.min(2, cam.zoom * 1.3));
    for (let x = 0; x <= BOARD_W + spacing; x += spacing) {
      const sx = left + x * cam.zoom;
      if (sx < left - 2 || sx > right + 2) continue;
      for (let y = 0; y <= BOARD_H + spacing; y += spacing) {
        const sy = top + y * cam.zoom;
        if (sy < top - 2 || sy > bottom + 2) continue;
        ctx.fillRect(sx, sy, size, size);
      }
    }
    ctx.restore();
  }

  private drawStrokes(ctx: CanvasRenderingContext2D, cam: Camera, glow: number, w: number, h: number) {
    const pal = this.palette;
    const all = this.live ? [...this.strokes, this.live] : this.strokes;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const stroke of all) {
      if (stroke.points.length < 2) continue;
      ctx.beginPath();
      smoothPath(
        ctx,
        stroke.points.map((p) => this.toScreen(p[0], p[1], cam, w, h)),
      );
      const color = resolveColor(stroke.color, pal);
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1, stroke.width * cam.zoom);
      ctx.globalAlpha = 0.95;
      if (glow) {
        ctx.shadowColor = withAlpha(color, 0.4);
        ctx.shadowBlur = 5;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }

  private labelChip(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    color: string,
    font: string,
    alpha: number,
    align: CanvasTextAlign = "left",
  ) {
    if (!text || alpha <= 0) return;
    ctx.save();
    ctx.font = font;
    const metrics = ctx.measureText(text);
    const padX = 6;
    const padY = 4;
    let bx = x;
    if (align === "center") bx = x - metrics.width / 2;
    else if (align === "right") bx = x - metrics.width;
    const bg = this.themeId === "paper" ? "rgba(247,242,230,0.82)" : "rgba(9,20,17,0.72)";
    ctx.globalAlpha = alpha * 0.9;
    ctx.fillStyle = bg;
    roundRect(ctx, bx - padX, y - 10 - padY, metrics.width + padX * 2, 20 + padY * 2, 6);
    ctx.fill();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  private drawAction(
    ctx: CanvasRenderingContext2D,
    action: BoardAction,
    p: number,
    cam: Camera,
    glow: number,
    w: number,
    h: number,
  ) {
    if (p <= 0) return;
    const pal = this.palette;
    const e = easeOut(p);

    if (action.op === "focus") {
      const item = this.items.find((i) => i.action === action);
      if (item && !this.focusSeen.has(item)) {
        this.focusSeen.add(item);
        this.focusOn(action.x, action.y, action.zoom);
      }
      return;
    }
    if (action.op === "clear") return;

    const color = resolveColor(action.color, pal);
    const baseOpacity = (action as { opacity?: number }).opacity ?? 1;
    const alpha = (action.op === "highlight" ? 1 : baseOpacity) * e;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (glow) {
      ctx.shadowColor = withAlpha(color, 0.35);
      ctx.shadowBlur = 4;
    }

    switch (action.op) {
      case "text": {
        const font = this.font(action.font, action.weight, action.size * cam.zoom);
        ctx.font = font;
        const maxW = (action.maxWidth > 0 ? action.maxWidth : Math.min(BOARD_W - action.x - 40, 1000)) * cam.zoom;
        const { lines } = wrapText(ctx, action.text, Math.max(60, maxW));
        const lineH = action.size * action.lineHeight * cam.zoom;
        const [sx, sy] = this.toScreen(action.x, action.y + (1 - e) * 10, cam, w, h);
        ctx.fillStyle = color;
        ctx.textAlign = action.align;
        ctx.textBaseline = "middle";
        lines.forEach((line, i) => ctx.fillText(line, sx, sy + i * lineH));
        break;
      }
      case "latex":
        break;
      case "arrow":
      case "line": {
        const pts = action.op === "arrow" ? arrowPoints(action.from, action.to, action.curve) : [action.from, action.to];
        const screenPts = pts.map((pt) => this.toScreen(pt[0], pt[1], cam, w, h));
        const part = partialPolyline(screenPts, e);
        ctx.lineWidth = Math.max(1, action.width * cam.zoom);
        if (action.dash) ctx.setLineDash([12 * cam.zoom, 10 * cam.zoom]);
        ctx.beginPath();
        part.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])));
        ctx.stroke();
        if (action.op === "arrow" && part.length > 1 && e > 0.72) {
          const tip = part[part.length - 1];
          const prev = part[Math.max(0, part.length - 3)];
          ctx.globalAlpha = alpha * Math.min(1, (e - 0.72) / 0.2);
          drawArrowHead(ctx, tip, prev, Math.max(1, action.width * cam.zoom));
        }
        if (action.op === "arrow" && action.label) {
          const mid = screenPts[Math.floor(screenPts.length / 2)];
          this.labelChip(
            ctx,
            action.label,
            mid[0],
            mid[1] - 16 * cam.zoom,
            color,
            this.font("sans", "500", 20 * cam.zoom),
            Math.max(0, (e - 0.55) / 0.45),
            "center",
          );
        }
        break;
      }
      case "rect": {
        let x = action.x;
        let y = action.y;
        let rw = action.w;
        let rh = action.h;
        if (rw < 0) {
          x += rw;
          rw = -rw;
        }
        if (rh < 0) {
          y += rh;
          rh = -rh;
        }
        const [sx, sy] = this.toScreen(x, y, cam, w, h);
        const sw = rw * cam.zoom;
        const sh = rh * cam.zoom;
        const r = action.radius * cam.zoom;
        if (action.fill !== "none" && action.fill !== "transparent") {
          ctx.globalAlpha = alpha * 0.9;
          ctx.fillStyle = resolveColor(action.fill, pal);
          roundRect(ctx, sx, sy, sw, sh, r);
          ctx.fill();
          ctx.globalAlpha = alpha;
          ctx.fillStyle = color;
        }
        ctx.lineWidth = Math.max(1, action.width * cam.zoom);
        if (action.dash) {
          ctx.setLineDash([12 * cam.zoom, 10 * cam.zoom]);
        } else {
          const perimeter = 2 * (sw + sh);
          ctx.setLineDash([perimeter * e, perimeter + 10]);
        }
        roundRect(ctx, sx, sy, sw, sh, r);
        ctx.stroke();
        ctx.setLineDash([]);
        if (action.label) {
          this.labelChip(
            ctx,
            action.label,
            sx + sw / 2,
            sy + sh / 2,
            color,
            this.font("sans", "500", Math.min(26 * cam.zoom, Math.max(13 * cam.zoom, sh * 0.26))),
            Math.max(0, (e - 0.4) / 0.6),
            "center",
          );
        }
        break;
      }
      case "circle":
      case "ellipse": {
        const [sx, sy] = this.toScreen(action.x, action.y, cam, w, h);
        const rx = (action.op === "circle" ? action.r : action.rx) * cam.zoom;
        const ry = (action.op === "circle" ? action.r : action.ry) * cam.zoom;
        if (action.fill !== "none" && action.fill !== "transparent") {
          ctx.globalAlpha = alpha * 0.85;
          ctx.fillStyle = resolveColor(action.fill, pal);
          ctx.beginPath();
          ctx.ellipse(sx, sy, Math.abs(rx), Math.abs(ry), 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = alpha;
          ctx.fillStyle = color;
        }
        ctx.lineWidth = Math.max(1, action.width * cam.zoom);
        if (action.dash) ctx.setLineDash([12 * cam.zoom, 10 * cam.zoom]);
        ctx.beginPath();
        ctx.ellipse(sx, sy, Math.abs(rx), Math.abs(ry), 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * e);
        ctx.stroke();
        ctx.setLineDash([]);
        if (action.label) {
          this.labelChip(
            ctx,
            action.label,
            sx,
            sy,
            color,
            this.font(
              "sans",
              "500",
              Math.min(26 * cam.zoom, Math.max(13 * cam.zoom, Math.min(Math.abs(rx), Math.abs(ry)) * 0.3)),
            ),
            Math.max(0, (e - 0.4) / 0.6),
            "center",
          );
        }
        break;
      }
      case "polygon":
      case "path": {
        if (action.points.length < 2) break;
        const screenPts = action.points.map((pt) => this.toScreen(pt[0], pt[1], cam, w, h));
        const closed = action.op === "polygon" || action.closed;
        const fillColor = action.fill !== "none" && action.fill !== "transparent" ? resolveColor(action.fill, pal) : null;
        if (fillColor) {
          ctx.globalAlpha = alpha * 0.55;
          ctx.fillStyle = fillColor;
          ctx.beginPath();
          if (action.op === "path" && action.smooth) smoothPath(ctx, screenPts, closed);
          else {
            screenPts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])));
            if (closed) ctx.closePath();
          }
          ctx.fill();
          ctx.globalAlpha = alpha;
          ctx.fillStyle = color;
        }
        const loop = closed ? [...screenPts, screenPts[0]] : screenPts;
        const part = partialPolyline(loop, e);
        ctx.lineWidth = Math.max(1, action.width * cam.zoom);
        if (action.dash) ctx.setLineDash([12 * cam.zoom, 10 * cam.zoom]);
        ctx.beginPath();
        if (action.op === "path" && action.smooth) smoothPath(ctx, part, closed && e >= 1);
        else part.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])));
        ctx.stroke();
        ctx.setLineDash([]);
        if (action.op === "polygon" && action.label) {
          const cx = screenPts.reduce((s, pt) => s + pt[0], 0) / screenPts.length;
          const cy = screenPts.reduce((s, pt) => s + pt[1], 0) / screenPts.length;
          this.labelChip(ctx, action.label, cx, cy, color, this.font("sans", "500", 20 * cam.zoom), Math.max(0, (e - 0.5) / 0.5), "center");
        }
        break;
      }
      case "plot": {
        const [bx, by] = this.toScreen(action.box[0], action.box[1], cam, w, h);
        const bw = action.box[2] * cam.zoom;
        const bh = action.box[3] * cam.zoom;
        const data = plotPoints(action);
        ctx.globalAlpha = alpha * 0.5;
        ctx.lineWidth = 1;
        ctx.strokeStyle = pal.dim;
        ctx.setLineDash([6, 8]);
        ctx.strokeRect(bx, by, bw, bh);
        ctx.setLineDash([]);
        if (action.grid && data) {
          ctx.globalAlpha = alpha * 0.22;
          ctx.strokeStyle = pal.dim;
          for (let i = 1; i < 4; i++) {
            const gx = bx + (bw * i) / 4;
            const gy = by + (bh * i) / 4;
            ctx.beginPath();
            ctx.moveTo(gx, by);
            ctx.lineTo(gx, by + bh);
            ctx.moveTo(bx, gy);
            ctx.lineTo(bx + bw, gy);
            ctx.stroke();
          }
        }
        if (!data) {
          this.labelChip(ctx, "plot unavailable", bx + 8, by + 18, pal.dim, this.font("sans", "500", 18 * cam.zoom), alpha);
          break;
        }
        const xZero = bx + ((0 - data.xMin) / (data.xMax - data.xMin)) * bw;
        const yZero = by + bh - ((0 - data.yMin) / (data.yMax - data.yMin)) * bh;
        ctx.globalAlpha = alpha * 0.4;
        ctx.strokeStyle = pal.dim;
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (xZero >= bx && xZero <= bx + bw) {
          ctx.moveTo(xZero, by);
          ctx.lineTo(xZero, by + bh);
        }
        if (yZero >= by && yZero <= by + bh) {
          ctx.moveTo(bx, yZero);
          ctx.lineTo(bx + bw, yZero);
        }
        ctx.stroke();
        ctx.save();
        ctx.beginPath();
        ctx.rect(bx, by - 2, Math.max(0, bw * e), bh + 4);
        ctx.clip();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1, action.width * cam.zoom);
        if (action.dash) ctx.setLineDash([10 * cam.zoom, 8 * cam.zoom]);
        ctx.beginPath();
        let started = false;
        for (const pt of data.points) {
          if (!Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) {
            started = false;
            continue;
          }
          const [sx, sy] = this.toScreen(pt[0], pt[1], cam, w, h);
          if (!started) {
            ctx.moveTo(sx, sy);
            started = true;
          } else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
        if (action.label) {
          this.labelChip(ctx, action.label, bx + 10, by - 12, color, this.font("sans", "600", 19 * cam.zoom), Math.max(0, (e - 0.5) / 0.5));
        }
        ctx.globalAlpha = alpha * 0.6;
        ctx.fillStyle = pal.dim;
        ctx.font = this.font("sans", "500", 14 * cam.zoom);
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(roundTick(data.xMin), bx, by + bh + 6 * cam.zoom);
        ctx.textAlign = "right";
        ctx.fillText(roundTick(data.xMax), bx + bw, by + bh + 6 * cam.zoom);
        ctx.textBaseline = "bottom";
        ctx.fillText(roundTick(data.yMax), bx - 6 * cam.zoom, by);
        ctx.fillText(roundTick(data.yMin), bx - 6 * cam.zoom, by + bh);
        break;
      }
      case "table": {
        if (!action.cols.length && !action.rows.length) break;
        const cols = action.cols.length ? action.cols : action.rows[0] ?? [];
        const rows = action.rows;
        const [sx, sy] = this.toScreen(action.x, action.y, cam, w, h);
        const fs = action.fontSize * cam.zoom;
        const rowH = action.rowHeight * cam.zoom;
        ctx.font = this.font("sans", "500", fs);
        const widths = cols.map((col, i) => {
          let cw = ctx.measureText(col).width;
          for (const row of rows) cw = Math.max(cw, ctx.measureText(row[i] ?? "").width);
          return cw + 34 * cam.zoom;
        });
        const totalW = widths.reduce((a, b) => a + b, 0);
        const scale = totalW > 1180 * cam.zoom ? (1180 * cam.zoom) / totalW : 1;
        const colW = widths.map((cw) => cw * scale);
        const headerH = rowH * 1.12;
        const tableH = headerH + rows.length * rowH;
        const width = colW.reduce((a, b) => a + b, 0);
        ctx.globalAlpha = alpha * 0.16;
        ctx.fillStyle = color;
        ctx.fillRect(sx, sy, width, headerH);
        ctx.globalAlpha = alpha * 0.7;
        ctx.strokeStyle = pal.dim;
        ctx.lineWidth = Math.max(1, action.width * cam.zoom * 0.6);
        ctx.strokeRect(sx, sy, width, tableH);
        for (let i = 1; i < cols.length; i++) {
          const x = sx + colW.slice(0, i).reduce((a, b) => a + b, 0);
          ctx.beginPath();
          ctx.moveTo(x, sy);
          ctx.lineTo(x, sy + tableH);
          ctx.stroke();
        }
        for (let r = 0; r <= rows.length; r++) {
          const y = sy + headerH + r * rowH;
          ctx.beginPath();
          ctx.moveTo(sx, y);
          ctx.lineTo(sx + width, y);
          ctx.stroke();
        }
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        ctx.font = this.font("sans", "600", fs);
        let cx = sx;
        for (let i = 0; i < cols.length; i++) {
          ctx.fillText(cols[i], cx + 14 * cam.zoom, sy + headerH / 2);
          cx += colW[i];
        }
        ctx.font = this.font("sans", "400", fs);
        for (let r = 0; r < rows.length; r++) {
          const rowAlpha = Math.max(0, Math.min(1, (e - (r / Math.max(1, rows.length)) * 0.7) / 0.3));
          ctx.globalAlpha = alpha * rowAlpha;
          let x = sx;
          for (let i = 0; i < cols.length; i++) {
            ctx.fillText(rows[r][i] ?? "", x + 14 * cam.zoom, sy + headerH + r * rowH + rowH / 2);
            x += colW[i];
          }
        }
        break;
      }
      case "point": {
        const [sx, sy] = this.toScreen(action.x, action.y, cam, w, h);
        const r = Math.max(2, action.size * cam.zoom);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = alpha * 0.35;
        ctx.beginPath();
        ctx.arc(sx, sy, r * 2.6, 0, Math.PI * 2);
        ctx.fill();
        if (action.label) {
          this.labelChip(ctx, action.label, sx + r + 8 * cam.zoom, sy - r - 10 * cam.zoom, color, this.font("sans", "500", 19 * cam.zoom), Math.max(0, (e - 0.5) / 0.5));
        }
        break;
      }
      case "highlight": {
        const [sx, sy] = this.toScreen(action.x, action.y, cam, w, h);
        const sw = action.w * cam.zoom;
        const sh = action.h * cam.zoom;
        ctx.save();
        ctx.beginPath();
        ctx.rect(sx, sy, sw * e, sh);
        ctx.clip();
        ctx.globalAlpha = action.opacity * e;
        ctx.fillStyle = color;
        roundRect(ctx, sx, sy, sw, sh, action.radius * cam.zoom);
        ctx.fill();
        ctx.restore();
        break;
      }
      case "stamp": {
        const [sx, sy] = this.toScreen(action.x, action.y, cam, w, h);
        const s = Math.max(0.01, easeOutBack(Math.min(1, p * 1.25)));
        ctx.save();
        ctx.translate(sx, sy);
        ctx.scale(s, s);
        ctx.lineWidth = Math.max(2, 4 * cam.zoom);
        ctx.strokeStyle = color;
        stampPath(ctx, action.icon, 0, 0, action.size * cam.zoom);
        if (["star", "heart", "spark", "bulb"].includes(action.icon)) {
          ctx.globalAlpha = alpha * 0.12;
          ctx.fillStyle = color;
          ctx.fill();
          ctx.globalAlpha = alpha;
        }
        ctx.stroke();
        if (action.label) {
          ctx.globalAlpha = alpha;
          ctx.fillStyle = color;
          ctx.font = this.font("hand", "600", 22 * cam.zoom);
          ctx.textAlign = "center";
          ctx.textBaseline = "top";
          ctx.fillText(action.label, 0, action.size * 0.62 * cam.zoom);
        }
        ctx.restore();
        break;
      }
    }
    ctx.restore();
  }

  /** Sync KaTeX elements to the current camera + reveal state. */
  syncLatex(time: number) {
    if (typeof document === "undefined") return;
    const visible = this.visibleItems(time, false);
    const wanted = new Set<AiItem>();
    for (const item of visible) {
      if (item.action.op !== "latex") continue;
      wanted.add(item);
      let el = this.latex.get(item);
      if (!el) {
        el = document.createElement("div");
        el.className = "board-latex";
        try {
          katex.render(item.action.tex, el, {
            throwOnError: false,
            displayMode: false,
            strict: false,
            trust: false,
            output: "html",
          });
        } catch {
          el.textContent = item.action.tex;
        }
        this.overlay.appendChild(el);
        this.latex.set(item, el);
      }
      const p = Math.max(0, Math.min(1, (time - item.at) / item.duration));
      const e = easeOut(p);
      const [sx, sy] = this.toScreen(item.action.x, item.action.y, this.camera, this.w, this.h);
      el.style.opacity = String(e);
      el.style.color = resolveColor(item.action.color, this.palette);
      el.style.fontSize = `${item.action.size * this.camera.zoom}px`;
      el.style.left = `${sx}px`;
      el.style.top = `${sy}px`;
      el.style.transform =
        item.action.align === "center"
          ? "translate(-50%, -50%)"
          : item.action.align === "right"
            ? "translate(-100%, -50%)"
            : "translate(0, -50%)";
      el.style.visibility = e > 0.01 ? "visible" : "hidden";
    }
    for (const [item, el] of this.latex) {
      if (!wanted.has(item)) {
        el.remove();
        this.latex.delete(item);
      }
    }
  }

  /** Render the full 1600x900 page to a PNG data URL (LaTeX overlay excluded). */
  exportPageDataUrl(): string {
    const scale = 2;
    const out = document.createElement("canvas");
    out.width = BOARD_W * scale;
    out.height = BOARD_H * scale;
    const ctx = out.getContext("2d");
    if (!ctx) return this.canvas.toDataURL("image/png");
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    this.paint(ctx, BOARD_W, BOARD_H, { x: BOARD_W / 2, y: BOARD_H / 2, zoom: 1 }, now(), true);
    return out.toDataURL("image/png");
  }

  destroy() {
    this.stop();
    this.handEl = null;
    for (const el of this.latex.values()) el.remove();
    this.latex.clear();
    this.strokes = [];
    this.items = [];
  }
}
