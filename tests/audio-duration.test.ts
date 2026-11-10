import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  metadata: vi.fn(),
  speech: vi.fn(),
  findOne: vi.fn(),
  findOneAndUpdate: vi.fn(),
  updateOne: vi.fn(),
  head: vi.fn(),
}));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/lib/db", () => ({
  collections: async () => ({ lessons: mocks }),
  publicLesson: (doc: unknown) => doc,
}));
vi.mock("music-metadata", () => ({ parseWebStream: mocks.metadata }));
vi.mock("@vercel/blob", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@vercel/blob")>()),
  head: mocks.head,
  get: async () => ({ statusCode: 200, stream: new ReadableStream() }),
}));
vi.mock("@/lib/providers", () => ({ speech: mocks.speech }));
import { POST } from "../src/app/api/[...path]/route";
import { createGuestToken, GUEST_COOKIE } from "../src/lib/guest-token";
const secret = "test-only-signing-secret-00000000000000";
beforeEach(() => {
  vi.resetAllMocks();
  mocks.head.mockResolvedValue({ size: 1000, contentType: "audio/mpeg" });
  for (const [key, value] of Object.entries({
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "test",
    CLERK_SECRET_KEY: "test",
    MONGODB_URI: "test",
    APP_URL: "https://convocab.test",
    MEDIA_SIGNING_SECRET: secret,
    CRON_SECRET: secret,
    BLOB_READ_WRITE_TOKEN: "test",
    ASSEMBLYAI_API_KEY: "test",
    LOCAL_PREVIEW: "",
  }))
    vi.stubEnv(key, value);
  mocks.findOne.mockResolvedValue({
    id: "audio",
    status: "uploading",
    uploadPath: "audio.mp3",
  });
  mocks.findOneAndUpdate.mockResolvedValue({
    id: "audio",
    status: "submitting",
  });
  mocks.speech.mockResolvedValue({ id: "provider-job" });
});
afterEach(() => vi.unstubAllEnvs());
it.each([
  { guest: false, size: 50 * 1024 * 1024, status: 200 },
  { guest: false, size: 50 * 1024 * 1024 + 1, status: 400 },
  { guest: true, size: 10 * 1024 * 1024, status: 200 },
  { guest: true, size: 10 * 1024 * 1024 + 1, status: 400 },
])(
  "checks stored file size before transcription: $guest / $size",
  async ({ guest, size, status }) => {
    mocks.auth.mockResolvedValue({ userId: guest ? null : "user-a" });
    mocks.head.mockResolvedValue({ size, contentType: "audio/mpeg" });
    mocks.metadata.mockResolvedValue({ format: { duration: 60 } });
    const response = await POST(
      new Request("https://convocab.test/api/lessons/audio/start", {
        method: "POST",
        headers: {
          origin: "https://convocab.test",
          "content-type": "application/json",
          cookie: `${GUEST_COOKIE}=${createGuestToken(secret)}`,
        },
        body: "{}",
      }),
      { params: Promise.resolve({ path: ["lessons", "audio", "start"] }) },
    );
    expect(response.status).toBe(status);
    expect(mocks.speech).toHaveBeenCalledTimes(status === 200 ? 1 : 0);
    if (status === 400) {
      expect(mocks.metadata).not.toHaveBeenCalled();
      expect(await response.text()).toContain(guest ? "10 MB" : "50 MB");
    }
  },
);
it.each([
  { guest: false, seconds: 900, status: 200 },
  { guest: false, seconds: 900.1, status: 400 },
  { guest: true, seconds: 300, status: 200 },
  { guest: true, seconds: 300.1, status: 400 },
])(
  "checks actual decoded duration before billing: $guest / $seconds",
  async ({ guest, seconds, status }) => {
    mocks.auth.mockResolvedValue({ userId: guest ? null : "user-a" });
    mocks.metadata.mockResolvedValue({ format: { duration: seconds } });
    const response = await POST(
      new Request("https://convocab.test/api/lessons/audio/start", {
        method: "POST",
        headers: {
          origin: "https://convocab.test",
          "content-type": "application/json",
          cookie: `${GUEST_COOKIE}=${createGuestToken(secret)}`,
        },
        body: JSON.stringify({ duration: 1 }), // A dishonest browser cannot bypass metadata validation.
      }),
      { params: Promise.resolve({ path: ["lessons", "audio", "start"] }) },
    );
    expect(response.status).toBe(status);
    expect(mocks.speech).toHaveBeenCalledTimes(status === 200 ? 1 : 0);
    if (status === 400)
      expect(await response.text()).toContain(
        guest ? "5 minutes" : "15 minutes",
      );
  },
);
