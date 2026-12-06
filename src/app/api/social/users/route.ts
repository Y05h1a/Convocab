import { clerkClient } from "@clerk/nextjs/server";
import { handle, owner, limited, HttpError } from "@/lib/http";

export const runtime = "nodejs";

export const GET = (request: Request) =>
  handle(async () => {
    const userId = await owner();
    const query = (new URL(request.url).searchParams.get("q") || "")
      .trim()
      .replace(/^@/, "")
      .toLowerCase();
    if (query.length > 64)
      throw new HttpError(400, "Username search is too long.");
    const headers = { "Cache-Control": "private, no-store" };
    if (query.length < 2 || query.includes("@"))
      return Response.json([], { headers });
    await limited(userId, "social-search", 120);
    const result = await (
      await clerkClient()
    ).users.getUserList({ query, limit: 100, orderBy: "+username" });
    // Clerk's query also searches private fields; only username matches may be returned.
    const users = result.data
      .filter(
        (user) =>
          user.id !== userId &&
          !user.banned &&
          !user.locked &&
          user.username?.toLowerCase().includes(query),
      )
      .sort(
        (a, b) =>
          Number(!a.username!.toLowerCase().startsWith(query)) -
            Number(!b.username!.toLowerCase().startsWith(query)) ||
          a.username!.localeCompare(b.username!),
      )
      .slice(0, 10)
      .map((user) => ({
        username: user.username!,
        name:
          [user.firstName, user.lastName].filter(Boolean).join(" ") ||
          user.username!,
      }));
    return Response.json(users, { headers });
  });

