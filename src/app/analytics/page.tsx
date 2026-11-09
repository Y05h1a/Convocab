import { headers } from "next/headers";
import { notFound } from "next/navigation";
import AnalyticsDashboard from "@/components/analytics-dashboard";
import { analyticsAccess } from "@/lib/analytics-access";
import { analyticsEnabled } from "@/lib/analytics-store";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  if (!analyticsEnabled()) notFound();
  const access = await analyticsAccess((await headers()).get("host") ?? "");
  if (access === 403) notFound();
  if (access !== 200)
    return (
      <main className="analytics-dashboard">
        <h1>Private analytics</h1>
        <p>
          {access === 401
            ? "Sign in with the owner's account to view analytics."
            : "Analytics owner access is not configured or is temporarily unavailable."}
        </p>
        <a href="/">Return to Convocab to sign in</a>
      </main>
    );
  return <AnalyticsDashboard />;
}
