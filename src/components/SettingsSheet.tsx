"use client";

import { useEffect, useState } from "react";
import type { AppSettings } from "@/lib/settings";
import type { SpeechSettings, VoiceEngine } from "@/lib/useSpeech";
import { GROQ_VOICES } from "@/lib/useSpeech";
import { THEMES, THEME_IDS, THEME_LABELS, type BoardThemeId } from "@/lib/board/theme";

type KeyState = { tone: "ok" | "bad" | "busy"; text: string } | null;

export default function SettingsSheet({
  open,
  onClose,
  settings,
  onChange,
  voices,
  serverKey,
  onTestVoice,
}: {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onChange: (next: AppSettings) => void;
  voices: SpeechSynthesisVoice[];
  serverKey: boolean;
  onTestVoice: (text: string) => void;
}) {
  const [showKey, setShowKey] = useState(false);
  const [keyState, setKeyState] = useState<KeyState>(null);
  const [tab, setTab] = useState<"voice" | "board" | "keys">("voice");

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  const patch = (p: Partial<AppSettings>) => onChange({ ...settings, ...p });
  const patchSpeech = (p: Partial<SpeechSettings>) => patch({ speech: { ...settings.speech, ...p } });

  const testKey = async () => {
    setKeyState({ tone: "busy", text: "Checking with Groq…" });
    try {
      const res = await fetch("/api/health", {
        method: "POST",
        headers: settings.apiKey ? { "x-groq-key": settings.apiKey } : {},
      });
      const data = (await res.json()) as { ok?: boolean; models?: string[]; error?: string };
      if (data.ok) {
        setKeyState({
          tone: "ok",
          text: `Connected. ${data.models?.length ?? 0} models available${data.models?.[0] ? ` — starting with ${data.models[0]}` : ""}.`,
        });
      } else {
        setKeyState({ tone: "bad", text: data.error ?? "That key didn't work." });
      }
    } catch {
      setKeyState({ tone: "bad", text: "Couldn't reach the server to test the key." });
    }
  };

  return (
    <div className="sheet-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <div className="sheet-head">
          <div>
            <h2 id="settings-title">Settings</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close settings">
            ×
          </button>
        </div>

        <div className="sheet-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === "voice"} className={tab === "voice" ? "on" : ""} onClick={() => setTab("voice")}>
            Voice
          </button>
          <button type="button" role="tab" aria-selected={tab === "board"} className={tab === "board" ? "on" : ""} onClick={() => setTab("board")}>
            Board
          </button>
          <button type="button" role="tab" aria-selected={tab === "keys"} className={tab === "keys" ? "on" : ""} onClick={() => setTab("keys")}>
            Groq key
          </button>
        </div>

        <div className="sheet-body">
          {tab === "voice" && (
            <>
              <section className="setting-block">
                <label className="setting-label">Voice engine</label>
                <div className="segmented">
                  {(
                    [
                      ["browser", "Browser", "Free, instant, uses your system voices"],
                      ["groq", "Groq neural", "Warmer PlayAI voice, needs a key"],
                      ["off", "Silent", "Read the captions only"],
                    ] as [VoiceEngine, string, string][]
                  ).map(([value, label, hint]) => (
                    <button
                      key={value}
                      type="button"
                      className={settings.speech.engine === value ? "on" : ""}
                      onClick={() => patchSpeech({ engine: value })}
                      title={hint}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <p className="setting-hint">
                  {settings.speech.engine === "groq"
                    ? "Groq PlayAI TTS is used first. If the key can't use it, Lumen quietly falls back to your browser voice."
                    : settings.speech.engine === "browser"
                      ? "No API calls for speech. Lumen prefers natural or neural system voices when they exist."
                      : "The board still animates and captions still appear."}
                </p>
              </section>

              {settings.speech.engine !== "off" && (
                <>
                  <section className="setting-block">
                    <label className="setting-label" htmlFor="browser-voice">
                      {settings.speech.engine === "groq" ? "Groq voice" : "Browser voice"}
                    </label>
                    {settings.speech.engine === "groq" ? (
                      <select
                        id="browser-voice"
                        value={settings.speech.groqVoice}
                        onChange={(e) => patchSpeech({ groqVoice: e.target.value })}
                      >
                        {GROQ_VOICES.map((v) => (
                          <option key={v} value={v}>
                            {v.replace("-PlayAI", "")}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select
                        id="browser-voice"
                        value={settings.speech.voiceURI}
                        onChange={(e) => patchSpeech({ voiceURI: e.target.value })}
                      >
                        <option value="">Automatic — best available</option>
                        {voices.map((v) => (
                          <option key={v.voiceURI} value={v.voiceURI}>
                            {v.name} ({v.lang})
                          </option>
                        ))}
                      </select>
                    )}
                  </section>

                  <section className="setting-block two-col">
                    <div>
                      <label className="setting-label" htmlFor="rate">
                        Pace <span>{settings.speech.rate.toFixed(2)}×</span>
                      </label>
                      <input
                        id="rate"
                        type="range"
                        min={0.7}
                        max={1.3}
                        step={0.02}
                        value={settings.speech.rate}
                        onChange={(e) => patchSpeech({ rate: Number(e.target.value) })}
                      />
                    </div>
                    <div>
                      <label className="setting-label" htmlFor="pitch">
                        Warmth <span>{settings.speech.pitch.toFixed(2)}</span>
                      </label>
                      <input
                        id="pitch"
                        type="range"
                        min={0.8}
                        max={1.2}
                        step={0.02}
                        value={settings.speech.pitch}
                        onChange={(e) => patchSpeech({ pitch: Number(e.target.value) })}
                      />
                    </div>
                  </section>

                  <button
                    type="button"
                    className="ghost-btn wide"
                    onClick={() => onTestVoice("Hi, I'm Lumen. Here's how I sound when I teach. Let's draw something together.")}
                  >
                    ▶ Hear this voice
                  </button>
                </>
              )}
            </>
          )}

          {tab === "board" && (
            <>
              <section className="setting-block">
                <label className="setting-label">Board surface</label>
                <div className="theme-row">
                  {THEME_IDS.map((id: BoardThemeId) => (
                    <button
                      key={id}
                      type="button"
                      className={`theme-swatch ${settings.theme === id ? "on" : ""}`}
                      onClick={() => patch({ theme: id })}
                    >
                      <span
                        className="swatch-surface"
                        style={{
                          background: `linear-gradient(150deg, ${THEMES[id].bgTop}, ${THEMES[id].bgBottom})`,
                          color: THEMES[id].chalk,
                        }}
                      >
                        Aa
                      </span>
                      <span>{THEME_LABELS[id]}</span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="setting-block">
                <label className="toggle-row">
                  <span>
                    <strong>Captions</strong>
                    <em>Show what Lumen is saying on the board.</em>
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.captions}
                    onChange={(e) => patch({ captions: e.target.checked })}
                  />
                </label>
                <label className="toggle-row">
                  <span>
                    <strong>Reduce motion</strong>
                    <em>Reveal drawings instantly and turn off camera moves.</em>
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.reduceMotion}
                    onChange={(e) => patch({ reduceMotion: e.target.checked })}
                  />
                </label>
              </section>

              <section className="setting-block">
                <label className="setting-label">Keyboard</label>
                <div className="shortcut-grid">
                  <span><kbd>K</kbd> play / pause</span>
                  <span><kbd>←</kbd><kbd>→</kbd> step</span>
                  <span><kbd>P</kbd> pen</span>
                  <span><kbd>E</kbd> eraser</span>
                  <span><kbd>H</kbd> pan</span>
                  <span><kbd>0</kbd> fit board</span>
                  <span><kbd>⌘</kbd><kbd>Z</kbd> undo ink</span>
                  <span><kbd>D</kbd> save PNG</span>
                </div>
              </section>
            </>
          )}

          {tab === "keys" && (
            <>
              <section className="setting-block">
                <label className="setting-label" htmlFor="groq-key">
                  Your Groq API key
                </label>
                <div className="key-row">
                  <input
                    id="groq-key"
                    type={showKey ? "text" : "password"}
                    value={settings.apiKey}
                    onChange={(e) => {
                      patch({ apiKey: e.target.value.trim() });
                      setKeyState(null);
                    }}
                    placeholder={serverKey ? "Server key is already configured" : "gsk_…"}
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <button type="button" className="ghost-btn" onClick={() => setShowKey((v) => !v)}>
                    {showKey ? "Hide" : "Show"}
                  </button>
                </div>
                <div className="key-actions">
                  <button type="button" className="ghost-btn" onClick={testKey} disabled={!settings.apiKey && !serverKey}>
                    Test key
                  </button>
                  {settings.apiKey && (
                    <button
                      type="button"
                      className="ghost-btn danger"
                      onClick={() => {
                        patch({ apiKey: "" });
                        setKeyState(null);
                      }}
                    >
                      Remove key
                    </button>
                  )}
                  <a className="link" href="https://console.groq.com/keys" target="_blank" rel="noreferrer noopener">
                    Get a free key ↗
                  </a>
                </div>
                {keyState && <div className={`key-state ${keyState.tone}`}>{keyState.text}</div>}
                <p className="setting-hint">
                  The key is saved in this browser only. Lesson requests go through this app&apos;s server to Groq, so
                  the key is never put in a URL. If the server already has a key, you can leave this empty.
                </p>
              </section>

              <section className="setting-block callout">
                <strong>Free tier friendly</strong>
                <p>
                  Lumen automatically picks a chat model your key can actually use, and falls back across models if one
                  is unavailable. Preview mode works with no key at all.
                </p>
              </section>
            </>
          )}
        </div>

        <div className="sheet-foot">
          <span className="setting-hint">Changes save automatically.</span>
          <button type="button" className="primary-btn" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
