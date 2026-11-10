/** Public messages describe the user's action, never provider internals. */
export const serviceMessages = {
  storageFull:
    "Sorry, this demo has reached its shared storage capacity. New saves and uploads are paused for everyone.",
  storageBusy: "Your library is temporarily busy. Please try again shortly.",
  storageUnavailable:
    "Your library is temporarily unavailable. Please try again later.",
  uploadUnavailable:
    "Audio uploads are temporarily unavailable. Please try again later.",
  uploadBusy: "Audio uploads are busy. Please wait a moment and try again.",
  hostingLimit:
    "Sorry, this demo has reached its shared hosting allowance. Access is limited for everyone. Please try again later.",
  busy: "The demo is busy. Please wait a moment and try again.",
  unavailable: "Convocab is temporarily unavailable. Please try again later.",
  network: "Couldn't connect. Check your connection and try again.",
  timeout:
    "This is taking too long. Check whether it completed before trying again.",
};

export function infrastructureError(
  error: unknown,
): { status: number; message: string } | undefined {
  if (!(error instanceof Error)) return;
  const name = error.name;
  const detail = error.message;
  if (name.startsWith("Mongo")) {
    // Code 8000 also means other Atlas errors: require an explicit storage signal.
    if (
      /over your space quota|storage (?:space )?(?:quota|limit).*exceed|disk (?:space )?quota exceeded|no space left on device/i.test(
        detail,
      )
    )
      return { status: 507, message: serviceMessages.storageFull };
    if (
      /too many (?:open )?connections|connection.*limit|rate limit|too many requests/i.test(
        detail,
      ) ||
      name === "MongoWaitQueueTimeoutError"
    )
      return { status: 503, message: serviceMessages.storageBusy };
    return { status: 503, message: serviceMessages.storageUnavailable };
  }
  if (name === "TimeoutError" || name === "AbortError")
    return { status: 504, message: serviceMessages.timeout };
}

export function responseMessage(status: number, path: string) {
  if (status === 401) return "Session expired. Refresh and sign in again.";
  if (status === 402) return serviceMessages.hostingLimit;
  if (status === 429) return serviceMessages.busy;
  if (status === 507) return serviceMessages.storageFull;
  if (status === 413)
    return path === "backdrop"
      ? "Choose an image under 4 MB."
      : "This request is too large. Try a smaller selection or file.";
  if (status === 504 || status === 408) return serviceMessages.timeout;
  if (status >= 500) return serviceMessages.unavailable;
  return "This action couldn't be completed. Refresh and try again.";
}
