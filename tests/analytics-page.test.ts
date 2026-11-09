import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ access: vi.fn(), enabled: vi.fn() }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: "convocab.example" }),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("@/lib/analytics-access", () => ({ analyticsAccess: mocks.access }));
vi.mock("@/lib/analytics-store", () => ({ analyticsEnabled: mocks.enabled }));
vi.mock("@/components/analytics-dashboard", () => ({ default: () => null }));
import AnalyticsPage from "../src/app/analytics/page";
import Dashboard from "../src/components/analytics-dashboard";

beforeEach(() => {
  mocks.enabled.mockReturnValue(true);
  mocks.access.mockReset();
});
it("only renders the dashboard after the server authorizes the owner", async () => {
  mocks.access.mockResolvedValue(200);
  expect((await AnalyticsPage()).type).toBe(Dashboard);
  expect(mocks.access).toHaveBeenCalledWith("convocab.example");
});
it.each([401, 503])(
  "renders no dashboard for denied access %i",
  async (code) => {
    mocks.access.mockResolvedValue(code);
    expect((await AnalyticsPage()).type).not.toBe(Dashboard);
  },
);
it("hides the page from other accounts and when disabled", async () => {
  mocks.access.mockResolvedValue(403);
  await expect(AnalyticsPage()).rejects.toThrow("NOT_FOUND");
  mocks.enabled.mockReturnValue(false);
  mocks.access.mockClear();
  await expect(AnalyticsPage()).rejects.toThrow("NOT_FOUND");
  expect(mocks.access).not.toHaveBeenCalled();
});
