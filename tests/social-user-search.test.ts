import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  owner: vi.fn(),
  limited: vi.fn(),
  users: vi.fn(),
}));
vi.mock("@clerk/nextjs/server", () => ({
  clerkClient: async () => ({ users: { getUserList: mocks.users } }),
}));
vi.mock("@/lib/http", () => ({
  owner: mocks.owner,
  limited: mocks.limited,
  HttpError: class extends Error {
    constructor(
      public status: number,
      message: string,
    ) {
      super(message);
    }
  },
  handle: async (fn: () => Promise<Response>) => {
    try {
      return await fn();
    } catch (e: any) {
      return Response.json({ error: e.message }, { status: e.status || 500 });
    }
  },
}));
import { GET } from "../src/app/api/social/users/route";
const search = (query: string) =>
  GET(
    new Request(
      `https://convocab.test/api/social/users?q=${encodeURIComponent(query)}`,
    ),
  );
beforeEach(() => {
  vi.clearAllMocks();
  mocks.owner.mockResolvedValue("self");
  mocks.users.mockResolvedValue({ data: [] });
});
it("returns only public username matches, excludes self and unavailable accounts", async () => {
  mocks.users.mockResolvedValue({
    data: [
      {
        id: "1",
        username: "Mei",
        firstName: "Mei",
        lastName: "Chen",
        emailAddresses: ["private@example.com"],
      },
      { id: "2", username: "someMei", firstName: "Other" },
      { id: "self", username: "mei_self" },
      { id: "3", username: "unrelated", firstName: "Mei" },
      { id: "4", username: "mei_locked", locked: true },
      { id: "5", username: "mei_banned", banned: true },
    ],
  });
  const response = await search(" @MEI ");
  expect(await response.json()).toEqual([
    { username: "Mei", name: "Mei Chen" },
    { username: "someMei", name: "Other" },
  ]);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(mocks.limited).toHaveBeenCalledWith("self", "social-search", 120);
  expect(mocks.users).toHaveBeenCalledWith({
    query: "mei",
    limit: 100,
    orderBy: "+username",
  });
});
it("does not suggest accounts by email or short query and bounds results", async () => {
  for (const query of ["", "m", "mei@example.com"])
    expect(await (await search(query)).json()).toEqual([]);
  expect(mocks.users).not.toHaveBeenCalled();
  expect((await search("a".repeat(65))).status).toBe(400);
  mocks.users.mockResolvedValue({
    data: Array.from({ length: 20 }, (_, i) => ({
      id: String(i),
      username: `mei${i}`,
    })),
  });
  expect(await (await search("mei")).json()).toHaveLength(10);
});
it("requires sign-in before searching", async () => {
  mocks.owner.mockRejectedValue({ status: 401, message: "Sign in" });
  expect((await search("mei")).status).toBe(401);
  expect(mocks.users).not.toHaveBeenCalled();
});

