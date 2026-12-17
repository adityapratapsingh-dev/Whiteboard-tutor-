"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Board, { type BoardHandle } from "./Board";
import StagePanel from "./StagePanel";
import SettingsSheet from "./SettingsSheet";
import Toasts, { type Toast } from "./Toasts";
import VoiceDock from "./VoiceDock";
import { STARTERS } from "@/lib/prompt";
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type AppSettings } from "@/lib/settings";
import { useSpeech } from "@/lib/useSpeech";
import { useVoiceInput } from "@/lib/useVoiceInput";
import { boardContextFor, estimateSpeechMs, sceneAt, spokenWordIndex, tokenizeCaption } from "@/lib/player";
import { THEME_IDS, THEME_LABELS } from "@/lib/board/theme";
import type { Lesson, SceneSpec } from "@/lib/lesson";

type Status = "idle" | "thinking" | "speaking" | "paused";

export default function TutorApp() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [hydrated, setHydrated] = useState(false);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [scene, setScene] = useState<SceneSpec | null>(null);
  const [caption, setCaption] = useState("");
  const [highlight, setHighlight] = useState(-1);
  const [status, setStatus] = useState<Status>("idle");
  const [playing, setPlaying] = useState(false);
  const [finished, setFinished] = useState(false);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const [demo, setDemo] = useState(true);
  const [model, setModel] = useState("preview");
  const [serverKey, setServerKey] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [extend, setExtend] = useState(false);
  const [mobileStage, setMobileStage] = useState(false);
  const [systemReduced, setSystemReduced] = useState(false);

  const boardRef = useRef<BoardHandle>(null);
  const lessonRef = useRef<Lesson | null>(null);
  const stepIndexRef = useRef(0);
  const playingRef = useRef(false);
  const busyRef = useRef(false);
  const runIdRef = useRef(0);
  const askIdRef = useRef(0);
  const advanceTimerRef = useRef<number | null>(null);
  const safetyTimerRef = useRef<number | null>(null);
  const toastIdRef = useRef(0);
  const lastEngineRef = useRef<"browser" | "groq">("browser");
  const prevHasKeyRef = useRef<boolean | null>(null);

  const toast = useCallback((text: string, tone: Toast["tone"] = "info") => {
    const id = ++toastIdRef.current;
    setToasts((current) => [...current, { id, text, tone }]);
    window.setTimeout(() => setToasts((current) => current.filter((t) => t.id !== id)), 5200);
  }, []);

  useEffect(() => {
    setSettings(loadSettings());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) saveSettings(settings);
  }, [settings, hydrated]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setSystemReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const onGroqFallback = useCallback(() => {
    toast("Neural voice isn't available on this key. Switched to the browser voice.", "warn");
    setSettings((s) => ({ ...s, speech: { ...s.speech, engine: "browser" } }));
  }, [toast]);

  const speech = useSpeech(settings.speech, settings.apiKey, onGroqFallback);

  const askRef = useRef<(question?: string) => void>(() => undefined);
  const {
    checked: micChecked,
    supported: micSupported,
    listening: micListening,
    interim: micInterim,
    error: micError,
    start: startMic,
    stop: stopMic,
    cancel: cancelMic,
    clearError: clearMicError,
  } = useVoiceInput((text) => askRef.current(text));

  useEffect(() => {
    if (!micError) return;
    toast(micError, "warn");
    clearMicError();
  }, [clearMicError, micError, toast]);

  useEffect(() => {
    let live = true;
    fetch("/api/health")
      .then((r) => r.json())
      .then((data: { serverKey?: boolean; demo?: boolean }) => {
        if (!live) return;
        setServerKey(!!data.serverKey);
        setDemo(settings.apiKey ? false : !!data.demo);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [settings.apiKey]);

  const setPlay = useCallback((value: boolean) => {
    playingRef.current = value;
    setPlaying(value);
  }, []);

  const clearTimers = useCallback(() => {
    if (advanceTimerRef.current) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    if (safetyTimerRef.current) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  }, []);

  const playStepRef = useRef<(index: number, target: Lesson, speak: boolean) => void>(() => undefined);

  const playStep = useCallback(
    (index: number, target: Lesson, speak: boolean) => {
      const step = target.steps[index];
      if (!step) return;
      const run = ++runIdRef.current;
      clearTimers();
      stepIndexRef.current = index;
      setStepIndex(index);
      setCaption(step.caption || step.say);
      setHighlight(-1);
      setFinished(false);
      setScene(sceneAt(target.steps, index));
      const speechMs = estimateSpeechMs(step.say, settings.speech.rate);
      boardRef.current?.showStep(target.steps, index, speak, speechMs);
      if (!speak) {
        setStatus("paused");
        return;
      }
      setStatus("speaking");
      const startedAt = performance.now();
      // Keep a readable minimum pace even if a browser fires onend instantly
      // (some headless / muted builds do).
      const safeSpeechMs = Number.isFinite(speechMs) ? speechMs : estimateSpeechMs(step.say, 1);
      const minShow = Math.min(14_000, Math.max(4_500, safeSpeechMs * 0.7));

      let advanced = false;
      const finish = () => {
        if (advanced) return;
        advanced = true;
        if (run !== runIdRef.current || !playingRef.current) return;
        if (index >= target.steps.length - 1) {
          setStatus("idle");
          setFinished(true);
          setPlay(false);
          return;
        }
        playStepRef.current(index + 1, target, true);
      };
      const schedule = (delay: number) => {
        if (run !== runIdRef.current) return;
        clearTimers();
        const remaining = Math.max(0, minShow - (performance.now() - startedAt));
        advanceTimerRef.current = window.setTimeout(finish, Math.max(0, delay, remaining));
        safetyTimerRef.current = window.setTimeout(finish, safeSpeechMs + step.wait + 4000);
      };

      speech.speak({
        text: step.say,
        onStart: () => {
          if (run === runIdRef.current) setStatus("speaking");
        },
        onBoundary: (char) => {
          if (run === runIdRef.current) setHighlight(spokenWordIndex(step.caption || step.say, char));
        },
        onEnd: () => {
          if (run === runIdRef.current) schedule(step.wait);
        },
        onError: () => {
          if (run === runIdRef.current) schedule(step.wait);
        },
      });
    },
    [clearTimers, setPlay, settings.speech.rate, speech],
  );
  playStepRef.current = playStep;

  const pause = useCallback(() => {
    runIdRef.current += 1;
    clearTimers();
    speech.cancel();
    setPlay(false);
    setStatus("paused");
  }, [clearTimers, setPlay, speech]);

  const resume = useCallback(() => {
    const target = lessonRef.current;
    if (!target) return;
    cancelMic();
    setPlay(true);
    setStatus("speaking");
    const index = finished ? 0 : stepIndexRef.current;
    setFinished(false);
    playStepRef.current(index, target, true);
  }, [cancelMic, finished, setPlay]);

  const togglePlay = useCallback(() => {
    if (playingRef.current) pause();
    else resume();
  }, [pause, resume]);

  // The mic must not hear Lumen's own voice, so starting to talk pauses the lesson.
  const beginListening = useCallback(() => {
    if (micListening) {
      stopMic();
      return;
    }
    if (busyRef.current) return;
    if (playingRef.current) pause();
    else speech.cancel();
    startMic();
  }, [micListening, pause, speech.cancel, startMic, stopMic]);

  const goTo = useCallback(
    (index: number, speak = playingRef.current) => {
      const target = lessonRef.current;
      if (!target) return;
      if (speak) cancelMic();
      const clamped = Math.max(0, Math.min(target.steps.length - 1, index));
      setFinished(false);
      playStepRef.current(clamped, target, speak);
      if (speak) setPlay(true);
      else setStatus("paused");
    },
    [cancelMic, setPlay],
  );

  const ask = useCallback(
    async (raw?: string) => {
      const question = (raw ?? input).trim();
      if (!question || busyRef.current) return;
      busyRef.current = true;
      cancelMic();
      const askId = askIdRef.current + 1;
      askIdRef.current = askId;
      clearTimers();
      speech.cancel();
      setPlay(false);
      setStatus("thinking");
      setBusy(true);
      setInput("");

      const useExtend = extend && !!lessonRef.current;
      try {
        const res = await fetch("/api/tutor", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(settings.apiKey ? { "x-groq-key": settings.apiKey } : {}),
          },
          body: JSON.stringify({
            question,
            history: [],
            boardContext: useExtend && lessonRef.current ? boardContextFor(lessonRef.current, stepIndexRef.current) : "",
            extend: useExtend,
          }),
        });
        const data = (await res.json()) as {
          lesson?: Lesson;
          model?: string;
          demo?: boolean;
          warning?: string;
          error?: string;
        };
        if (askIdRef.current !== askId) return;
        if (!res.ok || !data.lesson) {
          toast(data.error || "Something went wrong while planning the lesson.", "error");
          if (res.status === 401) setSettingsOpen(true);
          setStatus("idle");
          return;
        }
        if (data.warning) toast(data.warning, "warn");

        const incoming = data.lesson;
        let nextLesson = incoming;
        let startIndex = 0;
        if (useExtend && lessonRef.current) {
          const base = lessonRef.current;
          nextLesson = {
            ...incoming,
            title: base.title || incoming.title,
            steps: [...base.steps, ...incoming.steps],
          };
          startIndex = base.steps.length;
        } else {
          boardRef.current?.beginLesson();
        }

        lessonRef.current = nextLesson;
        stepIndexRef.current = startIndex;
        setLesson(nextLesson);
        setStepIndex(startIndex);
        setScene(sceneAt(nextLesson.steps, startIndex));
        setCaption(nextLesson.steps[startIndex]?.caption || nextLesson.steps[startIndex]?.say || "");
        setDemo(!!data.demo);
        setModel(data.model || "preview");
        setExtend(false);
        setFinished(false);

        setPlay(true);
        playStepRef.current(startIndex, nextLesson, true);
      } catch {
        if (askIdRef.current === askId) {
          toast("Couldn't reach the tutor. Check your connection and try again.", "error");
          setStatus("idle");
        }
      } finally {
        if (askIdRef.current === askId) {
          busyRef.current = false;
          setBusy(false);
        }
      }
    },
    [cancelMic, clearTimers, extend, input, setPlay, settings.apiKey, speech.cancel, toast],
  );
  askRef.current = ask;

  const resetAll = useCallback(() => {
    cancelMic();
    busyRef.current = false;
    runIdRef.current += 1;
    askIdRef.current += 1;
    clearTimers();
    speech.cancel();
    setPlay(false);
    lessonRef.current = null;
    stepIndexRef.current = 0;
    setLesson(null);
    setStepIndex(0);
    setScene(null);
    setCaption("");
    setHighlight(-1);
    setStatus("idle");
    setFinished(false);
    setBusy(false);
    setInput("");
    setExtend(false);
    boardRef.current?.clearAi();
    boardRef.current?.fit();
  }, [cancelMic, clearTimers, setPlay, speech]);

  const toggleVoice = useCallback(() => {
    if (settings.speech.engine === "off") {
      const restored = lastEngineRef.current;
      setSettings((s) => ({ ...s, speech: { ...s.speech, engine: restored } }));
    } else {
      lastEngineRef.current = settings.speech.engine === "groq" ? "groq" : "browser";
      if (playingRef.current) pause();
      speech.cancel();
      setSettings((s) => ({ ...s, speech: { ...s.speech, engine: "off" } }));
    }
  }, [pause, settings.speech.engine, speech]);

  const cycleTheme = useCallback(() => {
    setSettings((s) => ({
      ...s,
      theme: THEME_IDS[(THEME_IDS.indexOf(s.theme) + 1) % THEME_IDS.length],
    }));
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "k") {
        event.preventDefault();
        togglePlay();
      } else if (key === "m") {
        event.preventDefault();
        beginListening();
      } else if (event.key === "Escape" && micListening) {
        event.preventDefault();
        stopMic();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        goTo(stepIndexRef.current + 1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        goTo(stepIndexRef.current - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [beginListening, goTo, micListening, stopMic, togglePlay]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const captionTokens = useMemo(() => tokenizeCaption(caption), [caption]);
  const hasKey = !!settings.apiKey || serverKey;
  const reducedMotion = settings.reduceMotion || systemReduced;

  // When a key appears mid-session, move the learner from the robotic system
  // voice to the warm Groq voice automatically. An explicit browser choice is
  // respected on later loads.
  useEffect(() => {
    if (!hydrated) return;
    const was = prevHasKeyRef.current;
    prevHasKeyRef.current = hasKey;
    if (was === false && hasKey && settings.speech.engine === "browser" && !settings.speech.voiceURI) {
      setSettings((s) => ({ ...s, speech: { ...s.speech, engine: "groq" } }));
      toast("Neural voice on. Lumen will speak with the warmer Groq voice.", "info");
    }
  }, [hasKey, hydrated, settings.speech.engine, settings.speech.voiceURI, toast]);
  const voiceOn = settings.speech.engine !== "off";
  const statusLabel =
    status === "thinking" ? "thinking" : status === "speaking" ? "speaking" : status === "paused" ? "paused" : "ready";

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 40 40">
              <circle cx="20" cy="20" r="17" fill="none" stroke="currentColor" strokeWidth="2.2" strokeDasharray="86 22" strokeLinecap="round" />
              <path d="M13 24c2.2-6 5-8.5 7-6.5 2.2 2.2-2 6.5.6 8 2 1.2 4.2-1.5 6.4-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              <circle cx="30.5" cy="10.5" r="2.4" fill="currentColor" />
            </svg>
          </div>
          <div className="brand-text">
            <span className="brand-name">Lumen</span>
            <span className="brand-sub">whiteboard tutor</span>
          </div>
        </div>

        <div className="top-center">
          <span className="top-quote">Teach me anything.</span>
        </div>

        <div className="top-actions">
          <button type="button" className={`key-pill ${demo ? "demo" : "ok"}`} onClick={() => setSettingsOpen(true)} title="Groq key settings">
            <span className="key-dot" />
            {demo ? "Preview mode" : hasKey ? (settings.apiKey ? "Your key" : "Server key") : "No key"}
          </button>
          <button
            type="button"
            className={`top-btn ${voiceOn ? "on" : "off"}`}
            onClick={toggleVoice}
            title={voiceOn ? `Voice on${speech.chosenVoice ? ` — ${speech.chosenVoice.name}` : ""}` : "Voice off"}
            aria-pressed={voiceOn}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {voiceOn ? (
                <>
                  <path d="M4 10v4h4l5 4V6L8 10H4z" />
                  <path d="M17 9a4 4 0 010 6" />
                  <path d="M19.5 6.5a8 8 0 010 11" />
                </>
              ) : (
                <>
                  <path d="M4 10v4h4l5 4V6L8 10H4z" />
                  <path d="M17 9l4 6M21 9l-4 6" />
                </>
              )}
            </svg>
            <span>{voiceOn ? "Voice" : "Muted"}</span>
          </button>
          <button type="button" className="top-btn theme-btn" onClick={cycleTheme} title={`Board theme: ${THEME_LABELS[settings.theme]}`}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="8" />
              <path d="M12 4v16M4 12h16" />
              <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" opacity=".45" />
            </svg>
            <span>{THEME_LABELS[settings.theme]}</span>
          </button>
          <button type="button" className="top-btn icon-only" onClick={() => setSettingsOpen(true)} aria-label="Settings" title="Settings">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.7 1.7 0 00.34 1.87l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.7 1.7 0 00-1.87-.34 1.7 1.7 0 00-1 1.55V21a2 2 0 11-4 0v-.09a1.7 1.7 0 00-1.11-1.55 1.7 1.7 0 00-1.87.34l-.06.06a2 2 0 11-2.83-2.83l.06-.06A1.7 1.7 0 004.6 15a1.7 1.7 0 00-1.55-1H3a2 2 0 110-4h.09A1.7 1.7 0 004.6 9a1.7 1.7 0 00-.34-1.87l-.06-.06a2 2 0 112.83-2.83l.06.06A1.7 1.7 0 009 4.6a1.7 1.7 0 001-1.55V3a2 2 0 114 0v.09A1.7 1.7 0 0015 4.6a1.7 1.7 0 001.87-.34l.06-.06a2 2 0 112.83 2.83l-.06.06A1.7 1.7 0 0019.4 9c.26.62.86 1.02 1.55 1H21a2 2 0 110 4h-.09a1.7 1.7 0 00-1.51 1z" />
            </svg>
          </button>
          {lesson && (
            <button type="button" className="new-btn" onClick={resetAll} title="Start a new board">
              + New
            </button>
          )}
        </div>
      </header>

      <main className={`workspace ${mobileStage ? "stage-open" : ""}`}>
        <section className="board-column" aria-label="Whiteboard">
          <div className="board-head">
            <div className="board-title">
              <span className="eyebrow">
                {lesson ? `Lesson · step ${stepIndex + 1} of ${lesson.steps.length}` : "The board"}
              </span>
              <h1>{lesson?.title ?? "Ask Lumen anything"}</h1>
              {lesson?.greeting && <p className="board-greeting">{lesson.greeting}</p>}
            </div>
            <div className="board-head-actions">
              <span className={`live-status ${status}`}>
                <span className="pulse" />
                {statusLabel}
              </span>
              <button
                type="button"
                className={`ghost-btn small mobile-only ${mobileStage ? "on" : ""}`}
                onClick={() => setMobileStage((v) => !v)}
                aria-pressed={mobileStage}
              >
                {mobileStage ? "Hide 3D" : "3D stage"}
              </button>
            </div>
          </div>

          <div className="board-stage">
            <Board
              ref={boardRef}
              theme={settings.theme}
              reducedMotion={reducedMotion}
              speaking={status === "speaking"}
              awake={!!lesson}
              onToast={toast}
            />

            {!lesson && !busy && (
              <div className="board-empty">
                <div className="empty-mark" aria-hidden="true">?</div>
                <h2>What should we draw?</h2>
                <p>Tap the mic and ask out loud, or pick a question. Lumen draws it on the board and explains it there.</p>
                <div className="empty-talk">
                  <button
                    type="button"
                    className={`talk-cta ${micListening ? "listening" : ""}`}
                    onClick={beginListening}
                    aria-pressed={micListening}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="9" y="2.5" width="6" height="11" rx="3" />
                      <path d="M5.5 11a6.5 6.5 0 0013 0" />
                      <path d="M12 17.5V21" />
                      <path d="M8.5 21h7" />
                    </svg>
                    {micListening ? "Listening…" : "Talk to Lumen"}
                  </button>
                  <span>
                    {!micChecked
                      ? "or type your question below"
                      : micSupported
                        ? "or type your question below · press M to talk"
                        : "Voice input needs Chrome, Edge, or Safari — type below"}
                  </span>
                </div>
                <div className="empty-chips">
                  {STARTERS.slice(0, 3).map((s) => (
                    <button key={s} type="button" onClick={() => ask(s)}>
                      {s}
                    </button>
                  ))}
                  <button type="button" className="accent" onClick={() => ask("Show me a carbon atom in 3D")}>
                    ◈ a 3D atom
                  </button>
                </div>
              </div>
            )}

            {busy && (
              <div className="board-thinking" role="status" aria-live="polite">
                <div className="chalk-spinner" aria-hidden="true" />
                <div>
                  <strong>Lumen is at the board</strong>
                  <span>Planning the drawings, the words, and maybe a 3D scene…</span>
                </div>
              </div>
            )}

            {lesson && (
              <div className={`caption-bar ${status === "speaking" ? "is-speaking" : ""}`} aria-live="polite">
                <span className="caption-label">
                  {status === "paused" ? "paused" : "Lumen"}
                  {status === "speaking" && (
                    <svg className="voice-wave" viewBox="0 0 28 12" aria-hidden="true">
                      <path d="M1 6 Q4 0 7 6 T13 6 T19 6 T25 6" />
                    </svg>
                  )}
                </span>
                <p>
                  {captionTokens.map((token, i) => (
                    <span
                      key={`${token.start}-${i}`}
                      className={highlight < 0 ? "" : i === highlight ? "now" : i < highlight ? "said" : "ahead"}
                    >
                      {token.text}{" "}
                    </span>
                  ))}
                </p>
              </div>
            )}

            {scene && (
              <button type="button" className="scene-badge" onClick={() => setMobileStage(true)} title="Open the 3D stage">
                ◈ 3D
              </button>
            )}
          </div>

          <VoiceDock
            value={input}
            onChange={setInput}
            onAsk={ask}
            busy={busy}
            listening={micListening}
            interim={micInterim}
            supported={micSupported}
            hasLesson={!!lesson}
            extend={extend}
            onToggleExtend={() => setExtend((v) => !v)}
            onToggleMic={beginListening}
          />

          <div className="transport" aria-label="Lesson playback">
            <button type="button" className="round-btn" onClick={() => goTo(stepIndex - 1)} disabled={!lesson || stepIndex === 0} aria-label="Previous step">
              ‹
            </button>
            <button
              type="button"
              className={`play-btn ${playing ? "playing" : ""}`}
              onClick={lesson ? togglePlay : () => document.querySelector<HTMLInputElement>(".ask-box input")?.focus()}
              aria-label={playing ? "Pause lesson" : "Play lesson"}
            >
              {playing ? <span className="pause-glyph" /> : <span className="play-glyph" />}
            </button>
            <button
              type="button"
              className="round-btn"
              onClick={() => goTo(stepIndex + 1)}
              disabled={!lesson || stepIndex >= (lesson?.steps.length ?? 1) - 1}
              aria-label="Next step"
            >
              ›
            </button>

            <div className="transport-mid">
              <div className="step-dots" role="tablist" aria-label="Lesson steps">
                {lesson?.steps.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    role="tab"
                    aria-selected={i === stepIndex}
                    aria-label={`Step ${i + 1}`}
                    className={`step-dot ${i === stepIndex ? "on" : ""} ${i < stepIndex ? "done" : ""}`}
                    onClick={() => goTo(i)}
                  />
                ))}
              </div>
              <span className="step-count">{lesson ? `${stepIndex + 1} / ${lesson.steps.length}` : "tap the mic"}</span>
            </div>

            <button type="button" className="round-btn" onClick={() => goTo(stepIndex, true)} disabled={!lesson} aria-label="Replay this step" title="Replay this step">
              ⟲
            </button>
            <span className="transport-hint">{micSupported ? "K play · M talk" : "K play"}</span>
          </div>
        </section>

        <StagePanel
          lesson={lesson}
          stepIndex={stepIndex}
          scene={scene}
          finished={finished}
          model={model}
          demo={demo}
          onSeek={(index) => goTo(index, playingRef.current)}
          onAsk={(question) => ask(question)}
          onOpenSettings={() => setSettingsOpen(true)}
          onCloseStage={() => setMobileStage(false)}
        />
      </main>

      <SettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onChange={setSettings}
        voices={speech.voices}
        serverKey={serverKey}
        onTestVoice={(text) => speech.speak({ text })}
      />

      <Toasts items={toasts} onDismiss={(id) => setToasts((current) => current.filter((t) => t.id !== id))} />
    </div>
  );
}
