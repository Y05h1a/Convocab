import { beforeEach, expect, it, vi } from "vitest";
import { Query } from "mingo";
import {
  matchesSocialWord,
  normalizePinyin,
  relationId,
} from "../src/lib/social";
const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  getUserList: vi.fn(),
  database: vi.fn(),
  collections: vi.fn(),
}));
vi.mock("@clerk/nextjs/server", () => ({
  auth: mocks.auth,
  clerkClient: async () => ({
    users: {
      getUserList: mocks.getUserList,
      getUser: async (id: string) => ({ id, username: id }),
    },
  }),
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
type Doc = Record<string, any>;
let docs: Record<string, Doc[]>;
function collection(name: string) {
  const rows = (docs[name] ||= []);
  const matches = (filter: Doc) => (row: Doc) => new Query(filter).test(row);
  return {
    findOne: async (filter: Doc) => rows.find(matches(filter)) || null,
    find: (filter: Doc) => {
      let found = rows.filter(matches(filter));
      const cursor = {
        sort: () => cursor,
        limit: (limit: number) => {
          found = found.slice(0, limit);
          return cursor;
        },
        toArray: async () => structuredClone(found),
      };
      return cursor;
    },
    insertOne: async (doc: Doc) => {
      rows.push(structuredClone(doc));
    },
    updateOne: async (
      filter: Doc,
      update: Doc,
      options?: { upsert?: boolean },
    ) => {
      let doc = rows.find(matches(filter));
      const existing = !!doc;
      if (!doc && !options?.upsert) return { matchedCount: 0 };
      if (!doc) {
        doc = { ...filter, ...structuredClone(update.$setOnInsert || {}) };
        rows.push(doc!);
      }
      for (const [key, value] of Object.entries(update.$set || {})) {
        const path = key.split(".");
        let target: Doc = doc!;
        for (const part of path.slice(0, -1)) target = target[part] ||= {};
        target[path.at(-1)!] = structuredClone(value);
      }
      return { matchedCount: existing ? 1 : 0 };
    },
    findOneAndUpdate: async () => ({ count: 1 }),
  };
}
const request = (body: object, origin = "https://convocab.test") =>
  new Request("https://convocab.test/api/social", {
    method: "POST",
    headers: { origin },
    body: JSON.stringify(body),
  });
const post = (body: object) => POST(request(body));
const as = (id: string | null) => mocks.auth.mockResolvedValue({ userId: id });
const connect = (kind = "chat") =>
  post({ action: "connect", identifier: "@Mei", kind });
const respond = (accept = true, kind = "chat") =>
  post({ action: "respond", requestId: relationId("a", "b"), kind, accept });
const send = (extra: Doc = {}) =>
  post({ action: "send", recipient: "b", text: "Hello", ...extra });
function accepted() {
  docs.socialRelations.push({
    _id: relationId("a", "b"),
    participants: ["a", "b"],
    chat: { from: "a", status: "accepted" },
  });
}
beforeEach(() => {
  Object.assign(process.env, {
    LOCAL_PREVIEW: "false",
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "configured",
    CLERK_SECRET_KEY: "configured",
    MONGODB_URI: "configured",
    APP_URL: "https://convocab.test",
  });
  as("a");
  docs = {
    socialProfiles: [
      { _id: "a", name: "A", contacts: ["b"] },
      { _id: "b", name: "Mei", contacts: ["a"] },
    ],
    socialRelations: [],
    socialMessages: [],
    words: [
      {
        _id: "tea",
        id: "tea",
        userId: "a",
        text: "茶",
        pinyin: "chá",
        meaning: "Tea",
        context: "Private transcript",
        lessonId: "secret",
      },
    ],
    banks: [{ _id: "bank", id: "bank", userId: "a" }],
  };
  mocks.getUserList.mockResolvedValue({
    data: [
      {
        id: "b",
        username: "Mei",
        emailAddresses: [
          {
            emailAddress: "Mei@Example.com",
            verification: { status: "verified" },
          },
        ],
      },
    ],
  });
  mocks.database.mockResolvedValue({ collection });
  mocks.collections.mockResolvedValue({
    words: collection("words"),
    banks: collection("banks"),
  });
});
it("requires authentication and rejects foreign origins", async () => {
  as(null);
  expect((await GET()).status).toBe(401);
  expect(
    (
      await POST(
        request({ action: "connect", identifier: "mei" }, "https://other.test"),
      )
    ).status,
  ).toBe(403);
});
it("requires explicit consent even for legacy contacts", async () => {
  expect((await send()).status).toBe(403);
});
it("creates one pending request, not a chat; repeated and crossed requests do not accept it", async () => {
  expect((await connect()).status).toBe(200);
  await connect();
  expect(docs.socialRelations).toHaveLength(1);
  expect((await send()).status).toBe(403);
  as("b");
  mocks.getUserList.mockResolvedValue({ data: [{ id: "a", username: "A" }] });
  await post({ action: "connect", identifier: "a", kind: "chat" });
  expect(docs.socialRelations[0].chat).toEqual({
    from: "a",
    status: "pending",
  });
});
it("only the recipient can accept, then both users can message", async () => {
  await connect();
  expect((await respond()).status).toBe(404);
  as("outsider");
  expect((await respond()).status).toBe(404);
  as("b");
  expect((await respond()).status).toBe(200);
  expect((await respond()).status).toBe(404);
  expect(
    (await post({ action: "send", recipient: "a", text: "Hello back" })).status,
  ).toBe(200);
  as("a");
  expect((await send()).status).toBe(200);
});
it("decline blocks sending and duplicate requests cannot reset consent", async () => {
  await connect();
  as("b");
  expect((await respond(false)).status).toBe(200);
  as("a");
  await connect();
  expect(docs.socialRelations[0].chat.status).toBe("declined");
  expect((await send()).status).toBe(403);
});
it("friend consent is separate from chat consent and friends appear for both users", async () => {
  await connect("friend");
  as("b");
  expect((await respond(true, "friend")).status).toBe(200);
  for (const user of ["a", "b"]) {
    as(user);
    const state = await (await GET()).json();
    expect(state.friends).toHaveLength(1);
    expect(state.contacts).toEqual([]);
  }
  as("a");
  expect((await send()).status).toBe(403);
});
it("isolates requests, friends, and message history by participant", async () => {
  await connect();
  as("outsider");
  const state = await (await GET()).json();
  expect(state.requests).toEqual([]);
  expect(state.messages).toEqual([]);
  as("b");
  expect((await (await GET()).json()).requests[0].from).toBe("a");
});
it("supports exact username and verified email, without returning the email", async () => {
  await connect();
  expect(mocks.getUserList).toHaveBeenCalledWith({
    username: ["mei"],
    limit: 100,
  });
  const response = await post({
    action: "connect",
    identifier: " MEI@example.com ",
  });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ contactId: "b", status: "pending" });
  expect(mocks.getUserList).toHaveBeenCalledWith({
    emailAddress: ["mei@example.com"],
    limit: 100,
  });
});
it("opens an empty chat directly only for accepted friends", async () => {
  const open = () => post({ action: "open-chat", recipient: "b" });
  expect((await open()).status).toBe(403);
  await connect("friend");
  expect((await open()).status).toBe(403);
  as("b");
  await respond(true, "friend");
  as("outsider");
  expect((await open()).status).toBe(403);
  as("a");
  expect((await open()).status).toBe(200);
  expect((await open()).status).toBe(200);
  const state = await (await GET()).json();
  expect(state.contacts.map((peer: { id: string }) => peer.id)).toEqual(["b"]);
  expect(state.messages).toEqual([]);
  expect((await send()).status).toBe(200);
  as("b");
  expect(
    (await post({ action: "send", recipient: "a", text: "Hi" })).status,
  ).toBe(200);
});
it("rejects missing, partial, unverified, and self matches", async () => {
  for (const user of [
    null,
    { id: "b", username: "meimei" },
    { id: "a", username: "mei" },
  ]) {
    mocks.getUserList.mockResolvedValue({ data: user ? [user] : [] });
    expect((await connect()).status).toBe(user?.id === "a" ? 400 : 404);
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
    (await post({ action: "connect", identifier: "mei@example.com" })).status,
  ).toBe(404);
});
it("sends word snapshots without private context and rejects foreign words", async () => {
  accepted();
  expect((await send({ wordId: "tea" })).status).toBe(200);
  expect(docs.socialMessages[0].word).toEqual({
    text: "茶",
    pinyin: "chá",
    meaning: "Tea",
  });
  expect((await send({ wordId: "private" })).status).toBe(404);
});
it("constructs vocabulary text on the server from owned words and approved fillers", async () => {
  accepted();
  expect(
    (
      await send({
        mode: "vocabulary",
        text: "",
        tokens: [
          { kind: "word", id: "tea" },
          { kind: "filler", id: "newline" },
          { kind: "word", id: "tea" },
          { kind: "filler", id: "question" },
        ],
      })
    ).status,
  ).toBe(200);
  expect(docs.socialMessages[0]).toMatchObject({
    text: "茶\n茶？",
    mode: "vocabulary",
  });
});
it("rejects forged vocabulary text, foreign or deleted words, unknown fillers, and filler-only messages", async () => {
  accepted();
  for (const payload of [
    { text: "Injected text", tokens: [{ kind: "word", id: "tea" }] },
    { tokens: [{ kind: "word", id: "missing" }] },
    {
      tokens: [
        { kind: "word", id: "tea" },
        { kind: "filler", id: "arbitrary text" },
      ],
    },
    { tokens: [{ kind: "filler", id: "i" }] },
  ])
    expect(
      (await send({ mode: "vocabulary", text: "", ...payload })).status,
    ).toBe(400);
  expect(docs.socialMessages).toEqual([]);
});
it("cannot save another conversation's word or into another user's bank", async () => {
  const id = "11111111-1111-4111-8111-111111111111";
  docs.socialMessages.push({
    id,
    participants: ["b", "c"],
    word: { text: "茶", pinyin: "chá", meaning: "Tea" },
  });
  expect(
    (await post({ action: "save", messageId: id, bankId: "bank" })).status,
  ).toBe(404);
  docs.socialMessages[0].participants = ["a", "b"];
  expect(
    (await post({ action: "save", messageId: id, bankId: "foreign" })).status,
  ).toBe(404);
});

it("searches English and pinyin regardless of tones or syllable spacing", () => {
  const word = { meaning: "Oolong tea", pinyin: "wū lóng chá" };
  for (const query of [
    "tea",
    "OOLONG",
    "wu long cha",
    "wulongcha",
    "wu1 long2 cha2",
  ])
    expect(matchesSocialWord(word, query)).toBe(true);
  expect(matchesSocialWord(word, "coffee")).toBe(false);
  expect(normalizePinyin("lǜ")).toBe(normalizePinyin("lv4"));
  expect(normalizePinyin("nǚ")).toBe(normalizePinyin("nu:3"));
});
it("returns saved account names alongside usernames and omits legacy shared-word messages", async () => {
  await GET();
  docs.preferences = [{ _id: "a", name: "Alice Chen" }];
  docs.socialMessages = [
    {
      id: "legacy",
      participants: ["a", "b"],
      text: "Old",
      word: { text: "茶" },
    },
  ];
  const response = await GET();
  const state = await response.json();
  expect(state.me.name).toBe("Alice Chen");
  expect(state.me.username).toBe("a");
  expect(state.messages).toEqual([]);
});

