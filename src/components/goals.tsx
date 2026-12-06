"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Check, Leaf, RefreshCw, Target } from "lucide-react";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import {
  encouragement,
  goalSchema,
  periods,
  type Goal,
  type Progress,
} from "@/lib/preferences";
import type { PreferenceController } from "./use-preferences";

const messages = [
  [
    "You’ve got this!",
    "Pick one expression you want to use today. Every new word counts!",
  ],
  [
    "Keep going!",
    "Your collection is growing. Try a few of your saved words out loud!",
  ],
  [
    "Ready for another?",
    "A short video or a familiar recording is a great place to start!",
  ],
  [
    "Give it a try!",
    "Use a saved phrase in a new sentence. It doesn’t have to be perfect!",
  ],
  [
    "Make today count!",
    "A few minutes of practice can bring you closer to your goal.",
  ],
  [
    "Great to see you here!",
    "Choose something you enjoy listening to and discover what’s new!",
  ],
];
type GoalStats = {
  progress: Progress | null;
  error: string;
  retry: () => void;
};
export function GoalCard({
  settings,
  stats,
}: {
  settings: PreferenceController;
  stats: GoalStats;
}) {
  const [messageIndex, setMessageIndex] = useState(0);
  const goal = settings.preferences.goal;
  const count = goal ? stats.progress?.[goal.period] : undefined;
  const reached = goal && count !== undefined && count >= goal.target;
  return (
    <div className="sidebar-note goal-card">
      <div className="goal-card-top">
        <Leaf size={21} />
        <button
          aria-label="Another encouraging message"
          title="Another thought"
          onClick={() =>
            setMessageIndex((value) => (value + 1) % messages.length)
          }
        >
          <RefreshCw size={14} />
        </button>
      </div>
      <h3>
        {reached ? "Goal reached! Great work!" : messages[messageIndex][0]}
      </h3>
      <p>
        {reached
          ? "You reached your saving goal. Take a moment to use what you’ve collected."
          : messages[messageIndex][1]}
      </p>
      {goal && (
        <>
          <div className="goal-meter-label">
            <span>
              {goal.period === "day"
                ? "Daily"
                : goal.period === "week"
                  ? "Weekly"
                  : "Monthly"}{" "}
              goal
            </span>
            <strong>
              {count ?? "-"} / {goal.target}
            </strong>
          </div>
          <progress
            aria-label={`${goal.period} saving goal`}
            max={goal.target}
            value={
              count === undefined ? undefined : Math.min(count, goal.target)
            }
          />
        </>
      )}
      <small>
        {goal ? "Words & phrases saved" : "Set your target in My goals below."}
      </small>
      {stats.error && (
        <button className="goal-link" onClick={stats.retry}>
          {stats.error} Retry
        </button>
      )}
    </div>
  );
}
function GoalForm({
  settings,
  onSaved,
  introduction = false,
}: {
  settings: PreferenceController;
  onSaved?: (goal: Goal) => void;
  introduction?: boolean;
}) {
  const [name, setName] = useState(settings.preferences.name || "");
  const [target, setTarget] = useState(
    String(settings.preferences.goal?.target ?? 5),
  );
  const [period, setPeriod] = useState<Goal["period"]>(
    settings.preferences.goal?.period ?? "day",
  );
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const candidate = goalSchema.safeParse({ target: Number(target), period });
  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSaved(false);
    if (!candidate.success) {
      setError("Choose a whole number between 1 and 10,000.");
      return;
    }
    try {
      await settings.save({
        goal: candidate.data,
        ...(introduction ? { name: name.trim() } : {}),
      });
      setSaved(true);
      onSaved?.(candidate.data);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Your goal could not be saved.",
      );
    }
  }
  return (
    <form className="form-stack goal-form" onSubmit={submit}>
      {introduction && (
        <label>
          Your name
          <input
            required
            maxLength={40}
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Name shown to friends"
          />
        </label>
      )}
      <div className="goal-inputs">
        <label>
          Words & phrases to save
          <input
            aria-label="Goal amount"
            type="number"
            min={1}
            max={10000}
            step={1}
            required
            value={target}
            onChange={(event) => {
              setTarget(event.target.value);
              setSaved(false);
            }}
          />
        </label>
        <label>
          Time period
          <select
            aria-label="Goal period"
            value={period}
            onChange={(event) => {
              setPeriod(event.target.value as Goal["period"]);
              setSaved(false);
            }}
          >
            <option value="day">Each day</option>
            <option value="week">Each week</option>
            <option value="month">Each month</option>
          </select>
        </label>
      </div>
      {candidate.success && (
        <div className="goal-encouragement">
          <Leaf size={19} />
          <p>{encouragement(candidate.data)}</p>
        </div>
      )}
      <p className="small muted">
        A saving goal helps you build a collection to practice. Saving a word is
        a first step toward learning it.
      </p>
      <p className="small muted">
        Calendar periods follow {settings.preferences.timeZone}. Weeks start on
        Monday; months start on the 1st.
      </p>
      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}
      {saved && (
        <p className="goal-success" role="status">
          <Check size={16} />
          {settings.cloud
            ? "Goal saved to your account."
            : "Goal saved in this browser."}
        </p>
      )}
      <Button type="submit" disabled={settings.saving || !settings.ready}>
        {settings.saving ? "Saving…" : "Save my goal"}
      </Button>
    </form>
  );
}
export function GoalsView({
  settings,
  stats,
}: {
  settings: PreferenceController;
  stats: GoalStats;
}) {
  return (
    <section className="goals-view">
      <div className="page-heading">
        <div>
          <h1>My goals</h1>
          <p className="subheading">
            Set a saving target and track your progress.
          </p>
        </div>
        <Target size={56} />
      </div>
      {settings.error && (
        <div className="inline-error" role="alert">
          {settings.error}
          <Button variant="outline" onClick={() => void settings.reload()}>
            Retry settings
          </Button>
        </div>
      )}
      <div className="goals-grid">
        <section className="goal-settings-card">
          <h2>My saving goal</h2>
          <GoalForm
            key={String(settings.ready)}
            settings={settings}
            introduction={settings.cloud}
          />
        </section>
        <section className="goal-settings-card">
          <h2>Your collection this period</h2>
          <div className="goal-summary">
            {periods.map((period) => (
              <div key={period}>
                <span>
                  {period === "day"
                    ? "Today"
                    : period === "week"
                      ? "This week"
                      : "This month"}
                </span>
                <strong>{stats.progress?.[period] ?? "-"}</strong>
              </div>
            ))}
          </div>
          {settings.preferences.goal && (
            <div className="goal-summary-meter">
              <div className="goal-meter-label">
                <span>Your {settings.preferences.goal.period} goal</span>
                <strong>
                  {stats.progress?.[settings.preferences.goal.period] ?? "-"} /{" "}
                  {settings.preferences.goal.target}
                </strong>
              </div>
              <progress
                aria-label="Your saving goal"
                max={settings.preferences.goal.target}
                value={
                  stats.progress
                    ? Math.min(
                        stats.progress[settings.preferences.goal.period],
                        settings.preferences.goal.target,
                      )
                    : undefined
                }
              />
            </div>
          )}
          <p className="small muted">
            Counts words and phrases currently saved in your banks. Editing or
            moving an entry does not count as a new save; deleting it removes it
            from these totals.
          </p>
          {stats.error && (
            <Button variant="outline" onClick={stats.retry}>
              Retry progress
            </Button>
          )}
        </section>
      </div>
    </section>
  );
}
export function GoalOnboarding({
  settings,
}: {
  settings: PreferenceController;
}) {
  const [open, setOpen] = useState(false);
  const [completed, setCompleted] = useState<Goal | null>(null);
  const [error, setError] = useState("");
  const prompted = useRef(false);
  useEffect(() => {
    if (
      settings.cloud &&
      settings.ready &&
      (!settings.preferences.name ||
        (!settings.preferences.goal &&
          !settings.preferences.goalPromptDismissed)) &&
      !prompted.current
    ) {
      prompted.current = true;
      setOpen(true);
    }
  }, [
    settings.cloud,
    settings.ready,
    settings.preferences.name,
    settings.preferences.goal,
    settings.preferences.goalPromptDismissed,
  ]);
  async function close() {
    if (settings.saving) return;
    try {
      if (!settings.preferences.goal)
        await settings.save({ goalPromptDismissed: true });
      setOpen(false);
    } catch {
      setError("That choice could not be saved. Please try again.");
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) void close();
      }}
      title={completed ? "A good place to begin." : "Let’s get to know you."}
      description={
        completed
          ? encouragement(completed)
          : "Choose the name your friends will see and how many words and phrases you’d like to collect for practice. You can change this in My goals anytime."
      }
    >
      {completed ? (
        <div className="goal-welcome">
          <Check size={32} />
          <strong>
            {completed.target} words & phrases each {completed.period}
          </strong>
          <Button onClick={() => void close()}>Start exploring</Button>
        </div>
      ) : (
        <>
          <GoalForm introduction settings={settings} onSaved={setCompleted} />
          <button
            className="goal-link"
            disabled={settings.saving}
            onClick={() => void close()}
          >
            Set up later
          </button>
        </>
      )}
      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}

