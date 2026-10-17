import { afterEach, expect, it, vi } from "vitest";
import { api } from "../src/lib/api-client";

afterEach(() => vi.unstubAllGlobals());
const respond = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

it("posts an import and returns the JSON lesson", async () => {
  const fetchMock = respond(
    Response.json({ id: "lesson", captionProvider: "supadata" }),
  );
  const body = { url: "https://youtu.be/abcdefghijk" };
  expect(await api("youtube", body)).toEqual({
    id: "lesson",
    captionProvider: "supadata",
  });
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/youtube",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify(body),
      headers: {
        accept: "application/json",
        "content-type": "application/json",
      },
    }),
  );
});

it.each([502, 504, 530])(
  "explains an HTML gateway error (%i) without retrying the import",
  async (status) => {
    const fetchMock = respond(
      new Response("<!DOCTYPE html><html>private error details</html>", {
        status,
        headers: { "content-type": "text/html" },
      }),
    );
    const error = await api("youtube", {}).catch((error: Error) => error);
    if (!(error instanceof Error))
      throw new Error("Expected the import to fail");
    expect(error.message).toContain("Cloudflare tunnel");
    expect(error.message).toContain(`HTTP ${status} from /api/youtube`);
    expect(error.message).not.toContain("private error details");
    expect(error.message).not.toContain("Unexpected token");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  },
);

it("distinguishes a Next.js HTML server error", async () => {
  respond(
    new Response("<!DOCTYPE html>", {
      status: 500,
      headers: { "content-type": "text/html" },
    }),
  );
  await expect(api("youtube", {})).rejects.toThrow("development terminal");
});

it("explains an authentication redirect instead of parsing the sign-in page", async () => {
  const response = new Response("<!DOCTYPE html>", {
    headers: { "content-type": "text/html" },
  });
  Object.defineProperty(response, "redirected", { value: true });
  respond(response);
  await expect(api("youtube", {})).rejects.toThrow("sign in again");
});

it("handles malformed JSON even when the response claims to be JSON", async () => {
  respond(
    new Response("<!DOCTYPE html>", {
      headers: { "content-type": "application/json" },
    }),
  );
  await expect(api("youtube", {})).rejects.toThrow(
    "unexpected response instead of JSON",
  );
});

it("preserves actionable JSON errors from the app", async () => {
  respond(
    Response.json(
      { error: "No accessible Chinese captions were found." },
      { status: 422 },
    ),
  );
  await expect(api("youtube", {})).rejects.toThrow(
    "No accessible Chinese captions were found.",
  );
});

it("does not display object error payloads", async () => {
  respond(Response.json({ error: { internal: "details" } }, { status: 500 }));
  await expect(api("youtube", {})).rejects.toThrow("Request failed (HTTP 500)");
});
