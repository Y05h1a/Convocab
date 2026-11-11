import { analyticsAccess } from "@/lib/analytics-access";
import { analyticsEnabled } from "@/lib/analytics-store";
import { sharedUsageReport } from "@/lib/shared-usage";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
export async function GET(request: Request) {
  if (!analyticsEnabled()) return new Response(null, { status: 404, headers });
  const access = await analyticsAccess(new URL(request.url).host);
  if (access !== 200)
    return Response.json(
      { error: "Owner access is required." },
      { status: access, headers },
    );
  try {
    return Response.json(await sharedUsageReport(), { headers });
  } catch {
    return Response.json(
      { error: "Shared usage is temporarily unavailable." },
      { status: 503, headers },
    );
  }
}
