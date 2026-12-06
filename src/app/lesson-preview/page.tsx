import { headers } from "next/headers";
import { notFound } from "next/navigation";
import Preview from "./preview";

export const dynamic = "force-dynamic";
export default async function LessonPreviewPage() {
  const host = (await headers()).get("host") ?? "";
  if (
    process.env.NODE_ENV !== "development" ||
    !/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host)
  )
    notFound();
  return <Preview />;
}

