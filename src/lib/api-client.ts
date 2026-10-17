/** Browser requests to Convocab; never expose an HTML error page as a JSON error. */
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
    const detail = `HTTP ${response.status} from /api/${path}`;
    if (response.redirected || response.status === 401)
      return new Error(
        `Your session may have expired. Refresh the page and sign in again. (${detail})`,
      );
    if ([502, 503, 504, 520, 521, 522, 523, 524, 530].includes(response.status))
      return new Error(
        `The server or tunnel could not complete the request. Check that Convocab and the Cloudflare tunnel are running, then refresh the app. (${detail})`,
      );
    if (response.status >= 500)
      return new Error(
        `Convocab returned a server error page. Check the development terminal for errors and restart the server if needed. (${detail})`,
      );
    return new Error(
      `Convocab returned an unexpected response instead of JSON. Refresh the page and check that you are using the current app URL. (${detail})`,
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
  if (!response.ok)
    throw new Error(
      typeof data?.error === "string"
        ? data.error
        : `Request failed (HTTP ${response.status}). Please try again.`,
    );
  return data;
}
