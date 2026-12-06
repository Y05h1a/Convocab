import type { Metadata } from "next";
import { cookies } from "next/headers";
import { ClerkProvider } from "@clerk/nextjs";
import { accountLocalization } from "@/lib/account-messages";
import { features } from "@/lib/config";
import "./globals.css";
import "./themes.css";
import "./palettes.css";
import "./personalization.css";
import "./custom-lessons.css";
import "./learn.css";
import "./landing.css";
import "./demo.css";
import "./analytics.css";
import "./social.css";
import { Analytics } from "@/components/analytics";
import { analyticsEnabled } from "@/lib/analytics-store";
export const metadata: Metadata = {
  title: "Convocab - Mandarin in context",
  description: "Turn real Mandarin conversations into vocabulary you remember.",
};
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const analytics = analyticsEnabled();
  const consent = analytics
    ? (await cookies()).get("convocab-analytics-consent")?.value
    : undefined;
  const initialChoice =
    consent === "allow" || consent === "deny" ? consent : null;
  const content = (
    <html lang="en" data-theme="studio">
      <body>
        {children}
        {analytics && <Analytics initialChoice={initialChoice} />}
      </body>
    </html>
  );
  return features().auth ? (
    <ClerkProvider
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      localization={accountLocalization}
    >
      {content}
    </ClerkProvider>
  ) : (
    content
  );
}

