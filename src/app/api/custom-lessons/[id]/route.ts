import { handle } from "@/lib/http";
import { learningOwner } from "@/lib/guest";
import { getCustomLesson } from "@/lib/custom-lessons";
export const runtime = "nodejs";
export const GET = (
  _request: Request,
  context: { params: Promise<{ id: string }> },
) =>
  handle(async () => {
    const userId = await learningOwner(_request);
    const { id } = await context.params;
    return Response.json(await getCustomLesson(userId, id), {
      headers: { "Cache-Control": "private, no-store" },
    });
  });
