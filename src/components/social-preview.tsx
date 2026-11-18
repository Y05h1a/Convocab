"use client";
import Link from "next/link";
import { useState } from "react";
import { Social } from "./social";
import { demoLibrary } from "@/lib/sample";

export function SocialPreview() {
  const [library, setLibrary] = useState(demoLibrary);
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
        <span>
          Local design preview · Sample chats and requests · No real accounts
          are contacted
        </span>
      </div>
      <Social
        cloud
        identity="preview"
        preview
        library={library}
        onSave={(word) =>
          setLibrary((current) => ({
            ...current,
            words: [...current.words, word],
          }))
        }
      />
    </main>
  );
}
