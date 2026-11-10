"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { createPortal } from "react-dom";
import { ChartNoAxesColumn, ChevronRight } from "lucide-react";
import { Dialog } from "./ui/dialog";
import {
  analyticsChoice,
  beginAnalyticsPage,
  chooseAnalytics,
  endAnalyticsPage,
  flushAnalytics,
  trackAnalytics,
} from "@/lib/analytics-client";

export function Analytics({
  initialChoice = null,
}: {
  initialChoice?: "allow" | "deny" | null;
}) {
  const pathname = usePathname();
  const [choice, setChoice] = useState<"allow" | "deny" | null>(initialChoice);
  const [open, setOpen] = useState(initialChoice === null);
  const [learnOpen, setLearnOpen] = useState(false);
  const [slots, setSlots] = useState<Element[]>([]);
  useEffect(() => {
    if (pathname !== "/learn") {
      setSlots([]);
      return;
    }
    const update = () => {
      const found = [...document.querySelectorAll("[data-analytics-slot]")];
      setSlots((old) =>
        old.length === found.length && old.every((el, i) => el === found[i])
          ? old
          : found,
      );
    };
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [pathname]);
  useEffect(() => {
    const saved = analyticsChoice();
    setChoice(saved);
    setOpen(!saved);
    function sync() {
      setChoice(analyticsChoice());
    }
    window.addEventListener("storage", sync);
    window.addEventListener("convocab-analytics-choice", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("convocab-analytics-choice", sync);
    };
  }, []);
  useEffect(() => {
    if (!["/", "/learn", "/feedback"].includes(pathname)) return;
    // Deferring a tick prevents React development effect replay from duplicating views.
    let started = false,
      clicked = false,
      scrolled = false;
    let visibleSince = performance.now();
    function resetTime() {
      visibleSince =
        document.visibilityState === "visible" && analyticsChoice() === "allow"
          ? performance.now()
          : 0;
    }
    const start = setTimeout(() => {
      beginAnalyticsPage(pathname);
      started = true;
      resetTime();
    }, 0);
    function visibleTime() {
      if (!started) return;
      const now = performance.now();
      const seconds = Math.min(30, Math.floor((now - visibleSince) / 1000));
      if (visibleSince && seconds > 0)
        trackAnalytics("visible_time", undefined, seconds);
      visibleSince =
        document.visibilityState === "visible" && analyticsChoice() === "allow"
          ? now
          : 0;
    }
    const tick = setInterval(visibleTime, 15000);
    function click(event: MouseEvent) {
      if (analyticsChoice() !== "allow") return;
      if ((event.target as Element)?.closest?.("[data-analytics-ignore]"))
        return;
      if (!clicked) {
        trackAnalytics("interaction", "click");
        clicked = true;
      }
    }
    function scroll() {
      if (analyticsChoice() === "allow" && !scrolled && window.scrollY > 100) {
        trackAnalytics("interaction", "scroll");
        scrolled = true;
      }
    }
    function hide() {
      visibleTime();
      flushAnalytics();
    }
    function play(event: Event) {
      if ((event.target as Element).tagName === "AUDIO")
        trackAnalytics("playback_started");
    }
    window.addEventListener("click", click);
    window.addEventListener("scroll", scroll, { passive: true });
    document.addEventListener("play", play, true);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", hide);
    window.addEventListener("convocab-analytics-choice", resetTime);
    return () => {
      clearTimeout(start);
      clearInterval(tick);
      if (started) {
        visibleTime();
        endAnalyticsPage();
      }
      window.removeEventListener("click", click);
      window.removeEventListener("scroll", scroll);
      document.removeEventListener("play", play, true);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("convocab-analytics-choice", resetTime);
    };
  }, [pathname]);
  if (!["/", "/learn", "/feedback"].includes(pathname)) return null;
  const panel = (
    <div
      className="analytics-choice-panel"
      aria-label="Usage analytics settings"
      data-analytics-ignore
    >
      <strong>Help improve Convocab?</strong>
      <p>
        Allow a random browser ID to count returning visitors and feature use
        for 90 days. No recording, lesson text, filenames or emails. Without
        permission, we count unlinked page views only.
      </p>
      <div>
        <button
          onClick={() => {
            chooseAnalytics("allow");
            setChoice(analyticsChoice());
            setOpen(false);
            setLearnOpen(false);
          }}
        >
          Allow usage analytics
        </button>
        <button
          onClick={() => {
            chooseAnalytics("deny");
            setChoice("deny");
            setOpen(false);
            setLearnOpen(false);
          }}
        >
          No thanks
        </button>
      </div>
      {choice === "allow" && (
        <small>
          Turning this off removes this browser's ID. Previously collected
          events remain until expiry.
        </small>
      )}
    </div>
  );
  if (pathname === "/learn")
    return (
      <>
        {slots.map((slot, index) =>
          createPortal(
            <button
              className="help-button analytics-help-button"
              data-analytics-ignore
              onClick={() => setLearnOpen(true)}
              aria-label={`Usage analytics: ${choice === "allow" ? "Allowed" : choice === "deny" ? "Declined" : "Choose"}`}
            >
              <ChartNoAxesColumn size={17} />
              <span>
                Usage analytics
                <small>
                  {choice === "allow"
                    ? "Allowed"
                    : choice === "deny"
                      ? "Declined"
                      : "Your choice"}
                </small>
              </span>
              <ChevronRight size={15} />
            </button>,
            slot,
            String(index),
          ),
        )}
        <Dialog
          open={learnOpen}
          onOpenChange={setLearnOpen}
          title="Usage analytics"
          className="analytics-dialog"
        >
          {panel}
        </Dialog>
      </>
    );
  return (
    <aside
      className="analytics-choice"
      data-page={pathname}
      data-analytics-ignore
    >
      {open ? (
        panel
      ) : (
        <button className="analytics-settings" onClick={() => setOpen(true)}>
          Usage analytics · {choice === "allow" ? "Allowed" : "Declined"}
        </button>
      )}
    </aside>
  );
}
