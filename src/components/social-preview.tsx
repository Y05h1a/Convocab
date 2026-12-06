"use client";
import { Studio } from "./workspace";

/** Development-only route: exercise Social inside the real workspace chrome. */
export function SocialPreview() {
  return (
    <Studio
      features={{ auth: false, cloud: false, upload: false, lookup: false }}
      signedIn
      identity="social-preview"
      socialPreview
    />
  );
}

