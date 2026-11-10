"use client";
import { useEffect, useState } from "react";
import {
  registrationMessage,
  type RegistrationStatus,
} from "@/lib/registration-policy";
import { Button } from "./ui/button";
export function RegistrationOptions() {
  const [status, setStatus] = useState<RegistrationStatus | "loading">(
    "loading",
  );
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setStatus("loading");
    void fetch("/api/registration", {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((data) => {
        if (active)
          setStatus(
            ["available", "full", "unavailable"].includes(data.status)
              ? data.status
              : "unavailable",
          );
      })
      .catch(() => {
        if (active) setStatus("unavailable");
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  return (
    <div className="registration-options">
      <p className="small muted" role="status">
        {status === "loading"
          ? "Checking account availability…"
          : registrationMessage[status]}
      </p>
      <div className="start-auth-actions">
        <a className="button button-primary" href="/sign-in">
          Sign in
        </a>
        {status === "available" ? (
          <a className="button button-outline" href="/sign-up">
            Create an account
          </a>
        ) : (
          <Button variant="outline" disabled>
            {status === "full" ? "Accounts full" : "Create an account"}
          </Button>
        )}
      </div>
      {status === "unavailable" && (
        <Button variant="ghost" onClick={() => setAttempt(attempt + 1)}>
          Check again
        </Button>
      )}
    </div>
  );
}
