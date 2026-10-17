import type { NextConfig } from "next";
const config: NextConfig = {
  poweredByHeader: false,
  // Allow development assets and hot reload through the configured HTTPS tunnel.
  allowedDevOrigins: process.env.APP_URL
    ? [new URL(process.env.APP_URL).hostname]
    : [],
  serverExternalPackages: ["mongodb", "music-metadata"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=()" },
        ],
      },
    ];
  },
};
export default config;
