"use client";
import { trackAnalytics, flushAnalytics } from "@/lib/analytics-client";
import { useEffect, useState } from "react";
import { Gauge, LockKeyhole, MessageSquare } from "lucide-react";
import { api } from "@/lib/api-client";
import { UsageSummary } from "./usage-summary";
import {
  usagePolicy,
  type UsageAction,
  type UsageStatus,
} from "@/lib/usage-policy";

export function useDemoUsage(online: boolean, ready: boolean) {
  const [rows, setRows] = useState<UsageStatus[]>([]);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    if (!online || !ready) return;
    let active = true;
    let inFlight = false;
    let refreshAgain = false;
    const refresh = () => {
      if (!active || document.hidden) return;
      if (inFlight) {
        refreshAgain = true;
        return;
      }
      inFlight = true;
      void api<UsageStatus[]>("usage")
        .then((data) => {
          if (active) {
            setRows(data);
            setUnavailable(false);
          }
        })
        .catch(() => {
          if (active) setUnavailable(true);
        })
        .finally(() => {
          inFlight = false;
          if (refreshAgain) {
            refreshAgain = false;
            refresh();
          }
        });
    };
    refresh();
    const timer = setInterval(refresh, 60000);
    window.addEventListener("convocab-usage", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("convocab-usage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [online, ready]);
  return {
    rows,
    unavailable,
    blocked: (action: UsageAction) =>
      rows.find((row) => row.action === action)?.blocked || false,
    reason: (action: UsageAction) =>
      rows.find((row) => row.action === action)?.message,
  };
}

export function DemoUsage({
  rows,
  online,
  unavailable,
  signedIn,
}: {
  rows: UsageStatus[];
  online: boolean;
  unavailable: boolean;
  signedIn: boolean;
}) {
  const survey = process.env.NEXT_PUBLIC_FEEDBACK_URL || "/feedback";
  const admin = signedIn && rows.some((row) => row.scope === "shared");
  const actions = [
    "lookups",
    "uploads",
    "youtube-imports",
    "custom-lessons",
  ] as const;
  const visibleRows: UsageStatus[] = admin
    ? rows.filter((row) => row.action !== "translation-checks")
    : actions.map(
        (action) =>
          rows.find((row) => row.action === action) || {
            action,
            label: usagePolicy[action].label,
            limit: signedIn
              ? usagePolicy[action].daily
              : usagePolicy[action].guest,
            remaining: signedIn
              ? usagePolicy[action].daily
              : usagePolicy[action].guest,
            blocked: false,
            message: undefined,
          },
      );
  return (
    <div className="demo-strip">
      <details className="demo-allowance">
        <summary>
          {visibleRows.some((r) => r.limit > 0 && r.blocked) ? (
            <LockKeyhole size={15} />
          ) : (
            <Gauge size={15} />
          )}
          <strong>{admin ? "Admin" : "Demo"}</strong>
          <span>
            {admin
              ? "Shared demo limits"
              : visibleRows.some((row) => row.limit > 0 && row.blocked)
                ? "Allowance reached"
                : "Translation & upload limits"}
          </span>
        </summary>
        <div className="demo-allowance-panel">
          <strong>
            {admin
              ? "Overall demo usage"
              : online
                ? "Today's allowance"
                : "Demo allowances"}
          </strong>
          <p>
            {!online
              ? "Local preview · no live translation or transcription requests."
              : unavailable
                ? "Usage unavailable. Limits still apply."
                : admin
                  ? "No personal daily allowance. Shared daily limits reset at midnight Pacific; monthly limits reset on the 1st (Pacific)."
                  : "Resets at midnight Pacific. Shared budgets also apply."}
          </p>
          <div className="allowance-grid">
            {visibleRows.map((row) => (
              <div
                key={row.action}
                className={row.blocked ? "allowance exhausted" : "allowance"}
              >
                <span>
                  {row.blocked && <LockKeyhole size={13} />}
                  {row.label}
                  <b>
                    {online && rows.length
                      ? admin
                        ? `${row.limit - row.remaining}/${row.limit} today`
                        : `${row.remaining}/${row.limit} left`
                      : `${row.limit}/day`}
                  </b>
                </span>
                <meter
                  aria-label={`${row.label} remaining`}
                  min={0}
                  max={row.limit || 1}
                  value={row.blocked ? 0 : row.remaining}
                />
                {row.message && <small>{row.message}</small>}
                {admin &&
                  row.monthlyLimit !== undefined &&
                  row.monthlyRemaining !== undefined && (
                    <small>
                      {row.monthlyLimit - row.monthlyRemaining}/
                      {row.monthlyLimit} this month · {row.monthlyRemaining}{" "}
                      remaining
                    </small>
                  )}
              </div>
            ))}
          </div>
          <p>
            Saved study material stays available when an allowance runs out.
          </p>
          {admin ? (
            <p>
              Provider quotas and recording size/duration limits still apply.{" "}
              <a href="/analytics">View all shared capacity</a>
            </p>
          ) : (
            <UsageSummary />
          )}
        </div>
      </details>
      <a
        className="feedback-link"
        onClick={() => {
          trackAnalytics("feedback_clicked");
          flushAnalytics();
        }}
        href={survey}
        target={survey.startsWith("https://") ? "_blank" : undefined}
        rel="noopener noreferrer"
      >
        <MessageSquare size={14} />
        Give feedback
      </a>
    </div>
  );
}

