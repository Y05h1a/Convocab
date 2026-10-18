import { handle, sameOrigin, HttpError, limited } from "@/lib/http";
import { features } from "@/lib/config";
import {
  createGuestToken,
  guestFromRequest,
  GUEST_COOKIE,
  readGuestToken,
} from "@/lib/guest-token";
import { guestExpiry } from "@/lib/guest-limits";
export const POST = (request: Request) =>
  handle(async () => {
    sameOrigin(request);
    if (!features().guest)
      throw new HttpError(
        503,
        "Guest imports are not enabled on this installation yet. Sign in to import, or explore the sample transcript.",
      );
    const existing = guestFromRequest(request);
    if (existing)
      return Response.json(
        { expiresAt: guestExpiry(existing) },
        { headers: { "Cache-Control": "no-store" } },
      );
    await limited("guest-shared-budget", "guest-sessions", 100);
    const token = createGuestToken(process.env.MEDIA_SIGNING_SECRET!);
    const id = readGuestToken(token, process.env.MEDIA_SIGNING_SECRET!)!;
    return Response.json(
      { expiresAt: guestExpiry(id) },
      {
        headers: {
          "Cache-Control": "no-store",
          "Set-Cookie": `${GUEST_COOKIE}=${token}; Path=/; Max-Age=86400; HttpOnly; SameSite=Lax${new URL(request.url).protocol === "https:" ? "; Secure" : ""}`,
        },
      },
    );
  });
