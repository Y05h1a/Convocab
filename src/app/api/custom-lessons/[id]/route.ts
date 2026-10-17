import { handle, owner } from "@/lib/http";
import { getCustomLesson } from "@/lib/custom-lessons";
export const runtime = "nodejs";
export const GET = (
  _request: Request,
  context: { params: Promise<{ id: string }> },
) =>
  handle(async () => {
    const userId = await owner();
    const { id } = await context.params;
    return Response.json(await getCustomLesson(userId, id), {
      headers: { "Cache-Control": "private, no-store" },
    });
  });
