import { handle, owner } from "@/lib/http";
import { readProgress } from "@/lib/account-preferences";
export const runtime = "nodejs";
export const GET = () =>
  handle(async () =>
    Response.json(await readProgress(await owner()), {
      headers: { "Cache-Control": "private, no-store" },
    }),
  );
