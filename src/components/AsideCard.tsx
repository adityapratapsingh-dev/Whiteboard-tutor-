"use client";

export type AsideState = {
  question: string;
  say: string;
  caption: string;
  status: "thinking" | "speaking" | "ready";
};

export default function AsideCard({
  aside,
  willResume,
  onContinue,
  onDismiss,
}: {
  aside: AsideState;
  willResume: boolean;
  onContinue: () => void;
  onDismiss: () => void;
}) {
  const thinking = aside.status === "thinking";

  return (
    <div className={`aside-card ${thinking ? "is-thinking" : ""}`} role="status" aria-live="polite">
      <div className="aside-head">
        <span className="aside-kicker">You asked</span>
        <button type="button" className="aside-close" onClick={onDismiss} aria-label="Close this answer">
          ×
        </button>
      </div>
      <p className="aside-question">“{aside.question}”</p>

      {thinking ? (
        <div className="aside-thinking">
          <span className="chalk-spinner small" aria-hidden="true" />
          <span>Let me think about that…</span>
        </div>
      ) : (
        <>
          <p className="aside-answer">{aside.say}</p>
          <div className="aside-foot">
            <span className="aside-note">
              {aside.status === "speaking"
                ? "Answering now…"
                : willResume
                  ? "Picking up where we left off…"
                  : "The lesson is paused here."}
            </span>
            <button type="button" className="primary-btn small" onClick={onContinue}>
              {willResume ? "Continue now" : "Back to the lesson"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
