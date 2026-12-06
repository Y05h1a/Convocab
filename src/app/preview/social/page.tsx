import { notFound } from "next/navigation";
import { SocialPreview } from "@/components/social-preview";

export default function SocialPreviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <SocialPreview />;
}

