import type { BoardAction } from "@/lib/lesson";
import { compile } from "@/lib/expr";
import { withAlpha } from "./theme";

export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

export function polylineLength(points: [number, number][]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  }
  return total;
}

export function partialPolyline(points: [number, number][], t: number): [number, number][] {
  if (points.length < 2) return points;
  const target = polylineLength(points) * Math.max(0, Math.min(1, t));
  const out: [number, number][] = [points[0]];
  let acc = 0;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const seg = Math.hypot(x1 - x0, y1 - y0);
    if (acc + seg >= target) {
      const f = seg === 0 ? 0 : (target - acc) / seg;
      out.push([x0 + (x1 - x0) * f, y0 + (y1 - y0) * f]);
      break;
    }
    out.push([x1, y1]);
    acc += seg;
  }
  return out;
}

export function arrowPoints(from: [number, number], to: [number, number], curve: number): [number, number][] {
  const [x0, y0] = from;
  const [x1, y1] = to;
  if (!curve) return [from, to];
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const cx = mx - dy * curve;
  const cy = my + dx * curve;
  const pts: [number, number][] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const u = 1 - t;
    pts.push([u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1]);
  }
  return pts;
}

export function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  tip: [number, number],
  prev: [number, number],
  width: number,
) {
  const angle = Math.atan2(tip[1] - prev[1], tip[0] - prev[0]);
  const size = Math.max(10, width * 2.6);
  ctx.beginPath();
  ctx.moveTo(tip[0], tip[1]);
  ctx.lineTo(tip[0] - size * Math.cos(angle - 0.42), tip[1] - size * Math.sin(angle - 0.42));
  ctx.moveTo(tip[0], tip[1]);
  ctx.lineTo(tip[0] - size * Math.cos(angle + 0.42), tip[1] - size * Math.sin(angle + 0.42));
  ctx.stroke();
}

export function smoothPath(ctx: CanvasRenderingContext2D, points: [number, number][], closed = false) {
  if (points.length < 2) return;
  ctx.moveTo(points[0][0], points[0][1]);
  if (points.length === 2) {
    ctx.lineTo(points[1][0], points[1][1]);
    return;
  }
  for (let i = 1; i < points.length - 1; i++) {
    const mx = (points[i][0] + points[i + 1][0]) / 2;
    const my = (points[i][1] + points[i + 1][1]) / 2;
    ctx.quadraticCurveTo(points[i][0], points[i][1], mx, my);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last[0], last[1]);
  if (closed) ctx.closePath();
}

export type WrapResult = { lines: string[]; width: number };

export function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): WrapResult {
  const lines: string[] = [];
  let widest = 0;
  for (const paragraph of text.split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }
    let line = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${line} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) line = candidate;
      else {
        lines.push(line);
        line = words[i];
      }
    }
    lines.push(line);
  }
  for (const line of lines) widest = Math.max(widest, ctx.measureText(line).width);
  return { lines, width: widest };
}

export function plotPoints(action: Extract<BoardAction, { op: "plot" }>): {
  points: [number, number][];
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  box: [number, number, number, number];
} | null {
  const [bx, by, bw, bh] = action.box;
  const [xMin, xMax] = action.xr[0] < action.xr[1] ? action.xr : [action.xr[1], action.xr[0]];
  if (!Number.isFinite(xMin) || !Number.isFinite(xMax) || xMax - xMin < 1e-6) return null;
  let fn: (scope: Record<string, number>) => number;
  try {
    fn = compile(action.expr);
  } catch {
    return null;
  }
  const samples = 320;
  const raw: { x: number; y: number }[] = [];
  for (let i = 0; i <= samples; i++) {
    const x = xMin + ((xMax - xMin) * i) / samples;
    try {
      const y = fn({ x });
      raw.push({ x, y: Number.isFinite(y) ? y : NaN });
    } catch {
      raw.push({ x, y: NaN });
    }
  }
  let yMin = action.yr[0];
  let yMax = action.yr[1];
  if (action.autoY) {
    const finite = raw.map((p) => p.y).filter((y) => Number.isFinite(y) && Math.abs(y) < 1e5);
    if (!finite.length) return null;
    yMin = Math.min(...finite);
    yMax = Math.max(...finite);
    const pad = Math.max((yMax - yMin) * 0.12, 0.5);
    yMin -= pad;
    yMax += pad;
  }
  if (yMax - yMin < 1e-6) return null;
  const sx = (x: number) => bx + ((x - xMin) / (xMax - xMin)) * bw;
  const sy = (y: number) => by + bh - ((y - yMin) / (yMax - yMin)) * bh;
  const points: [number, number][] = [];
  for (const p of raw) {
    if (!Number.isFinite(p.y)) {
      points.push([NaN, NaN]);
    } else {
      points.push([sx(p.x), Math.max(by - bh, Math.min(by + bh * 2, sy(p.y)))]);
    }
  }
  return { points, xMin, xMax, yMin, yMax, box: [bx, by, bw, bh] };
}

export function stampPath(
  ctx: CanvasRenderingContext2D,
  icon: string,
  x: number,
  y: number,
  size: number,
) {
  const r = size / 2;
  ctx.beginPath();
  switch (icon) {
    case "check":
      ctx.moveTo(x - r * 0.7, y);
      ctx.lineTo(x - r * 0.15, y + r * 0.55);
      ctx.lineTo(x + r * 0.8, y - r * 0.6);
      break;
    case "star": {
      for (let i = 0; i < 10; i++) {
        const angle = -Math.PI / 2 + (i * Math.PI) / 5;
        const rad = i % 2 === 0 ? r : r * 0.45;
        const px = x + Math.cos(angle) * rad;
        const py = y + Math.sin(angle) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case "warn":
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y + r * 0.8);
      ctx.lineTo(x - r, y + r * 0.8);
      ctx.closePath();
      break;
    case "heart":
      ctx.moveTo(x, y + r * 0.75);
      ctx.bezierCurveTo(x - r * 1.5, y - r * 0.25, x - r * 0.5, y - r * 1.05, x, y - r * 0.35);
      ctx.bezierCurveTo(x + r * 0.5, y - r * 1.05, x + r * 1.5, y - r * 0.25, x, y + r * 0.75);
      break;
    case "bulb":
      ctx.arc(x, y - r * 0.15, r * 0.62, Math.PI * 0.15, Math.PI * 0.85, true);
      ctx.lineTo(x + r * 0.25, y + r * 0.55);
      ctx.lineTo(x - r * 0.25, y + r * 0.55);
      ctx.closePath();
      break;
    case "spark": {
      for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI) / 4;
        const rad = i % 2 === 0 ? r : r * 0.32;
        const px = x + Math.cos(angle) * rad;
        const py = y + Math.sin(angle) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    default:
      ctx.arc(x, y, r * 0.7, 0, Math.PI * 2);
  }
}

export function drawLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  font: string,
  alpha = 1,
  align: CanvasTextAlign = "left",
) {
  if (!text) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function faint(color: string, alpha: number): string {
  return withAlpha(color, alpha);
}
