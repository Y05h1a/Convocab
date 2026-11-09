"use client";
import { useState } from "react";
import { Sparkles } from "lucide-react";
import type { Word } from "@/lib/types";
import { api } from "@/lib/api-client";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { useChinese } from "./chinese-script";
export function UsageLabelGenerator({
  words,
  enabled,
  blockedReason,
  onSaved,
}: {
  words: Word[];
  enabled: boolean;
  blockedReason?: string;
  onSaved: (words: Word[]) => void;
}) {
  const chinese = useChinese();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const candidates = words.filter(
    (word) => !word.registers?.length || !word.domains?.length,
  );
  async function generate() {
    setBusy(true);
    setError("");
    setResult("");
    try {
      const data = await api<{ words: Word[]; skipped: number }>("word-usage", {
        wordIds: selected,
      });
      onSaved(data.words);
      setSelected([]);
      setResult(
        `Checked ${data.words.length} entries. Suggestions were saved; uncertain groups stay unlabeled.${data.skipped ? ` ${data.skipped} entries changed during generation and were skipped.` : ""}`,
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Could not generate labels. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button
        variant="outline"
        disabled={!enabled || !candidates.length}
        onClick={() => {
          setOpen(true);
          setSelected(candidates.slice(0, 20).map((word) => word.id));
          setError("");
          setResult("");
        }}
        title={
          blockedReason ||
          (!enabled
            ? "Sign in with translation enabled to generate labels"
            : "Suggest missing labels for saved words")
        }
      >
        <Sparkles size={16} />
        Suggest usage labels
      </Button>
      {blockedReason && (
        <small role="status" className="inline-error">
          {blockedReason}
        </small>
      )}
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!busy) setOpen(next);
        }}
        title="Suggest usage labels"
        description="Choose up to 20 entries from the current word-bank filters. Only missing label groups will be filled; existing labels are kept."
      >
        <div className="usage-batch-list">
          {candidates.map((word) => (
            <label key={word.id}>
              <input
                type="checkbox"
                aria-label={`Label ${chinese.text(word.text)}`}
                checked={selected.includes(word.id)}
                disabled={
                  busy || (!selected.includes(word.id) && selected.length >= 20)
                }
                onChange={(e) =>
                  setSelected((old) =>
                    e.target.checked
                      ? [...old, word.id]
                      : old.filter((id) => id !== word.id),
                  )
                }
              />
              <span>
                <strong lang={chinese.lang}>{chinese.text(word.text)}</strong>
                <small>{word.meaning}</small>
              </span>
            </label>
          ))}
        </div>
        <p className="small muted">
          {selected.length} / 20 selected · Sends the selected words, meanings,
          and short source excerpts to Gemini. One request per batch, up to 2
          batches per day. Correct suggestions using Edit.
        </p>
        {error && (
          <p role="alert" className="inline-error">
            {error}
          </p>
        )}
        {result && (
          <p role="status" className="small">
            {result}
          </p>
        )}
        <Button
          disabled={busy || !selected.length || !enabled}
          onClick={() => void generate()}
        >
          {busy ? "Generating labels…" : "Generate and save labels"}
        </Button>
      </Dialog>
    </>
  );
}
