"use client";
import Link from "next/link";
import { Social } from "./social";
import { demoLibrary } from "@/lib/sample";

export function SocialPreview() {
  return (
    <main style={{ maxWidth: 1280, margin: "0 auto", padding: "24px" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: 16,
          marginBottom: 28,
          fontSize: 13,
        }}
      >
        <Link href="/learn">← Back to workspace</Link>
        <span>Local preview · New account · No account data is changed</span>
      </div>
      <Social
        cloud
        identity="preview"
        preview
        library={demoLibrary}
        onSave={() => {}}
      />
    </main>
  );
}
