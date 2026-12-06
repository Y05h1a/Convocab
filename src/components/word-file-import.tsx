"use client";
import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { api } from "@/lib/api-client";
import {
  IMPORT_MAX_BYTES,
  parseWordExport,
  type ImportedWord,
} from "@/lib/word-import";
import type { Bank, Word } from "@/lib/types";

export function WordFileImport({
  banks,
  words,
  selectedBank,
  cloud,
  identity,
  onSaved,
}: {
  banks: Bank[];
  words: Word[];
  selectedBank: string;
  cloud: boolean;
  identity: string;
  onSaved: (word: Word) => void;
}) {
  const [open, setOpen] = useState(false);
  const [bankId, setBankId] = useState("");
  const [rows, setRows] = useState<ImportedWord[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const pending = useRef(false);
  const fileVersion = useRef(0);
  async function run() {
    if (pending.current || !rows.length || !bankId) return;
    pending.current = true;
    setBusy(true);
    setError("");
    let added = 0,
      skipped = 0;
    const known = [...words];
    try {
      for (const row of rows) {
        if (
          known.some(
            (word) =>
              word.bankId === bankId &&
              word.text === row.text &&
              word.meaning === row.meaning,
          )
        )
          skipped++;
        else {
          const result = cloud
            ? await api<{ word: Word; added: boolean }>("word-import", {
                bankId,
                accountId: identity,
                word: row,
              })
            : {
                word: {
                  ...row,
                  bankId,
                  id: crypto.randomUUID(),
                  lessonId: "text-import",
                  start: 0,
                  createdAt: new Date().toISOString(),
                },
                added: true,
              };
          known.push(result.word);
          onSaved(result.word);
          if (result.added) added++;
          else skipped++;
        }
        setStatus(`${added} imported · ${skipped} already in this bank`);
      }
      setRows([]);
    } catch (error) {
      setStatus(`${added} imported · ${skipped} already in this bank`);
      setError(
        `${error instanceof Error ? error.message : "Import interrupted."} Words already imported are kept. You can retry safely.`,
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      <Button
        variant="ghost"
        disabled={!banks.length}
        onClick={() => {
          setBankId(
            banks.some((b) => b.id === selectedBank)
              ? selectedBank
              : banks[0].id,
          );
          setRows([]);
          setError("");
          setStatus("");
          setOpen(true);
        }}
      >
        <Upload size={16} />
        Import
      </Button>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!pending.current) {
            fileVersion.current++;
            setOpen(value);
          }
        }}
        title="Import words"
        description="Restore words from a Convocab .txt export. Existing words in the selected bank are skipped."
      >
        <div className="form-stack">
          <label>
            Word bank
            <select
              value={bankId}
              disabled={busy}
              onChange={(e) => {
                setBankId(e.target.value);
                setStatus("");
              }}
            >
              {banks.map((bank) => (
                <option key={bank.id} value={bank.id}>
                  {bank.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Vocabulary file
            <input
              type="file"
              accept=".txt,text/plain"
              disabled={busy}
              onChange={async (event) => {
                const file = event.target.files?.[0];
                const version = ++fileVersion.current;
                setRows([]);
                setError("");
                setStatus("");
                if (!file) return;
                try {
                  if (file.size > IMPORT_MAX_BYTES)
                    throw new Error("Choose a vocabulary file up to 8 MB.");
                  const parsed = parseWordExport(await file.text());
                  if (version === fileVersion.current) setRows(parsed);
                } catch (error) {
                  if (version === fileVersion.current)
                    setError(
                      error instanceof Error
                        ? error.message
                        : "This file could not be read.",
                    );
                }
              }}
            />
          </label>
          <p className="small muted">
            Restores text, pinyin, meaning, context, speech styles, and topics.
            Older exports without labels also work. Recordings are not included.
          </p>
          {!cloud && (
            <p className="small muted">Guest imports stay in this browser.</p>
          )}
          {rows.length > 0 && <p>{rows.length} entries ready to import.</p>}
          {status && <p role="status">{status}</p>}
          {error && (
            <p role="alert" className="inline-error">
              {error}
            </p>
          )}
          <Button
            disabled={busy || !rows.length || !bankId}
            onClick={() => void run()}
          >
            {busy ? "Importing…" : "Import words"}
          </Button>
        </div>
      </Dialog>
    </>
  );
}

