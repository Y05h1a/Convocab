import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { features } from "@/lib/config";
import "./globals.css";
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
    <html lang="en">
      <body>{children}</body>
    </html>
  );
  return features().auth ? <ClerkProvider>{content}</ClerkProvider> : content;
}
