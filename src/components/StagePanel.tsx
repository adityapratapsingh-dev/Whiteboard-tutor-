"use client";

import { useEffect, useState } from "react";
import type { Lesson, SceneSpec } from "@/lib/lesson";
import SceneStage from "./SceneStage";

export default function StagePanel({
  lesson,
  stepIndex,
  scene,
  finished,
  model,
  demo,
  onSeek,
  onAsk,
  onOpenSettings,
  onCloseStage,
}: {
  lesson: Lesson | null;
  stepIndex: number;
  scene: SceneSpec | null;
  finished: boolean;
  model: string;
  demo: boolean;
  onSeek: (index: number) => void;
  onAsk: (question: string) => void;
  onOpenSettings: () => void;
  onCloseStage?: () => void;
}) {
  const [tab, setTab] = useState<"stage" | "notes">("stage");

  useEffect(() => {
    if (scene) setTab("stage");
  }, [scene]);

  const progress = lesson ? ((stepIndex + 1) / lesson.steps.length) * 100 : 0;

  return (
    <aside className="stage-panel" aria-label="3D stage and lesson notes">
      <div className="stage-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "stage"} className={tab === "stage" ? "on" : ""} onClick={() => setTab("stage")}>
          3D stage
          {scene && <span className="tab-dot" aria-label="3D model active" />}
        </button>
        <button type="button" role="tab" aria-selected={tab === "notes"} className={tab === "notes" ? "on" : ""} onClick={() => setTab("notes")}>
          Notes
        </button>
        {onCloseStage && (
          <button type="button" className="stage-close" onClick={onCloseStage} aria-label="Close the 3D stage">
            ×
          </button>
        )}
      </div>

      <div className={`stage-body ${!scene ? "no-scene" : ""}`}>
        {tab === "stage" ? (
          <>
            <div className="stage-frame">
              <SceneStage spec={scene} />
              {scene?.title && (
                <div className="scene-caption">
                  <strong>{scene.title}</strong>
                  {scene.caption && <span>{scene.caption}</span>}
                </div>
              )}
            </div>
            {!scene && (
              <div className="stage-empty">
                <span className="eyebrow">The third dimension</span>
                <h3>Ask for something spatial.</h3>
                <p>A molecule, a planet, a 3D graph, a force diagram. It appears here and you can orbit it.</p>
                <div className="stage-empty-chips">
                  <button type="button" onClick={() => onAsk("Show me a carbon atom in 3D")}>a carbon atom</button>
                  <button type="button" onClick={() => onAsk("Show me the solar system in 3D")}>the solar system</button>
                  <button type="button" onClick={() => onAsk("Show me a 3D surface for z = sin(x) cos(y)")}>a 3D surface</button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="notes">
            {lesson ? (
              <>
                <div className="notes-head">
                  <span className="eyebrow">{finished ? "Lesson complete" : "In progress"}</span>
                  <h3>{lesson.title}</h3>
                  <div className="progress-track" aria-hidden="true">
                    <span style={{ width: `${progress}%` }} />
                  </div>
                  <span className="notes-count">
                    Step {Math.min(stepIndex + 1, lesson.steps.length)} of {lesson.steps.length}
                  </span>
                </div>
                <ol className="notes-list">
                  {lesson.steps.map((step, i) => (
                    <li key={i}>
                      <button
                        type="button"
                        className={`note-step ${i === stepIndex ? "on" : ""} ${i < stepIndex ? "done" : ""}`}
                        onClick={() => onSeek(i)}
                      >
                        <span className="note-index">{i + 1}</span>
                        <span className="note-text">{step.caption || step.say}</span>
                        {step.scene && <span className="note-scene" title="3D model">◈</span>}
                      </button>
                    </li>
                  ))}
                </ol>
                {lesson.takeaway && (
                  <div className="takeaway">
                    <span className="eyebrow">Takeaway</span>
                    <p>{lesson.takeaway}</p>
                  </div>
                )}
              </>
            ) : (
              <div className="notes-empty">
                <span className="eyebrow">How this works</span>
                <h3>A lesson, drawn out loud.</h3>
                <ol className="how-list">
                  <li>
                    <strong>You ask.</strong> Anything — math, science, history, a curiosity.
                  </li>
                  <li>
                    <strong>Lumen plans.</strong> A short lesson with drawings, narration, and a 3D scene when it helps.
                  </li>
                  <li>
                    <strong>The board builds itself.</strong> Every line appears as it is spoken. Pause, scrub, or pick up
                    the pen yourself.
                  </li>
                </ol>
                <button type="button" className="ghost-btn wide" onClick={onOpenSettings}>
                  Set up your free Groq key
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="stage-foot">
        <span className={`status-dot ${demo ? "demo" : "live"}`} />
        <span>{demo ? "Preview lessons" : model.replace(/^openai\//, "")}</span>
        <button type="button" className="text-btn" onClick={onOpenSettings}>
          {demo ? "add key" : "settings"}
        </button>
      </div>
    </aside>
  );
}
