import { handle, owner, sameOrigin, jsonBody } from "@/lib/http";
import { generateWordUsage } from "@/lib/word-usage";
export const runtime = "nodejs";
export const maxDuration = 60;
export const POST = (request: Request) =>
  handle(async () => {
    const userId = await owner();
    sameOrigin(request);
    return Response.json(
      await generateWordUsage(userId, await jsonBody(request)),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  });
