"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import type { LessonStep } from "@/lib/lesson";
import { BoardEngine, type Camera } from "@/lib/board/engine";
import { THEMES, THEME_LABELS, type BoardThemeId, type Palette } from "@/lib/board/theme";
import { estimateSpeechMs } from "@/lib/player";

type Tool = "pen" | "eraser" | "hand";

export type BoardHandle = {
  beginLesson: () => void;
  showStep: (steps: LessonStep[], index: number, animate: boolean, speechMs?: number) => void;
  clearAi: () => void;
  fit: () => void;
  exportPng: () => Promise<void>;
  getCamera: () => Camera | null;
};

const COLORS = ["chalk", "amber", "mint", "coral", "sky", "violet"] as const;

function Icon({ name }: { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    pen: (
      <>
        <path d="M12 19l7-7 3 3-7 7-3-3z" />
        <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z" />
        <path d="M2 2l7.586 7.586" />
        <circle cx="11" cy="11" r="2" />
      </>
    ),
    eraser: (
      <>
        <path d="M20 20H8l-5-5a2 2 0 010-2.8L13 3l8 8-7 7" />
        <path d="M9 15l6-6" />
      </>
    ),
    hand: (
      <>
        <path d="M18 11V6a2 2 0 00-4 0v5" />
        <path d="M14 10V4a2 2 0 00-4 0v6" />
        <path d="M10 10.5V6a2 2 0 00-4 0v8" />
        <path d="M18 8a2 2 0 114 0v6a8 8 0 01-8 8h-2c-2.8 0-4.5-.86-6-2.34l-3.6-3.6a2 2 0 012.83-2.82L7 15" />
      </>
    ),
    undo: (
      <>
        <path d="M9 14L4 9l5-5" />
        <path d="M4 9h10.5a5.5 5.5 0 010 11H11" />
      </>
    ),
    trash: (
      <>
        <path d="M3 6h18" />
        <path d="M19 6l-1 14H6L5 6" />
        <path d="M10 11v6M14 11v6" />
        <path d="M9 6V4h6v2" />
      </>
    ),
    download: (
      <>
        <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
        <path d="M7 10l5 5 5-5" />
        <path d="M12 15V3" />
      </>
    ),
    fit: (
      <>
        <path d="M8 3H5a2 2 0 00-2 2v3" />
        <path d="M21 8V5a2 2 0 00-2-2h-3" />
        <path d="M3 16v3a2 2 0 002 2h3" />
        <path d="M16 21h3a2 2 0 002-2v-3" />
      </>
    ),
    expand: (
      <>
        <path d="M15 3h6v6" />
        <path d="M9 21H3v-6" />
        <path d="M21 3l-7 7" />
        <path d="M3 21l7-7" />
      </>
    ),
  };
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name] ?? null}
    </svg>
  );
}

