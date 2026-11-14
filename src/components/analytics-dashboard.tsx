"use client";
import { useEffect, useState } from "react";
import SharedUsageDashboard from "./shared-usage-dashboard";
import type { summarizeAnalytics } from "@/lib/analytics-schema";
type Report = ReturnType<typeof summarizeAnalytics> & { storage: string };
export default function AnalyticsDashboard() {
  const [data, setData] = useState<Report | null>(null),
    [error, setError] = useState("");
  const [days, setDays] = useState(90),
    [busy, setBusy] = useState(false);
  const [excluded, setExcluded] = useState(false);
  useEffect(() => {
    try {
      setExcluded(
        localStorage.getItem("convocab-analytics-exclude") === "true",
      );
    } catch {
      /* Storage unavailable. */
    }
  }, []);
  async function refresh() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/analytics?days=${days}`, {
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Could not load analytics.");
      setData(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load analytics.",
      );
      setData(null);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, [days]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <main className="analytics-dashboard">
      <a href="/">← Convocab</a>
      <h1>Visitor & engagement analytics</h1>
      <p>
        Visitor reach, including guests who only view a page. This dashboard
        does not track itself.
      </p>
      <div className="analytics-toolbar">
        <label>
          Period{" "}
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days / pilot</option>
          </select>
        </label>
        <button onClick={() => void refresh()} disabled={busy}>
          {busy ? "Loading…" : "Refresh"}
        </button>
      </div>
      <p>
        <button
          onClick={() => {
            try {
              localStorage.setItem(
                "convocab-analytics-exclude",
                String(!excluded),
              );
              setExcluded(!excluded);
            } catch {
              setError("Browser storage is unavailable.");
            }
          }}
        >
          {excluded
            ? "Include this browser in future visits"
            : "Exclude this browser from future tracking"}
        </button>
      </p>
      {error && <p role="alert">{error}</p>}
      {data && (
        <>
          <div className="analytics-cards">
            {[
              ["Total page views", data.pageViews],
              ["Unlinked page views", data.unlinkedViews],
              ["Consented sessions", data.sessions],
              ["Returning browsers (2+ sessions)", data.returningVisitors],
            ].map(([label, value]) => (
              <section key={String(label)}>
                <strong>{value}</strong>
                <span>{label}</span>
              </section>
            ))}
          </div>
          <section>
            <h2>Viewing without interacting</h2>
            <p>
              {data.viewOnlySessions} consented sessions had no interaction
              recorded. Visible-page time:{" "}
              {Math.round(data.visibleSeconds / 60)} minutes across consented
              visits. This estimates visibility, not attention; missing events
              can make a visit appear inactive.
            </p>
          </section>
          <section>
            <h2>Feature use</h2>
            <table>
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Count</th>
                  <th>Consented browsers</th>
                </tr>
              </thead>
              <tbody>
                {data.events.map((e) => (
                  <tr key={e.name}>
                    <td>{e.name.replaceAll("_", " ")}</td>
                    <td>{e.count}</td>
                    <td>{e.visitors}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!data.events.length && (
              <p>
                No visits recorded yet. Open the landing page in another tab to
                begin.
              </p>
            )}
          </section>
          <section>
            <h2>Saves & lookup experience</h2>
            <p>
              Save sources and non-whitespace character counts; length does not
              classify Mandarin words or sentences. Lookup time runs from
              selection until a result or error is shown, including cached and
              sample results.
            </p>
            <table>
              <thead>
                <tr>
                  <th>Breakdown</th>
                  <th>Events</th>
                </tr>
              </thead>
              <tbody>
                {data.breakdowns.map((row) => (
                  <tr key={row.label}>
                    <td>{row.label.replaceAll("_", " ")}</td>
                    <td>{row.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!data.breakdowns.length && <p>No detailed events yet.</p>}
            <p>
              Transcription outcomes count terminal results observed while the
              upload screen is in use, not background completions after leaving.
              Feedback clicks do not confirm survey submissions. Detailed
              feature data requires consent.
            </p>
          </section>
          <section>
            <h2>Daily reach (UTC)</h2>
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Page views</th>
                  <th>Consented browsers</th>
                </tr>
              </thead>
              <tbody>
                {data.days.map((day) => (
                  <tr key={day.day}>
                    <td>{day.day}</td>
                    <td>{day.views}</td>
                    <td>{day.visitors}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>
              Daily browser counts overlap. Consented unique browsers are
              deduplicated across the whole selected period.
            </p>
          </section>
          <SharedUsageDashboard />
          <section>
            <h2>Pages</h2>
            {Object.entries(data.pages).map(([page, count]) => (
              <p key={page}>
                {page}: {count} views
              </p>
            ))}
          </section>
          <p>
            Storage: {data.storage} · 90-day retention · Known bot user agents
            filtered; not a verified human count.
          </p>
        </>
      )}
    </main>
  );
}
