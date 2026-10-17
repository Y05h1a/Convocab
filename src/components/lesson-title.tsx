"use client";
import { useRef, useState } from "react";
import { Pencil } from "lucide-react";

export function LessonTitle({
  title,
  onSave,
}: {
  title: string;
  onSave?: (title: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const locked = useRef(false);
  const cancelled = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  async function save(restoreFocus = false) {
    if (locked.current || cancelled.current || !onSave) return;
    const next = draft.trim();
    if (!next) {
      setError("Enter a transcript name.");
      return;
    }
    if (next.length > 180) {
      setError("Use 180 characters or fewer.");
      return;
    }
    if (next === title) {
      setEditing(false);
      return;
    }
    locked.current = true;
    setSaving(true);
    setError("");
    try {
      await onSave(next);
      setEditing(false);
      if (restoreFocus) requestAnimationFrame(() => trigger.current?.focus());
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "The title could not be saved. Try again.",
      );
    } finally {
      locked.current = false;
      setSaving(false);
    }
  }
  if (!onSave) return <h1>{title}</h1>;
  return (
    <div className="lesson-title">
      {editing ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void save(true);
          }}
        >
          <input
            aria-label="Transcript name"
            aria-describedby="lesson-title-help"
            aria-invalid={Boolean(error)}
            autoFocus
            maxLength={180}
            value={draft}
            readOnly={saving}
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => {
              setDraft(event.target.value);
              setError("");
            }}
            onBlur={() => void save()}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === "Enter") {
                event.preventDefault();
                void save(true);
              }
              if (event.key === "Escape" && !locked.current) {
                event.preventDefault();
                cancelled.current = true;
                setEditing(false);
                requestAnimationFrame(() => trigger.current?.focus());
              }
            }}
          />
          <p
            id="lesson-title-help"
            className="small muted"
            role={error ? "alert" : "status"}
          >
            {error ||
              (saving
                ? "Saving…"
                : "Enter or click away to save · Escape to cancel")}
          </p>
        </form>
      ) : (
        <h1>
          <button
            ref={trigger}
            className="lesson-title-trigger"
            aria-label={`Edit transcript name: ${title}`}
            title="Edit transcript name"
            onClick={() => {
              cancelled.current = false;
              setDraft(title);
              setError("");
              setEditing(true);
            }}
          >
            {title}
            <Pencil size={16} aria-hidden="true" />
          </button>
        </h1>
      )}
    </div>
  );
}
