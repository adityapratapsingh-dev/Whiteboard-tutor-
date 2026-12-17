# Lumen — the AI whiteboard tutor

Lumen turns a spoken question into a live, narrated lesson. It plans a short script, draws each step on a canvas whiteboard, writes the math, and opens a 3D scene when a flat picture isn't enough. Everything is explained on the board itself — captions and voice, no chat panel. It runs free in preview mode, and a free Groq API key unlocks lessons about anything.

```
Tap the mic and ask  ->  Groq plans a lesson  ->  the board draws it  ->  the voice explains it
```

## What it does

- **Animated whiteboard lessons.** Lines, circles, arrows, plots, tables, equations, highlights, stamps and handwriting are revealed in sync with the narration.
- **Real 3D diagrams.** Molecules, the solar system, vectors, surfaces, graphs and custom object scenes rendered with three.js, with orbit controls and animated rotation.
- **Talk to Lumen.** Tap the mic (or press `M`) and ask out loud. Voice input uses the browser's speech recognition, pauses the lesson first so the mic doesn't hear Lumen, and sends the question as soon as you stop talking. Typing still works in the same ask bar if a browser has no speech recognition.
- **A human-sounding voice.** The browser's best natural voice is the default (free, no API calls). Narration is split into phrases with real breathing pauses, and math is rewritten into spoken words instead of symbols. Groq's warmer neural TTS is used automatically when the key supports it.
- **A tutor who lives on the board.** A glowing piece of chalk follows every stroke, glides between ideas, points at the focus area, and rests with a soft pulse while the voice speaks. Drawings are spread across the narration instead of appearing all at once.
- **Works without a key.** A hand-written preview library covers the quadratic formula, the sky, atoms, vectors, derivatives and 3D surfaces. Add a key and Lumen writes a new lesson for any question.
- **Follow-up teaching.** "Add to board" appends new steps to the current lesson and sends the board state back to the model. Ask the follow-up with the mic or the ask bar.
- **A real board.** Pen, eraser, pan, zoom, three themes (Midnight, Chalkboard, Paper), undo, clear, fit, PNG export, and full-screen.
- **A lesson notebook.** A step-by-step outline, progress, current step, and the takeaway.
- **Small but useful details.** Keyboard shortcuts, reduced-motion support, toasts, and a responsive board-first layout that collapses into a single column on phones.

## Quick start

```bash
npm install
npm run dev
```

Open <http://localhost:12000>. The app starts in **preview mode**, so you can try it immediately.

### Add a free Groq key

1. Create a key at <https://console.groq.com/keys>.
2. Open **Settings → Groq key** in the app and paste it. It is stored in this browser's `localStorage` and sent only to Lumen's own `/api/tutor` route.
3. Or put it on the server:

```bash
cp .env.example .env.local
# edit .env.local
GROQ_API_KEY=gsk_...
```

Restart the dev server. The key stays on the server; the browser never sees it.

You can also provide comma-separated keys in `GROQ_API_KEY`, or extra keys in `GROQ_API_KEY_2` / `GROQ_API_KEY_3`. Lumen rotates through them and remembers which models work.

### Scripts

```bash
npm run dev        # Next dev server on port 12000
npm run build      # production build
npm start          # production server on port 12000
npm test           # 39 unit tests (vitest)
npm run typecheck  # tsc --noEmit
```

## How a lesson is made

1. The browser posts `{ question, history, boardContext, extend }` to `/api/tutor`.
2. The route picks a key (browser header or server env), checks the per-IP limit, and asks Groq for strict JSON.
3. `normalizeLesson` sanitises every action: unknown ops are dropped, numbers are clamped, LaTeX is capped, and empty steps are removed.
4. The player draws each step, speaks its narration, highlights the spoken words, and advances when the voice finishes (with a safety timer and a minimum readable pace).
5. If Groq is missing, rate-limited, or returns unusable JSON, the route falls back to a matching preview lesson and says so.

