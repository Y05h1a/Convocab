export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const servers = process.env.NODE_DNS_SERVERS?.split(",")
      .map((server) => server.trim())
      .filter(Boolean);
    if (!servers?.length) return;

    // Configure once at startup, before requests can start DNS queries.
    // This affects Node's DNS resolver, not Windows or browser DNS settings.
    const { setServers, promises } = await import("node:dns");
    setServers(servers);
    // Configure the promise resolver explicitly: MongoDB uses it, and it can
    // retain separate defaults in the Next.js development runtime.
    promises.setServers(servers);
  }
}
