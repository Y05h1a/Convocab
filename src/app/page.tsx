import { Workspace } from "@/components/workspace";
import { features } from "@/lib/config";
export const dynamic = "force-dynamic";
export default function Page() {
  return <Workspace features={features()} />;
}