const Board = forwardRef<BoardHandle, {
  theme: BoardThemeId;
  reducedMotion: boolean;
  speaking?: boolean;
  awake?: boolean;
  onToast?: (message: string) => void;
}>(function Board({ theme, reducedMotion, speaking = false, awake = false, onToast }, ref) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const handRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<BoardEngine | null>(null);
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState<(typeof COLORS)[number]>("chalk");
  const [width, setWidth] = useState(4);
  const [zoom, setZoom] = useState(1);
  const [inkCount, setInkCount] = useState(0);
  const [exporting, setExporting] = useState(false);

  const toolRef = useRef(tool);
  const colorRef = useRef(color);
  const widthRef = useRef(width);
  toolRef.current = tool;
  colorRef.current = color;
  widthRef.current = width;

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const panRef = useRef<{ last: { x: number; y: number } } | null>(null);
  const pinchRef = useRef<{ dist: number; mid: { x: number; y: number }; zoom: number; cam: Camera } | null>(null);
  const drawingRef = useRef(false);
  const erasingRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const overlay = overlayRef.current;
    if (!canvas || !overlay) return;
    const engine = new BoardEngine(canvas, overlay, theme);
    engine.attachHand(handRef.current);
    engineRef.current = engine;
    engine.onCameraChange((cam) => setZoom(cam.zoom));
    engine.start();
    const ro = new ResizeObserver(() => engine.resize());
    ro.observe(canvas);
    return () => {
      ro.disconnect();
      engine.destroy();
      engineRef.current = null;
    };
    // The engine is created once; theme changes are applied below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setTheme(theme);
  }, [theme]);

  useEffect(() => {
    engineRef.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion]);

  useEffect(() => {
    engineRef.current?.setSpeaking(speaking);
  }, [speaking]);

  useEffect(() => {
    engineRef.current?.setAwake(awake);
  }, [awake]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      engineRef.current?.zoomBy(Math.exp(-event.deltaY * 0.0014), [event.clientX - rect.left, event.clientY - rect.top]);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, []);

  const rel = (event: React.PointerEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    if (!engine) return;
    const p = rel(event);
    pointers.current.set(event.pointerId, p);
    event.currentTarget.setPointerCapture(event.pointerId);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinchRef.current = {
        dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
        mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        zoom: engine.getCamera().zoom,
        cam: engine.getCamera(),
      };
      drawingRef.current = false;
      erasingRef.current = false;
      engine.endStroke();
      return;
    }
    if (event.button === 1 || toolRef.current === "hand") {
      panRef.current = { last: p };
      return;
    }
    const world = engine.screenToWorld(p.x, p.y);
    if (toolRef.current === "pen") {
      drawingRef.current = true;
      engine.beginStroke(colorRef.current, widthRef.current, world);
    } else if (toolRef.current === "eraser") {
      erasingRef.current = true;
      engine.eraseAt(world, 26 / engine.getCamera().zoom);
    }
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    if (!engine) return;
    const p = rel(event);
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, p);
    if (pointers.current.size === 2 && pinchRef.current) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const pinch = pinchRef.current;
      const zoom = Math.max(0.2, Math.min(4, pinch.zoom * (dist / pinch.dist)));
      engine.setCamera({
        x: pinch.cam.x - (mid.x - pinch.mid.x) / pinch.zoom,
        y: pinch.cam.y - (mid.y - pinch.mid.y) / pinch.zoom,
        zoom,
      });
      return;
    }
    if (panRef.current) {
      engine.panBy(p.x - panRef.current.last.x, p.y - panRef.current.last.y);
      panRef.current.last = p;
      return;
    }
    const world = engine.screenToWorld(p.x, p.y);
    if (drawingRef.current) engine.extendStroke(world);
    else if (erasingRef.current) engine.eraseAt(world, 26 / engine.getCamera().zoom);
  };

  const endPointer = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinchRef.current = null;
    if (pointers.current.size === 0) {
      panRef.current = null;
      if (drawingRef.current) {
        engine?.endStroke();
        drawingRef.current = false;
        setInkCount(engine?.userStrokeCount() ?? 0);
      }
      erasingRef.current = false;
    }
  };

  const exportPng = useCallback(async () => {
    const surface = surfaceRef.current;
    if (!surface || exporting) return;
    setExporting(true);
    try {
      const { toPng } = await import("html-to-image");
      const data = await toPng(surface, {
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: THEMES[theme].bgBottom,
        filter: (node) => !(node instanceof HTMLElement && node.dataset.noExport === "true"),
      });
      const link = document.createElement("a");
      link.download = `lumen-board-${new Date().toISOString().slice(0, 10)}.png`;
      link.href = data;
      link.click();
      onToast?.("Board saved as a PNG.");
    } catch {
      const data = engineRef.current?.exportPageDataUrl();
      if (data) {
        const link = document.createElement("a");
        link.download = "lumen-board.png";
        link.href = data;
        link.click();
        onToast?.("Board saved (math labels omitted from this fallback).");
      } else onToast?.("Couldn't save the board.");
    } finally {
      setExporting(false);
    }
  }, [exporting, onToast, theme]);

  useImperativeHandle(
    ref,
    () => ({
      beginLesson: () => {
        const engine = engineRef.current;
        if (!engine) return;
        engine.clearAi();
        engine.fit(true);
        setInkCount(engine.userStrokeCount());
      },
      showStep: (steps, index, animate, speechMs) => {
        const engine = engineRef.current;
        if (!engine) return;
        engine.clearAi();
        let base = index;
        while (base > 0 && steps[base]?.keep) base -= 1;
        const previous = steps
          .slice(base, index)
          .flatMap((step) => step.board)
          .filter((a) => a.op !== "focus");
        if (previous.length) engine.addActions(previous, { instant: true });
        const current = steps[index]?.board ?? [];
        const estimated = speechMs ?? estimateSpeechMs(steps[index]?.say ?? "", 1);
        // Let the voice lead. Spread the drawing across the narration instead
        // of dumping every stroke in the first second.
        const gap = Math.max(380, Math.min(1800, (estimated * 0.8) / Math.max(1, current.length)));
        engine.addActions(current, { instant: !animate, gapMs: gap, startDelay: 480 });
      },
      clearAi: () => engineRef.current?.clearAi(),
      fit: () => engineRef.current?.fit(true),
      getCamera: () => engineRef.current?.getCamera() ?? null,
      exportPng,
    }),
    [exportPng],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (event.metaKey || event.ctrlKey) {
        if (event.key.toLowerCase() === "z") {
          event.preventDefault();
          engineRef.current?.undoUser();
          setInkCount(engineRef.current?.userStrokeCount() ?? 0);
        }
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "p") setTool("pen");
      else if (key === "e") setTool("eraser");
      else if (key === "h") setTool("hand");
      else if (key === "0") engineRef.current?.fit(true);
      else if (key === "d") void exportPng();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [exportPng]);

  const palette: Palette = THEMES[theme];

  return (
    <div className={`board ${speaking ? "is-speaking" : ""}`} ref={wrapRef} data-tool={tool} data-theme={theme}>
      <div className="board-surface" ref={surfaceRef}>
        <canvas
          ref={canvasRef}
          className={`board-canvas tool-${tool}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endPointer}
          onPointerCancel={endPointer}
          onLostPointerCapture={endPointer}
        />
        <div ref={overlayRef} className="board-latex-layer" aria-hidden="true" />
        <div className="board-noise" aria-hidden="true" />
        <div ref={handRef} className="tutor-hand" data-no-export="true" aria-hidden="true">
          <span className="tutor-hand-glow" />
          <svg className="tutor-hand-svg" viewBox="0 0 64 72" fill="none" aria-hidden="true">
            <path className="chalk-shadow" d="M12 11 L27 17 L54 56 L44 66 L8 29 Z" />
            <path className="chalk-body" d="M10 8 L26 14 L52 54 L43 63 L6 24 Z" />
            <path className="chalk-highlight" d="M17 16 L45 54" />
            <path className="chalk-tip" d="M10 8 L6 24 L2 4 Z" />
            <circle className="chalk-glow" cx="5" cy="6" r="3.4" />
            <path className="chalk-trail" d="M5 6 C-2 17 1 30 12 37" />
          </svg>
        </div>
      </div>

      <div className="board-tools" role="toolbar" aria-label="Board tools">
        <div className="tool-group">
          <button type="button" className={`icon-btn ${tool === "pen" ? "on" : ""}`} onClick={() => setTool("pen")} aria-label="Pen (P)" title="Pen (P)">
            <Icon name="pen" />
          </button>
          <button type="button" className={`icon-btn ${tool === "eraser" ? "on" : ""}`} onClick={() => setTool("eraser")} aria-label="Eraser (E)" title="Eraser (E)">
            <Icon name="eraser" />
          </button>
          <button type="button" className={`icon-btn ${tool === "hand" ? "on" : ""}`} onClick={() => setTool("hand")} aria-label="Pan (H)" title="Pan (H)">
            <Icon name="hand" />
          </button>
        </div>
        <div className="tool-divider" />
        <div className="tool-colors" aria-label="Ink color">
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={`color-dot ${color === c ? "on" : ""}`}
              style={{ background: palette[c] }}
              onClick={() => {
                setColor(c);
                setTool("pen");
              }}
              aria-label={`${c} ink`}
              title={`${c} ink`}
            />
          ))}
        </div>
        <div className="tool-width">
          <input
            type="range"
            min={2}
            max={14}
            step={1}
            value={width}
            onChange={(e) => setWidth(Number(e.target.value))}
            aria-label="Ink width"
            title="Ink width"
          />
        </div>
        <div className="tool-divider" />
        <button
          type="button"
          className="icon-btn"
          onClick={() => {
            engineRef.current?.undoUser();
            setInkCount(engineRef.current?.userStrokeCount() ?? 0);
          }}
          aria-label="Undo your ink"
          title="Undo your ink (⌘Z)"
          disabled={inkCount === 0}
        >
          <Icon name="undo" />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => {
            engineRef.current?.clearUser();
            setInkCount(0);
            onToast?.("Your ink is cleared. Lumen's notes stay.");
          }}
          aria-label="Clear your ink"
          title="Clear your ink"
          disabled={inkCount === 0}
        >
          <Icon name="trash" />
        </button>
        <div className="tool-divider" />
        <button type="button" className="icon-btn" onClick={() => engineRef.current?.fit(true)} aria-label="Fit board" title="Fit board (0)">
          <Icon name="fit" />
        </button>
        <button type="button" className="icon-btn" onClick={() => void exportPng()} aria-label="Save board as PNG" title="Save PNG (D)" disabled={exporting}>
          <Icon name="download" />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => {
            const node = wrapRef.current;
            if (!node) return;
            if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
            else node.requestFullscreen?.().catch(() => undefined);
          }}
          aria-label="Fullscreen board"
          title="Fullscreen"
        >
          <Icon name="expand" />
        </button>
        <span className="tool-zoom" aria-label={`Zoom ${Math.round(zoom * 100)} percent`}>{Math.round(zoom * 100)}%</span>
        <span className="tool-theme">{THEME_LABELS[theme]}</span>
      </div>
    </div>
  );
});

export default Board;
