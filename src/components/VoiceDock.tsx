"use client";

const MicIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="9" y="2.5" width="6" height="11" rx="3" />
    <path d="M5.5 11a6.5 6.5 0 0013 0" />
    <path d="M12 17.5V21" />
    <path d="M8.5 21h7" />
  </svg>
);

export default function VoiceDock({
  value,
  onChange,
  onAsk,
  busy,
  listening,
  interim,
  supported,
  hasLesson,
  extend,
  onToggleExtend,
  onToggleMic,
}: {
  value: string;
  onChange: (value: string) => void;
  onAsk: (value?: string) => void;
  busy: boolean;
  listening: boolean;
  interim: string;
  supported: boolean;
  hasLesson: boolean;
  extend: boolean;
  onToggleExtend: () => void;
  onToggleMic: () => void;
}) {
  const placeholder = listening
    ? interim || "Listening… ask your question"
    : busy
      ? "Lumen is thinking…"
      : hasLesson && !extend
        ? "Ask anything — I'll pause and answer"
        : supported
          ? "Ask a question — talk or type"
          : "Ask a question — type here";

  return (
    <div className={`voice-dock ${listening ? "listening" : ""}`}>
      <button
        type="button"
        className={`mic-btn ${listening ? "on" : ""}`}
        onClick={onToggleMic}
        disabled={busy && !listening}
        aria-pressed={listening}
        aria-label={listening ? "Stop listening" : "Ask a question"}
        title={
          supported
            ? listening
              ? "Stop listening"
              : "Talk to Lumen"
            : "Voice input needs Chrome, Edge, or Safari — type instead"
        }
      >
        <MicIcon />
      </button>

      <form
        className="ask-box"
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy && !listening && value.trim()) onAsk();
        }}
      >
        <input
          value={listening && interim ? interim : value}
          onChange={(event) => onChange(event.target.value)}
          readOnly={listening}
          placeholder={placeholder}
          aria-label="Ask a question"
          maxLength={800}
          autoComplete="off"
          enterKeyHint="send"
        />
        <button
          type="submit"
          className="ask-send"
          disabled={busy || listening || !value.trim()}
          aria-label="Ask question"
        >
          {busy ? <span className="spinner" /> : "↑"}
        </button>
      </form>

      {hasLesson && (
        <button
          type="button"
          className={`voice-extend ${extend ? "on" : ""}`}
          onClick={onToggleExtend}
          aria-pressed={extend}
          aria-label={extend ? "Stop building on this lesson" : "Build on this lesson"}
          title={extend ? "New questions add to this lesson" : "Answer a question, then continue this lesson"}
        >
          <span className="pin" aria-hidden="true" />
          {extend ? "building on this" : "build on this"}
        </button>
      )}

      <span className="sr-only" role="status" aria-live="polite">
        {listening ? (interim ? `Hearing: ${interim}` : "Listening") : ""}
      </span>
    </div>
  );
}
