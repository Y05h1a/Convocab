"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api-client";
import {
  guestImportItems,
  importFingerprint,
  importReceiptKey,
  type GuestImportItem,
} from "@/lib/guest-import";
import type { Bank, Word } from "@/lib/types";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";

export function GuestWordImport({
  identity,
  onImported,
}: {
  identity: string;
  onImported: (result: { bank: Bank; word: Word }) => void;
}) {
  const [items, setItems] = useState<GuestImportItem[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);
  const receipts = useRef(new Set<string>());
  const running = useRef(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    try {
      const stored = JSON.parse(
        localStorage.getItem(importReceiptKey(identity)) || "[]",
      );
      receipts.current = new Set(
        Array.isArray(stored)
          ? stored.filter((x) => typeof x === "string")
          : [],
      );
      const raw = localStorage.getItem("convocab-demo-v2");
      if (raw)
        setItems(
          guestImportItems(raw).filter(
            (item) => !receipts.current.has(importFingerprint(item)),
          ),
        );
    } catch {
      setError(
        "Guest words could not be read. Sign out to view or export your browser copy.",
      );
    }
    return () => {
      active.current = false;
    };
  }, [identity]);
  async function importWords() {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      for (const item of items) {
        if (!active.current) return;
        const fingerprint = importFingerprint(item);
        if (receipts.current.has(fingerprint)) continue;
        const result = await api<{ bank: Bank; word: Word }>("guest-import", {
          ...item,
          accountId: identity,
        });
        onImported(result);
        receipts.current.add(fingerprint);
        setItems((current) =>
          current.filter((entry) => importFingerprint(entry) !== fingerprint),
        );
        // The server also deduplicates if browser storage is unavailable or the response was lost.
        try {
          localStorage.setItem(
            importReceiptKey(identity),
            JSON.stringify([...receipts.current]),
          );
        } catch {
          /* retain the guest copy */
        }
      }
      setComplete(true);
    } catch (failure) {
      setError(
        `${failure instanceof Error ? failure.message : "Import paused. Please try again."} Your guest copy is safe; retry to continue.`,
      );
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  if (!items.length && !error && !complete) return null;
  return (
    <>
      <section className="guest-import-notice" aria-label="Guest words">
        <span>
          {complete
            ? "Guest words saved to your account."
            : error && !items.length
              ? error
              : `${items.length} guest ${items.length === 1 ? "word is" : "words are"} saved in this browser.`}
        </span>
        {items.length > 0 && (
          <Button onClick={() => setOpen(true)}>Import guest words</Button>
        )}
      </section>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!busy) setOpen(value);
        }}
        title="Import your guest words"
        description="Copy words and word banks to this account. Duplicates are skipped, and your browser copy stays safe. Recordings and review history are not transferred."
      >
        {error && <p role="alert">{error}</p>}
        {complete ? (
          <p role="status">Your guest words are now saved to this account.</p>
        ) : (
          <p role="status">
            {items.length} {items.length === 1 ? "word" : "words"} remaining
          </p>
        )}
        <Button
          disabled={busy}
          onClick={complete ? () => setOpen(false) : importWords}
        >
          {busy
            ? "Importing…"
            : complete
              ? "Done"
              : error
                ? "Retry import"
                : "Import words"}
        </Button>
      </Dialog>
    </>
  );
}
