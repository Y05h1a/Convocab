import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { features } from "@/lib/config";
import "./globals.css";
import "./themes.css";
import "./palettes.css";
import "./personalization.css";
import "./custom-lessons.css";
import "./learn.css";
import "./landing.css";
export const metadata: Metadata = {
  title: "Convocab — Mandarin in context",
  description: "Turn real Mandarin conversations into vocabulary you remember.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const content = (
    <html lang="en" data-theme="studio">
      <body>{children}</body>
    </html>
  );
  return features().auth ? <ClerkProvider>{content}</ClerkProvider> : content;
}
