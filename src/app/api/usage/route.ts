import { handle, usageStatus } from "@/lib/http";
import { learningOwner } from "@/lib/guest";
export const dynamic = "force-dynamic";
export const GET = (request: Request) =>
  handle(async () =>
    Response.json(await usageStatus(await learningOwner(request)), {
      headers: { "Cache-Control": "private, no-store" },
    }),
  );
