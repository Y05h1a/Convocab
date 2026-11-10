import { registrationCapacity } from "@/lib/registration-capacity";
export const dynamic = "force-dynamic";
export async function GET() {
  return Response.json(
    { status: await registrationCapacity() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
