export type BoardThemeId = "midnight" | "chalk" | "paper";

export type Palette = {
  bgTop: string;
  bgBottom: string;
  grid: string;
  vignette: string;
  chalk: string;
  amber: string;
  mint: string;
  coral: string;
  sky: string;
  violet: string;
  dim: string;
  glow: number;
};

export const THEMES: Record<BoardThemeId, Palette> = {
  midnight: {
    bgTop: "#0d1a17",
    bgBottom: "#07110f",
    grid: "rgba(214, 236, 226, 0.05)",
    vignette: "rgba(0,0,0,0.55)",
    chalk: "#f4efe3",
    amber: "#f5c26b",
    mint: "#8ce3c3",
    coral: "#ff8a7a",
    sky: "#8ab4ff",
    violet: "#c4a7ff",
    dim: "#93a79f",
    glow: 1,
  },
  chalk: {
    bgTop: "#21463c",
    bgBottom: "#16342c",
    grid: "rgba(240, 255, 247, 0.06)",
    vignette: "rgba(0,0,0,0.42)",
    chalk: "#f7f2e6",
    amber: "#ffd27a",
    mint: "#9ff0cf",
    coral: "#ff9a8a",
    sky: "#9cc4ff",
    violet: "#d2b8ff",
    dim: "#a9c1b6",
    glow: 1.25,
  },
  paper: {
    bgTop: "#f7f2e6",
    bgBottom: "#eae2d1",
    grid: "rgba(38, 51, 45, 0.07)",
    vignette: "rgba(90, 74, 45, 0.10)",
    chalk: "#26332d",
    amber: "#a86414",
    mint: "#1f7a5a",
    coral: "#c2453a",
    sky: "#2b62b8",
    violet: "#6b4bb5",
    dim: "#78837c",
    glow: 0,
  },
};

export const THEME_IDS: BoardThemeId[] = ["midnight", "chalk", "paper"];

export const THEME_LABELS: Record<BoardThemeId, string> = {
  midnight: "Midnight",
  chalk: "Chalkboard",
  paper: "Paper",
};

const PALETTE_KEYS = new Set([
  "chalk",
  "amber",
  "mint",
  "coral",
  "sky",
  "violet",
  "dim",
]);

export function resolveColor(color: string | undefined, palette: Palette): string {
  if (!color) return palette.chalk;
  const key = color.trim().toLowerCase();
  if (PALETTE_KEYS.has(key)) return palette[key as keyof Palette] as string;
  if (key === "white") return "#ffffff";
  if (key === "black") return "#000000";
  if (key === "none" || key === "transparent") return "transparent";
  return color;
}

export function withAlpha(hex: string, alpha: number): string {
  if (alpha >= 1) return hex;
  if (hex.startsWith("rgba") || hex.startsWith("rgb")) {
    return hex.replace(/rgba?\(([^)]+)\)/, (_m, inner: string) => {
      const parts = inner.split(",").map((p) => p.trim());
      return `rgba(${parts[0]}, ${parts[1]}, ${parts[2]}, ${alpha})`;
    });
  }
  if (!hex.startsWith("#")) return hex;
  let h = hex.slice(1);
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = parseInt(h.slice(0, 6), 16);
  if (!Number.isFinite(n)) return hex;
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
