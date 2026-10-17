import { handle, owner, sameOrigin, jsonBody } from "@/lib/http";
import { readPreferences, updatePreferences } from "@/lib/account-preferences";
export const runtime = "nodejs";
export const GET = () =>
  handle(async () =>
    Response.json(await readPreferences(await owner()), {
      headers: { "Cache-Control": "private, no-store" },
    }),
  );
export const PATCH = (request: Request) =>
  handle(async () => {
    const userId = await owner();
    sameOrigin(request);
    return Response.json(
      await updatePreferences(userId, await jsonBody(request)),
    );
  });
