import { Landing } from "@/components/landing";
import { features } from "@/lib/config";
export const dynamic = "force-dynamic";
export default function Page() {
  return <Landing auth={features().auth} />;
}
