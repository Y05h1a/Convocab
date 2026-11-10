/** Browser requests to Convocab; never expose an HTML error page as a JSON error. */
import { trackAnalytics } from "./analytics-client";
class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
export async function api<T>(
  path: string,
  body?: unknown,
  method?: string,
): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method: method || (body ? "POST" : "GET"),
    headers: {
      accept: "application/json",
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const unexpectedResponse = () => {
    if (response.redirected || response.status === 401)
      return new ApiError("Session expired. Refresh and sign in again.", 401);
    if (response.status >= 500)
      return new ApiError(
        "Convocab is temporarily unavailable. Try again later.",
        response.status,
      );
    return new ApiError(
      "Unexpected response. Refresh and try again.",
      response.status,
    );
  };
  const contentType = response.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();
  if (contentType !== "application/json" && !contentType?.endsWith("+json"))
    throw unexpectedResponse();
  let data;
  try {
    data = await response.json();
  } catch {
    throw unexpectedResponse();
  }
  if (
    typeof window !== "undefined" &&
    (body || method) &&
    ["lookup", "lessons", "youtube", "custom-lessons", "word-usage"].includes(
      path.split(/[/?]/)[0],
    )
  )
    window.dispatchEvent(new Event("convocab-usage"));
  if (!response.ok) {
    trackAnalytics(
      response.status === 429 || response.status === 402
        ? "limit_reached"
        : "request_failed",
      path === "lookup"
        ? "lookup"
        : path === "youtube"
          ? "video"
          : path.startsWith("lessons")
            ? "upload"
            : "other",
    );
    throw new ApiError(
      typeof data?.error === "string"
        ? data.error
        : `Request failed (HTTP ${response.status}). Please try again.`,
      response.status,
    );
  }
  if (response.ok && path === "youtube" && body)
    trackAnalytics("video_imported");
  return data;
}
