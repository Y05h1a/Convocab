import { handle, sameOrigin, jsonBody } from "@/lib/http";
import { learningOwner } from "@/lib/guest";
import { checkLessonTranslations } from "@/lib/translation-check-provider";
export const runtime = "nodejs";
export const maxDuration = 60;
export const POST = (
  request: Request,
  context: { params: Promise<{ id: string }> },
) =>
  handle(async () => {
    sameOrigin(request);
    const userId = await learningOwner(request);
    const { id } = await context.params;
    return Response.json(
      await checkLessonTranslations(userId, id, await jsonBody(request)),
      {
        headers: { "Cache-Control": "private, no-store" },
      },
    );
  });
