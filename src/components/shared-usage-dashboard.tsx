"use client";
import { useEffect, useState } from "react";
import type { SharedUsageReport } from "@/lib/shared-usage";

export default function SharedUsageDashboard() {
  const [data, setData] = useState<SharedUsageReport | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function refresh() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/analytics/limits", {
        cache: "no-store",
      });
      if (!response.ok)
        throw new Error("Shared usage is temporarily unavailable.");
      setData(await response.json());
    } catch {
      setData(null);
      setError("Shared usage is temporarily unavailable. Try refreshing.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  return (
    <section className="shared-usage">
      <div className="analytics-toolbar">
        <h2>Shared demo capacity</h2>
        <button disabled={busy} onClick={() => void refresh()}>
          {busy ? "Checking…" : "Refresh capacity"}
        </button>
      </div>
      <p>
        Current allowances across all users, independent of the analytics date
        filter. Daily limits reset at midnight Pacific; monthly limits reset on
        the 1st, Pacific time.
      </p>
      {error && <p role="alert">{error}</p>}
      {data && (
        <>
          <p>
            Checked {new Date(data.checkedAt).toLocaleString()}. Usage day:{" "}
            {data.day} (Pacific).
          </p>
          <div className="shared-usage-grid">
            {data.rows.map((row) => {
              const percent =
                row.used === null
                  ? null
                  : row.limit === 0
                    ? 100
                    : Math.min(100, (row.used / row.limit) * 100);
              const state =
                percent === null
                  ? "Unavailable"
                  : percent >= 100
                    ? "Limit reached"
                    : percent >= 80
                      ? "Nearing limit"
                      : "Available";
              return (
                <article
                  key={`${row.label}-${row.scope}-${row.period}`}
                  data-state={state}
                >
                  <h3>{row.label}</h3>
                  <small>
                    {row.scope} · {row.period}
                  </small>
                  <strong>
                    {row.used === null
                      ? "Usage unavailable"
                      : `${Math.min(row.used, row.limit).toLocaleString()} / ${row.limit.toLocaleString()}`}
                  </strong>
                  {percent !== null && (
                    <progress
                      aria-label={`${row.label}, ${row.scope}, ${row.period}`}
                      max={100}
                      value={percent}
                    />
                  )}
                  <span>
                    {state}
                    {row.remaining !== null &&
                      ` · ${row.remaining.toLocaleString()} remaining`}
                  </span>
                </article>
              );
            })}
          </div>
          <p>
            Counts reflect allowance reservations, including failed attempts,
            not successful tasks or billed requests. Bars stop at the cap;
            rejected attempts can increase stored counters. Guest pools are
            additional restrictions, not extra capacity. Provider limits may
            stop requests sooner.
          </p>
          <h3>Account places</h3>
          <p>
            {data.accounts.used === null
              ? "Account count unavailable."
              : `${data.accounts.used} registered accounts.`}{" "}
            {data.accounts.limit === null
              ? "No development-instance cap is configured here. Check Clerk for your plan limits."
              : `Development-instance cap: ${data.accounts.limit}. ${data.accounts.used === null ? "" : `${Math.max(0, data.accounts.limit - data.accounts.used)} places remaining.`}`}
          </p>
          {data.accounts.used !== null && data.accounts.limit !== null && (
            <progress
              aria-label="Registered account capacity"
              max={data.accounts.limit}
              value={Math.min(data.accounts.used, data.accounts.limit)}
            />
          )}
        </>
      )}
      <details>
        <summary>Provider quotas not measured here</summary>
        <p>
          These are unknown, not unused. Check the provider dashboards for
          current plan allowances and billing periods. This page makes no
          transcription, translation, or caption requests.
        </p>
        <ul>
          <li>
            Gemini: model request, token, and per-minute limits. Translation,
            lesson, and vocabulary counters above are separate app allowances.
          </li>
          <li>
            AssemblyAI: credit balance, billed audio duration, and concurrency.
            Upload counts do not measure transcription minutes.
          </li>
          <li>
            Supadata: provider credits and billing cycle. The fallback bar
            measures this app's calendar-month cap only.
          </li>
          <li>MongoDB: database storage, connections, and transfer.</li>
          <li>
            Vercel and Blob: hosting, functions, transfer, and file storage.
          </li>
          <li>
            Clerk: verification email/SMS and other plan limits. Registered
            accounts are shown separately above.
          </li>
          <li>
            YouTube and free caption sources: availability and throttling have
            no tracked shared allowance.
          </li>
        </ul>
      </details>
    </section>
  );
}
