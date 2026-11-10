"use client";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Play,
  MousePointer2,
  BookmarkPlus,
  Layers,
  Check,
  Captions,
  FileAudio,
} from "lucide-react";
import { Button } from "./ui/button";
import { UsageSummary } from "./usage-summary";

const steps = [
  {
    title: "Choose & listen",
    icon: Play,
    copy: "Import a captioned YouTube video or upload Mandarin audio. Press play and follow the transcript.",
  },
  {
    title: "Select & translate",
    icon: MousePointer2,
    copy: "Drag across unfamiliar text. On a phone, touch and hold, then adjust the selection handles. The lookup opens beside your selection; the line lookup button is another option.",
  },
  {
    title: "Save your phrase",
    icon: BookmarkPlus,
    copy: "Check the meaning and pinyin, choose a word bank, then press Save phrase. You can edit the meaning before saving.",
  },
  {
    title: "Remember & reuse",
    icon: Layers,
    copy: "Open Flashcards, choose your bank, then Start practice. Reveal the meaning and mark your answer. In Lessons, use 5–10 saved expressions in a new scene.",
  },
];
export function HelpWalkthrough({
  cloud,
  onDone,
}: {
  cloud: boolean;
  onDone: () => void;
}) {
  const [step, setStep] = useState(0);
  const current = steps[step];
  return (
    <div className="help-walkthrough">
      <ol className="help-steps" aria-label="Learning steps">
        {steps.map((item, index) => (
          <li key={item.title}>
            <button
              onClick={() => setStep(index)}
              aria-current={step === index ? "step" : undefined}
              aria-label={`Step ${index + 1}: ${item.title}`}
            >
              <span className="help-step-number">{index + 1}</span>
              <item.icon size={20} />
              <span>{item.title}</span>
            </button>
            {index < 3 && <ArrowRight size={16} aria-hidden="true" />}
          </li>
        ))}
      </ol>
      <div className="help-demo" aria-label="Illustrated example">
        <div className="help-demo-caption">EXAMPLE · {step + 1} / 4</div>
        {step === 0 && (
          <div className="help-scene">
            <div className="help-source-options">
              <span>
                <Captions /> YouTube captions
              </span>
              <span>
                <FileAudio /> Audio recording
              </span>
            </div>
            <div className="help-player">
              <Play fill="currentColor" />
              <span>
                ━━━<b>●</b>━━━━━━
              </span>
              <small>0:12 / 2:00</small>
            </div>
            <p lang="zh">我想每天学一点中文。</p>
            <small>Follow the highlighted line as you listen.</small>
          </div>
        )}
        {step === 1 && (
          <div className="help-scene">
            <p className="help-transcript" lang="zh">
              我想<mark>每天</mark>学一点中文。
            </p>
            <MousePointer2 className="help-pointer" />
            <div className="help-translation">
              <strong>
                每天 <small>měi tiān</small>
              </strong>
              <span>every day</span>
            </div>
            <small>Select just the part you want to learn.</small>
          </div>
        )}
        {step === 2 && (
          <div className="help-scene">
            <div className="help-translation">
              <strong>
                每天 <small>měi tiān</small>
              </strong>
              <span>every day</span>
              <div className="help-bank">
                Word bank <b>Everyday Mandarin ▾</b>
              </div>
              <span className="help-save">
                <BookmarkPlus size={17} /> Save phrase
              </span>
            </div>
            <small>Your phrase keeps its original context.</small>
          </div>
        )}
        {step === 3 && (
          <div className="help-scene">
            <div className="help-flashcard">
              <span>YOUR SAVED VOCABULARY</span>
              <strong lang="zh">每天</strong>
              <span>měi tiān · every day</span>
            </div>
            <div className="help-review">
              <span>Practice again</span>
              <span>
                <Check size={16} /> Got it
              </span>
            </div>
          </div>
        )}
      </div>
      <div className="help-instruction" aria-live="polite">
        <h3>{current.title}</h3>
        <p>{current.copy}</p>
      </div>
      <div className="help-controls">
        <Button
          variant="outline"
          disabled={step === 0}
          onClick={() => setStep(step - 1)}
        >
          <ArrowLeft size={16} /> Previous
        </Button>
        <span>Step {step + 1} of 4</span>
        {step < 3 ? (
          <Button onClick={() => setStep(step + 1)}>
            Next <ArrowRight size={16} />
          </Button>
        ) : (
          <Button onClick={onDone}>
            Done <Check size={16} />
          </Button>
        )}
      </div>
      <div className="help-bottom">
        <p>
          {cloud
            ? "Saved words and lessons sync to your account."
            : "Guest vocabulary stays in this browser. Sign in for a separate cloud library."}{" "}
          Demo upload and translation allowances apply.
        </p>
      </div>
      <details className="help-limits">
        <summary>Guest & signed-in limits</summary>
        <UsageSummary />
      </details>
    </div>
  );
}
