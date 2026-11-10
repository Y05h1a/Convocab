import { handle, sameOrigin, jsonBody } from "@/lib/http";
import { learningOwner } from "@/lib/guest";
import { createCustomLesson, listCustomLessons } from "@/lib/custom-lessons";
export const runtime = "nodejs";
export const maxDuration = 60;
export const GET = (request: Request) =>
  handle(async () =>
    Response.json(
      await listCustomLessons(
        await learningOwner(request),
        new URL(request.url).searchParams.get("before"),
      ),
      { headers: { "Cache-Control": "private, no-store" } },
    ),
  );
export const POST = (request: Request) =>
  handle(async () => {
    const userId = await learningOwner(request);
    sameOrigin(request);
    const lesson = await createCustomLesson(userId, await jsonBody(request));
    return Response.json(lesson, {
      status: lesson.status === "generating" ? 202 : 200,
    });
  });
