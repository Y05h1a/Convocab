import { Workspace } from "@/components/workspace";
import { features } from "@/lib/config";
export const dynamic = "force-dynamic";
export default function LearnPage() {
  return <Workspace features={features()} />;
}
