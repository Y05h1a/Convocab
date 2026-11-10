import type { AnalyticsEvent } from "./analytics-schema";
type Choice = "allow" | "deny";
const choiceKey = "convocab-analytics-choice";
const visitorKey = "convocab-analytics-visitor";
const sessionKey = "convocab-analytics-session";
let enabled = false;
let page: AnalyticsEvent["page"] | null = null;
let pageEventId = "";
let queue: AnalyticsEvent[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
export function analyticsChoice(): Choice | null {
  try {
    const choice = localStorage.getItem(choiceKey);
    return choice === "allow" || choice === "deny" ? choice : null;
  } catch {
    return null;
  }
}
function identity(name: AnalyticsEvent["name"] = "page_view") {
  if (analyticsChoice() !== "allow") return null;
  try {
    if (localStorage.getItem("convocab-analytics-exclude") === "true")
      return null;
    const now = Date.now();
    let visitor = JSON.parse(localStorage.getItem(visitorKey) || "null");
    if (!visitor || visitor.until < now) {
      visitor = { id: crypto.randomUUID(), until: now + 90 * 86400000 };
      localStorage.setItem(visitorKey, JSON.stringify(visitor));
    }
    let session = JSON.parse(sessionStorage.getItem(sessionKey) || "null");
    if (!session || now - session.last > 30 * 60000)
      session = { id: crypto.randomUUID() };
    let step = session.funnelStep ?? 0;
    if (name === "page_view") {
      step = Math.max(step, page === "/learn" ? 2 : 1);
    } else if (name === "workspace_view" && step === 1) step = 2;
    else if (name === "translation_received" && step === 2) step = 3;
    else if (name === "phrase_saved" && step === 3) step = 4;
    else if (name === "review_answered" && step === 4) step = 5;
    sessionStorage.setItem(
      sessionKey,
      JSON.stringify({ ...session, funnelStep: step, last: now }),
    );
    return {
      visitorId: visitor.id as string,
      sessionId: session.id as string,
      ...(step ? { funnelStep: step } : {}),
    };
  } catch {
    return null;
  }
}
export function flushAnalytics() {
  clearTimeout(timer);
  timer = undefined;
  try {
    if (localStorage.getItem("convocab-analytics-exclude") === "true") {
      queue = [];
      return;
    }
  } catch {
    /* Unlinked views still work. */
  }
  if (analyticsChoice() !== "allow")
    queue = queue.filter((event) => !event.visitorId);
  if (!queue.length) return;
  const events = queue.splice(0, 20);
  // Fire-and-forget; never awaited by navigation, playback or provider requests.
  void fetch("/api/analytics", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ events }),
    keepalive: true,
    credentials: "same-origin",
  }).catch(() => undefined);
  if (queue.length) timer = setTimeout(flushAnalytics, 1000);
}
function enqueue(event: AnalyticsEvent) {
  if (queue.length < 100) queue.push(event);
  if (!timer) timer = setTimeout(flushAnalytics, 2000);
}
export function trackAnalytics(
  name: AnalyticsEvent["name"],
  detail?: AnalyticsEvent["detail"],
  seconds?: number,
  metadata?: Pick<
    AnalyticsEvent,
    "source" | "selectionLength" | "latency" | "delivery" | "failure"
  >,
) {
  if (!enabled || !page) return;
  const ids = identity(name);
  if (!ids) return;
  enqueue({
    eventId: crypto.randomUUID(),
    name,
    page,
    ...ids,
    ...(detail ? { detail } : {}),
    ...(seconds ? { seconds } : {}),
    ...metadata,
  });
}
export function beginAnalyticsPage(pathname: string) {
  enabled = true;
  try {
    if (localStorage.getItem("convocab-analytics-exclude") === "true") {
      page = null;
      return;
    }
  } catch {
    /* Still permit unlinked views. */
  }
  page = ["/", "/learn", "/feedback"].includes(pathname)
    ? (pathname as AnalyticsEvent["page"])
    : null;
  if (!page) return;
  pageEventId = crypto.randomUUID();
  enqueue({ eventId: pageEventId, name: "page_view", page, ...identity() });
  flushAnalytics();
}
export function endAnalyticsPage() {
  flushAnalytics();
  page = null;
}
export function chooseAnalytics(choice: Choice) {
  try {
    localStorage.setItem(choiceKey, choice);
    // Preference only, never a visitor ID: lets the server render the correct
    // prompt immediately instead of shifting it into view after hydration.
    if (typeof document !== "undefined")
      document.cookie = `convocab-analytics-consent=${choice}; Path=/; Max-Age=7776000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    if (choice === "deny") {
      localStorage.removeItem(visitorKey);
      sessionStorage.removeItem(sessionKey);
      queue = [];
      clearTimeout(timer);
      timer = undefined;
    } else if (page) {
      // Upgrade this page view only, without double-counting or linking earlier pages.
      const ids = identity();
      if (ids) {
        enqueue({ eventId: pageEventId, name: "page_view", page, ...ids });
        flushAnalytics();
      }
    }
  } catch {
    /* No persistent storage: remain in unlinked page-view mode. */
  }
  window.dispatchEvent(new Event("convocab-analytics-choice"));
}
