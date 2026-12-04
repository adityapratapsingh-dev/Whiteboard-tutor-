"use client";

import { useEffect, useRef } from "react";
import type { Toast } from "./Toasts";

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  meta?: string;
};

export default function ChatPanel({
  messages,
  busy,
  value,
  onChange,
  onSend,
  starters,
  demo,
  model,
  hasLesson,
  extend,
  onToggleExtend,
  onOpenSettings,
  onClear,
}: {
  messages: ChatMessage[];
  busy: boolean;
  value: string;
  onChange: (value: string) => void;
  onSend: (value?: string) => void;
  starters: string[];
  demo: boolean;
  model: string;
  hasLesson: boolean;
  extend: boolean;
  onToggleExtend: () => void;
  onOpenSettings: () => void;
  onClear: () => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages.length, busy]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(160, el.scrollHeight)}px`;
  }, [value]);

  return (
    <aside className="chat-panel" aria-label="Lesson chat">
      <div className="chat-head">
        <div>
          <span className="eyebrow">Lesson log</span>
          <strong>{messages.length ? `${Math.ceil(messages.length / 2)} exchange${messages.length > 2 ? "s" : ""}` : "A blank page"}</strong>
        </div>
        <div className="chat-head-actions">
          <span className={`model-pill ${demo ? "demo" : ""}`} title={demo ? "Preview lessons, no API key" : model}>
            {demo ? "preview" : model.replace(/^openai\//, "").replace(/:free$/, "")}
          </span>
          {messages.length > 0 && (
            <button type="button" className="text-btn" onClick={onClear} title="Clear the conversation and board">
              reset
            </button>
          )}
        </div>
      </div>

      <div className="chat-scroll" ref={scrollRef}>
        {messages.length === 0 && (
          <div className="chat-intro">
            <div className="intro-mark" aria-hidden="true">
              <span />
            </div>
            <h2>Hi, I&apos;m Lumen.</h2>
            <p>
              Ask me anything. I&apos;ll draw it on the board, talk you through it, and build a 3D model when a flat
              picture isn&apos;t enough.
            </p>
            <div className="intro-features">
              <span>✎ draws it out</span>
              <span>◈ 3D models</span>
              <span>◉ speaks naturally</span>
            </div>
            <div className="starter-list">
              {starters.slice(0, 5).map((s) => (
                <button key={s} type="button" className="starter" onClick={() => onSend(s)} disabled={busy}>
                  {s}
                </button>
              ))}
            </div>
            {demo && (
              <button type="button" className="demo-note" onClick={onOpenSettings}>
                <span>You&apos;re in preview mode.</span> Add a free Groq key to teach anything →
              </button>
            )}
          </div>
        )}

        {messages.map((m) => (
          <div key={m.id} className={`msg ${m.role}`}>
            {m.role === "assistant" && (
              <div className="avatar" aria-hidden="true">
                L
              </div>
            )}
            <div className="bubble">
              {m.meta && <span className="bubble-meta">{m.meta}</span>}
              <p>{m.text}</p>
            </div>
          </div>
        ))}

        {busy && (
          <div className="msg assistant">
            <div className="avatar" aria-hidden="true">
              L
            </div>
            <div className="bubble thinking">
              <span className="dot" />
              <span className="dot" />
              <span className="dot" />
              <em>picking up the chalk…</em>
            </div>
          </div>
        )}
      </div>

      <div className="composer">
        <div className="composer-top">
          <button
            type="button"
            className={`extend-toggle ${extend ? "on" : ""}`}
            onClick={onToggleExtend}
            disabled={!hasLesson}
            aria-pressed={extend}
            title={hasLesson ? "Keep the current board and add to it" : "Ask a question first"}
          >
            <span className="pin" aria-hidden="true" />
            build on this board
          </button>
          <span className="composer-hint">Enter to send</span>
        </div>
        <div className="composer-box">
          <textarea
            ref={inputRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                onSend();
              }
            }}
            placeholder="Ask anything… why is the sky blue?"
            rows={1}
            aria-label="Ask Lumen a question"
            maxLength={800}
          />
          <button type="button" className="send-btn" onClick={() => onSend()} disabled={busy || !value.trim()} aria-label="Send question">
            {busy ? <span className="spinner" /> : "↑"}
          </button>
        </div>
      </div>
    </aside>
  );
}

export type { Toast };