### Board lifecycle

Each step starts a fresh board page by default. Set `"keep": true` on a step to add to the previous drawing — for example, adding a tangent line to a graph that is already on screen. The model is told this in the system prompt, and the preview lessons use it for the quadratic and derivative lessons.

## Lesson JSON

The model returns a `Lesson`:

```json
{
  "title": "The quadratic formula, demystified",
  "greeting": "Every parabola is hiding a story...",
  "mode": "new",
  "takeaway": "Identify a, b, c, then trust the formula.",
  "steps": [
    {
      "say": "Start with the curve y = x^2 - 4.",
      "caption": "A parabola crossing the x-axis twice",
      "keep": false,
      "wait": 350,
      "board": [
        { "op": "text", "x": 80, "y": 100, "text": "y = x^2 - 4", "size": 42, "color": "amber", "weight": "700" },
        { "op": "plot", "expr": "x^2 - 4", "box": [900, 220, 540, 360], "xr": [-4, 4], "yr": [-6, 8] },
        { "op": "point", "x": 1080, "y": 450, "label": "root" }
      ],
      "scene": {
        "preset": "surface",
        "fn": "sin(x)*cos(y)",
        "range": 4
      }
    }
  ]
}
```

### Board actions

| op | fields | notes |
| --- | --- | --- |
| `text` | `x y text size color weight align` | `size` is clamped to 12–110 |
| `latex` | `x y tex size color` | rendered with KaTeX, sanitised |
| `line` | `from [x,y] to [x,y] color width dash` | |
| `arrow` | `from to color width dash label` | arrowhead is drawn |
| `circle` | `x y r color width fill label` | |
| `ellipse` | `x y rx ry color width fill label` | |
| `rect` | `x y w h color width fill radius label` | |
| `path` | `points [[x,y],...] color width smooth` | freehand-style curve |
| `plot` | `expr box [x,y,w,h] xr yr color width grid` | safe expression compiler |
| `axes` | `box xr yr color grid` | |
| `table` | `x y rows [[...]] colWidths header color` | |
| `point` | `x y r color label` | |
| `stamp` | `x y icon label color size` | icons: heart, star, check, idea, warn |
| `highlight` | `x y w h color` | translucent marker |
| `underline` | `from to color width` | |
| `bracket` | `from to color width label` | |
| `focus` | `x y zoom` | camera move |
| `clear` | — | clear AI ink for this page |

Coordinates are in a **1600 × 900** world. The engine handles device pixel ratio, resizing, themes, and the left tool rail.

### 3D scenes

```json
{
  "preset": "custom",
  "title": "A cube and a vector",
  "caption": "One object, one direction.",
  "objects": [
    { "type": "box", "pos": [-1.6, 0.8, 0], "size": [1.4, 1.4, 1.4], "color": "#f5c26b", "label": "cube" },
    { "type": "sphere", "pos": [1.6, 0.9, 0], "radius": 0.8, "color": "#8ab4ff", "label": "sphere" },
    { "type": "arrow", "pos": [-1.6, 2.4, 0], "dir": [2.6, 0.6, 0], "color": "#ff8a7a", "label": "v" }
  ],
  "camera": [[7, 5, 9], [0, 1, 0]],
  "grid": true,
  "axes": true,
  "autoRotate": true,
  "background": "#071018"
}
```

Presets: `atom`, `solar`, `surface`, `vectors`, `dna`, `molecule`, `custom`, `none`. Object types: `box`, `sphere`, `cylinder`, `cone`, `torus`, `ring`, `plane`, `line`, `arrow`, `label`. Custom scenes also support `fn` + `range` for a parametric surface.

## Project map

