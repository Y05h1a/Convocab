import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  getUserList: vi.fn(),
  database: vi.fn(),
  collections: vi.fn(),
}));
vi.mock("@clerk/nextjs/server", () => ({
  auth: mocks.auth,
  clerkClient: async () => ({ users: { getUserList: mocks.getUserList } }),
}));
vi.mock("@/lib/db", () => ({
  database: mocks.database,
  collections: mocks.collections,
  publicDoc: (doc: Record<string, unknown>) => {
    const { _id, userId, ...value } = doc;
    return value;
  },
}));
import { GET, POST } from "../src/app/api/social/route";
let profiles: {
  findOne: ReturnType<typeof vi.fn>;
  updateOne: ReturnType<typeof vi.fn>;
  find: ReturnType<typeof vi.fn>;
};
let messages: {
  findOne: ReturnType<typeof vi.fn>;
  insertOne: ReturnType<typeof vi.fn>;
  find: ReturnType<typeof vi.fn>;
};
let words: {
  findOne: ReturnType<typeof vi.fn>;
  updateOne: ReturnType<typeof vi.fn>;
};
let banks: { findOne: ReturnType<typeof vi.fn> };
const messageId = "11111111-1111-4111-8111-111111111111";
const request = (body: object, origin = "https://convocab.test") =>
  new Request("https://convocab.test/api/social", {
    method: "POST",
    headers: { origin },
    body: JSON.stringify(body),
  });
beforeEach(() => {
  Object.assign(process.env, {
    LOCAL_PREVIEW: "false",
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "configured",
    CLERK_SECRET_KEY: "configured",
    MONGODB_URI: "configured",
    APP_URL: "https://convocab.test",
  });
  mocks.auth.mockResolvedValue({ userId: "a" });
  mocks.getUserList.mockResolvedValue({ data: [] });
  profiles = {
    findOne: vi.fn().mockResolvedValue({
      _id: "a",
      code: messageId,
      name: "A",
      contacts: ["b"],
    }),
    updateOne: vi.fn(),
    find: vi.fn().mockReturnValue({ toArray: async () => [] }),
  };
  messages = {
    findOne: vi.fn(),
    insertOne: vi.fn(),
    find: vi.fn().mockReturnValue({
      sort: () => ({ limit: () => ({ toArray: async () => [] }) }),
    }),
  };
  words = { findOne: vi.fn(), updateOne: vi.fn() };
  banks = { findOne: vi.fn() };
  mocks.database.mockResolvedValue({
    collection: (name: string) =>
      name === "socialProfiles"
        ? profiles
        : name === "socialMessages"
          ? messages
          : { findOneAndUpdate: async () => ({ count: 1 }) },
  });
  mocks.collections.mockResolvedValue({ words, banks });
});
it("requires authentication and rejects foreign origins", async () => {
  mocks.auth.mockResolvedValue({ userId: null });
  expect((await GET()).status).toBe(401);
  expect(
    (
      await POST(
        request({ action: "profile", name: "A" }, "https://other.test"),
      )
    ).status,
  ).toBe(403);
});
it("reads only conversations the current user participates in", async () => {
  expect((await GET()).status).toBe(200);
  expect(messages.find).toHaveBeenCalledWith({ participants: "a" });
});
it("rejects sending to unconnected users and empty messages", async () => {
  expect(
    (
      await POST(
        request({ action: "send", recipient: "stranger", text: "Hello" }),
      )
    ).status,
  ).toBe(403);
  expect(
    (await POST(request({ action: "send", recipient: "b", text: "  " })))
      .status,
  ).toBe(400);
  expect(messages.insertOne).not.toHaveBeenCalled();
});
it("cannot share another user's word", async () => {
  words.findOne.mockResolvedValue(null);
  expect(
    (
      await POST(
        request({
          action: "send",
          recipient: "b",
          text: "",
          wordId: "private",
        }),
      )
    ).status,
  ).toBe(404);
  expect(words.findOne).toHaveBeenCalledWith({ userId: "a", id: "private" });
});
it("shares a snapshot without private source information", async () => {
  words.findOne.mockResolvedValue({
    text: "茶",
    pinyin: "chá",
    meaning: "Tea",
    context: "Private transcript",
    lessonId: "secret",
  });
  expect(
    (
      await POST(
        request({
          action: "send",
          recipient: "b",
          text: "Try this",
          wordId: "tea",
        }),
      )
    ).status,
  ).toBe(200);
  expect(messages.insertOne.mock.calls[0][0].word).toEqual({
    text: "茶",
    pinyin: "chá",
    meaning: "Tea",
  });
});
it("cannot save from another conversation or into another user's bank", async () => {
  messages.findOne.mockResolvedValue(null);
  expect(
    (await POST(request({ action: "save", messageId, bankId: "bank" }))).status,
  ).toBe(404);
  expect(messages.findOne).toHaveBeenCalledWith({
    id: messageId,
    participants: "a",
  });
  messages.findOne.mockResolvedValue({
    word: { text: "茶", pinyin: "chá", meaning: "Tea" },
  });
  banks.findOne.mockResolvedValue(null);
  expect(
    (await POST(request({ action: "save", messageId, bankId: "bank" }))).status,
  ).toBe(404);
  expect(banks.findOne).toHaveBeenCalledWith({ userId: "a", id: "bank" });
  expect(words.updateOne).not.toHaveBeenCalled();
});

it("starts or reopens a chat by exact username, including users without a social profile", async () => {
  mocks.getUserList.mockResolvedValue({
    data: [{ id: "b", username: "Mei", emailAddresses: [] }],
  });
  const response = await POST(
    request({ action: "connect", identifier: " @Mei " }),
  );
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ contactId: "b" });
  expect(mocks.getUserList).toHaveBeenCalledWith({
    username: ["mei"],
    limit: 100,
  });
  expect(profiles.updateOne).toHaveBeenCalledWith(
    { _id: "b" },
    expect.objectContaining({ $addToSet: { contacts: "a" } }),
    { upsert: true },
  );
  expect(profiles.updateOne).toHaveBeenCalledWith(
    { _id: "a" },
    { $addToSet: { contacts: "b" } },
  );
});
it("finds only exact verified email addresses without returning the email", async () => {
  mocks.getUserList.mockResolvedValue({
    data: [
      {
        id: "b",
        username: "mei",
        emailAddresses: [
          {
            emailAddress: "Mei@Example.com",
            verification: { status: "verified" },
          },
        ],
      },
    ],
  });
  const response = await POST(
    request({ action: "connect", identifier: "MEI@example.com" }),
  );
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ contactId: "b" });
  expect(mocks.getUserList).toHaveBeenCalledWith({
    emailAddress: ["mei@example.com"],
    limit: 100,
  });
});
it("rejects missing, partial, unverified, and self matches", async () => {
  for (const user of [
    null,
    { id: "b", username: "meimei", emailAddresses: [] },
    { id: "a", username: "mei", emailAddresses: [] },
  ]) {
    mocks.getUserList.mockResolvedValue({ data: user ? [user] : [] });
    expect(
      (await POST(request({ action: "connect", identifier: "mei" }))).status,
    ).toBe(user?.id === "a" ? 400 : 404);
  }
  mocks.getUserList.mockResolvedValue({
    data: [
      {
        id: "b",
        emailAddresses: [
          {
            emailAddress: "mei@example.com",
            verification: { status: "unverified" },
          },
        ],
      },
    ],
  });
  expect(
    (await POST(request({ action: "connect", identifier: "mei@example.com" })))
      .status,
  ).toBe(404);
});
