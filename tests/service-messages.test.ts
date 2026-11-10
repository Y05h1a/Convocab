import { expect, it, vi } from "vitest";
import { MongoServerError } from "mongodb";
import { accountLocalization } from "../src/lib/account-messages";
import { registrationMessage } from "../src/lib/registration-policy";
import {
  BlobStoreSuspendedError,
  BlobServiceRateLimited,
  BlobFileTooLargeError,
} from "@vercel/blob";
import { handle } from "../src/lib/http";
import { blobErrorMessage } from "../src/lib/blob-errors";
import { serviceMessages } from "../src/lib/service-messages";
import { providerError } from "../src/lib/provider-errors";
import { api } from "../src/lib/api-client";
it("recognizes storage exhaustion without exposing the database payload", async () => {
  const response = await handle(async () => {
    throw new MongoServerError({
      code: 8000,
      message: "you are over your space quota, private-host",
    });
  });
  expect(response.status).toBe(507);
  expect(await response.json()).toEqual({ error: serviceMessages.storageFull });
});
it("does not mislabel other Atlas 8000 errors as full storage", async () => {
  const response = await handle(async () => {
    throw new MongoServerError({
      code: 8000,
      message: "bad auth private-host",
    });
  });
  expect(response.status).toBe(503);
  expect((await response.json()).error).toBe(
    serviceMessages.storageUnavailable,
  );
});
it("distinguishes database connection pressure", async () => {
  const response = await handle(async () => {
    throw new MongoServerError({ message: "too many open connections" });
  });
  expect((await response.json()).error).toBe(serviceMessages.storageBusy);
});
it("hides Blob internals and does not infer a storage quota from suspension", () => {
  expect(blobErrorMessage(new BlobStoreSuspendedError())).toBe(
    serviceMessages.uploadUnavailable,
  );
  expect(blobErrorMessage(new BlobServiceRateLimited())).toBe(
    serviceMessages.uploadBusy,
  );
  expect(
    blobErrorMessage(new BlobFileTooLargeError("private size"), true),
  ).toContain("10 MB");
  expect(blobErrorMessage(new BlobFileTooLargeError("private size"))).toContain(
    "50 MB",
  );
});
it.each(["Translation", "Lesson creation", "Vocabulary suggestions"])(
  "names the correct Gemini interaction: %s",
  async (feature) => {
    await expect(
      providerError(Response.json({}, { status: 402 }), "Gemini", feature),
    ).rejects.toThrow(`${feature} is paused`);
  },
);
it.each([
  [402, "hosting allowance"],
  [429, "demo is busy"],
  [413, "too large"],
  [504, "taking too long"],
  [507, "storage capacity"],
] as const)(
  "handles platform HTML errors without leaking internals: %s",
  async (status, expected) => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response("private platform payload", { status }),
        ),
    );
    await expect(api("lookup", {})).rejects.toThrow(expected);
    vi.unstubAllGlobals();
  },
);
it("turns network failures into a connection message without retrying a mutation", async () => {
  const fetcher = vi.fn().mockRejectedValue(new TypeError("private url"));
  vi.stubGlobal("fetch", fetcher);
  await expect(api("guest-import", {})).rejects.toThrow(
    serviceMessages.network,
  );
  expect(fetcher).toHaveBeenCalledOnce();
  vi.unstubAllGlobals();
});

it("covers account capacity, verification delivery and sign-in pressure without implementation language", () => {
  const messages = accountLocalization.unstable__errors;
  expect(messages.user_quota_exceeded).toBe(registrationMessage.full);
  expect(messages.dev_daily_email_recipient_limit_exceeded).toContain(
    "midnight UTC",
  );
  expect(messages.dev_monthly_email_limit_exceeded).toContain(
    "monthly verification email",
  );
  expect(messages.dev_monthly_sms_limit_exceeded).toContain(
    "text-message allowance",
  );
  expect(messages.signup_rate_limit_exceeded).toContain("Account creation");
  expect(messages.too_many_requests).toContain("Sign-in");
  for (const message of Object.values(messages)) {
    expect(message).not.toMatch(/Clerk|instance|API|quota|implementation/);
  }
});