```
src/
  app/
    api/tutor/route.ts     lesson planning, key handling, rate limit, demo fallback
    api/speak/route.ts     optional Groq TTS proxy
    api/health/route.ts    key/demo/tts capability probe
    globals.css            the visual system
    layout.tsx             fonts + metadata
    page.tsx               renders <TutorApp/>
  components/
    TutorApp.tsx           state machine: ask -> plan -> play -> follow-up
    Board.tsx              canvas surface, tools, playback, export
    SceneStage.tsx         three.js renderer, orbit controls, cleanup
    VoiceDock.tsx          mic + ask bar + "add to board" toggle
    StagePanel.tsx         3D stage / notebook tabs
    SettingsSheet.tsx      voice, board, key, shortcuts
    Toasts.tsx
  lib/
    lesson.ts              zod schema + normaliser + scene normaliser
    prompt.ts              system prompt, demo fallback prompt, starter prompts
    groq.ts                model discovery, key rotation, JSON repair, TTS
    demo.ts                six hand-written preview lessons
    player.ts              timing, captions, scene carry-forward
    useSpeech.ts           browser TTS + Groq audio playback
    useVoiceInput.ts       browser speech recognition for spoken questions
    expr.ts                safe math expression compiler for plots
    ratelimit.ts           fixed-window per-IP limiter
    settings.ts            persisted preferences
    board/{engine,draw,theme}.ts
    scene/build.ts         three.js scene construction
tests/                     expression, lesson, player, voice, rate limit, Groq client
```

## API

### `POST /api/tutor`

```json
{
  "question": "Why is the sky blue?",
  "history": [{ "role": "user", "content": "..." }],
  "boardContext": "Lesson: ...",
  "extend": false
}
```

Headers: `x-groq-key: gsk_...` is optional. Without it, the server key is used. Without either, the route returns a preview lesson with `demo: true`.

Returns `{ lesson, model, demo, warning? }`, or `{ error }` with a 4xx/5xx status.

### `POST /api/speak`

Body: `{ text, voice? }`, header: `x-groq-key` or server key. Returns `audio/wav` from Groq's TTS model, or a 4xx/5xx error. The client falls back to the browser voice automatically.

### `GET /api/health`

Returns `{ ok, serverKey, demo, tts, version }`. Never returns the key.

## Deploying

The app is a normal Next.js app and deploys to Vercel, Fly, Render, or any Node host.

- Set `GROQ_API_KEY` in the host's environment variables.
- The per-IP rate limiter is in memory. For multiple instances, replace it with Upstash Redis or your platform's rate limiter.
- The board is entirely client-side; the only server work is the lesson plan and optional TTS.
- No database, accounts, or tracking are required.

## Privacy

- A key entered in Settings stays in this browser's `localStorage` and is sent only to your own Lumen server.
- A server key never reaches the browser.
- Questions and lesson JSON are sent to Groq only when a key is configured.
- Spoken questions are transcribed by your browser's speech-recognition service (Chrome, Edge, Safari). The audio never reaches the Lumen server.
- Preview mode makes no external LLM calls; the only network use is your browser's own speech recognition when you tap the mic.

## Keyboard shortcuts

| key | action |
| --- | --- |
| `K` | play / pause |
| `M` | start / stop the microphone |
| `Esc` | stop the microphone |
| `←` / `→` | previous / next step |
| `P` | pen |
| `E` | eraser |
| `H` | pan |
| `0` | fit board |
| `Ctrl/Cmd + Z` | undo ink |
| `D` | save PNG |

## Notes and limits

- Browser TTS voices vary by OS and browser. Lumen scores them by naturalness and prefers `Natural`, `Neural`, `Google`, `Samantha`, `Aria`, `Jenny`, `Serena` and similar voices, then falls back to the default English voice. The browser path also splits long narration into phrases and inserts short pauses, so it sounds less like a block of text being read.
- Groq's free tier rotates models; Lumen discovers which models the key can use and caches the result for a few minutes.
- The preview library is intentionally small. It is there so the app is useful before a key is added, not as a replacement for the model.
- The board is a canvas, not a DOM whiteboard, so exported PNGs include AI ink, user ink, and LaTeX but not the HTML toolbar.
