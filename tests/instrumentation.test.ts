import { afterEach, describe, expect, it, vi } from "vitest";
import { register } from "../src/instrumentation";

const mocks = vi.hoisted(() => ({
  setServers: vi.fn(),
  setPromiseServers: vi.fn(),
}));
vi.mock("node:dns", () => ({
  setServers: mocks.setServers,
  promises: { setServers: mocks.setPromiseServers },
}));

afterEach(() => vi.unstubAllEnvs());

describe("optional server DNS override", () => {
  it("keeps the default resolver when no servers are configured", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NODE_DNS_SERVERS", "");
    await register();
    expect(mocks.setServers).not.toHaveBeenCalled();
    expect(mocks.setPromiseServers).not.toHaveBeenCalled();
  });

  it("sets explicit resolvers before the server handles requests", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NODE_DNS_SERVERS", "1.1.1.1, 8.8.8.8");
    await register();
    expect(mocks.setServers).toHaveBeenCalledWith(["1.1.1.1", "8.8.8.8"]);
    expect(mocks.setPromiseServers).toHaveBeenCalledWith([
      "1.1.1.1",
      "8.8.8.8",
    ]);
  });

  it("does not use Node DNS APIs in the Edge runtime", async () => {
    vi.stubEnv("NEXT_RUNTIME", "edge");
    vi.stubEnv("NODE_DNS_SERVERS", "1.1.1.1");
    await register();
    expect(mocks.setServers).not.toHaveBeenCalled();
    expect(mocks.setPromiseServers).not.toHaveBeenCalled();
  });
});
