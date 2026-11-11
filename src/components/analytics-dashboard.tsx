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
      <SharedUsageDashboard />
      <p>
        Visitor reach, including guests who only view a page. Measured browsers
        and estimated reach are shown separately. This dashboard does not track
        itself.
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
              [
                "Estimated total visitors",
                data.reachEstimate.total === null
                  ? "Not available"
                  : `≈ ${data.reachEstimate.total}`,
              ],
              ["Consented unique browsers", data.uniqueVisitors],
              ["Unlinked page views", data.unlinkedViews],
              ["Total page views", data.pageViews],
              ["Consented sessions", data.sessions],
              ["Returning browsers (2+ sessions)", data.returningVisitors],
              ["Visitors with recorded interaction", data.engagedVisitors],
              ["Visitors with no interaction recorded", data.viewOnlyVisitors],
            ].map(([label, value]) => (
              <section key={String(label)}>
                <strong>{value}</strong>
                <span>{label}</span>
              </section>
            ))}
          </div>
          <section>
            <h2>
              Estimated reach target:{" "}
              {data.reachEstimate.total === null
                ? "Not available"
                : `≈ ${data.reachEstimate.total} / 200`}
            </h2>
            {data.reachEstimate.total !== null && (
              <progress
                aria-label="Estimated reach toward 200 visitors"
                max={200}
                value={Math.min(200, data.reachEstimate.total)}
              />
            )}
            <p>
              {data.uniqueVisitors} consented unique browsers measured. The
              estimate includes unlinked traffic, but does not verify 200
              different people.
            </p>
            {data.reachEstimate.viewsPerVisitor !== null ? (
              <p>
                Estimate: {data.uniqueVisitors} measured browsers +{" "}
                {data.unlinkedViews} unlinked views ÷{" "}
                {data.reachEstimate.viewsPerVisitor.toFixed(2)} views per
                consented browser. Based on{" "}
                {data.reachEstimate.consentedPageViews} page views from{" "}
                {data.reachEstimate.sampleVisitors} browsers in this period;
                calculated before rounding.
              </p>
            ) : (
              <p>
                No consented page-view sample yet. Unlinked views remain
                counted; their visitor count cannot be estimated yet.
              </p>
            )}
            {data.reachEstimate.smallSample &&
              data.reachEstimate.viewsPerVisitor !== null && (
                <p>
                  Early estimate: fewer than 30 sampled browsers. Expect
                  fluctuations.
                </p>
              )}
            <details>
              <summary>How reliable is this estimate?</summary>
              <p>
                It assumes unlinked visitors view pages as often as consenting
                visitors. Consent choices and repeat visits can bias it in
                either direction. Someone may appear in both groups after
                changing their choice. Multiple devices, shared browsers,
                cleared storage and missed visits also affect counts. This is a
                rough model, not a confidence interval. No identifiers or
                feature tracking are added for unlinked visits.
              </p>
            </details>
          </section>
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
            <h2>Learning journey</h2>
            <p>
              Ordered steps within a consented session. Direct visits to Learn
              count as visiting and opening the workspace. Only sessions
              recorded with the new instrumentation are included; no earlier
              actions are backfilled.
            </p>
            <ol className="analytics-funnel">
              {data.funnel.map((step, index) => (
                <li key={step.label}>
                  <strong>{step.label}</strong>
                  <span>{step.sessions} sessions</span>
                  <progress
                    aria-label={step.label}
                    max={Math.max(1, data.funnel[0].sessions)}
                    value={step.sessions}
                  />
                  {index > 0 && (
                    <small>
                      {data.funnel[index - 1].sessions
                        ? Math.round(
                            (step.sessions / data.funnel[index - 1].sessions) *
                              100,
                          )
                        : 0}
                      % of previous step
                    </small>
                  )}
                </li>
              ))}
            </ol>
            <p>
              Returning browsers: {data.returningVisitors} had two or more
              sessions within this period. New tabs can start new sessions; this
              is not proof of a return on another day.
            </p>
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
              deduplicated across the whole selected period; estimated reach is
              calculated separately.
            </p>
          </section>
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
