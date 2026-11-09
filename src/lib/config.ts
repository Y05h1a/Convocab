import "server-only";
export function features() {
  const auth =
    process.env.LOCAL_PREVIEW !== "true" &&
    !!(
      process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY &&
      process.env.CLERK_SECRET_KEY
    );
  const cloud = auth && !!process.env.MONGODB_URI;
  return {
    auth,
    cloud,
    guest:
      cloud &&
      (process.env.MEDIA_SIGNING_SECRET?.length || 0) >= 32 &&
      (process.env.CRON_SECRET?.length || 0) >= 32,
    upload:
      cloud &&
      !!(
        process.env.BLOB_READ_WRITE_TOKEN &&
        process.env.ASSEMBLYAI_API_KEY &&
        (process.env.MEDIA_SIGNING_SECRET?.length || 0) >= 32 &&
        process.env.APP_URL?.startsWith("https://")
      ),
    lookup: cloud && !!(process.env.GEMINI_API_KEY && process.env.GEMINI_MODEL),
  };
}
