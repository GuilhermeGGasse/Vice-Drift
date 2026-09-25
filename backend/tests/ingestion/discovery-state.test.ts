import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("pg", () => ({ Pool: class { query = mocks.query; } }));
vi.mock("../../src/config/env.js", () => ({ env: { DATABASE_URL: "unused" } }));
import { claimDiscovery } from "../../services/ingestion/discovery-state.js";
beforeEach(() => vi.resetAllMocks());

it("uses one conditional atomic claim and returns whether it acquired the interval", async () => {
  mocks.query.mockResolvedValueOnce({ rowCount: 1 }).mockResolvedValueOnce({ rowCount: 0 });
  expect(await claimDiscovery("source", 60_000)).toBe(true);
  expect(await claimDiscovery("source", 60_000)).toBe(false);
  expect(mocks.query).toHaveBeenCalledWith(expect.stringContaining("WHERE ingestion_discovery_state.next_allowed_at <= NOW()"), ["source", 60_000]);
});

it("does not silently crawl if the state store is unavailable", async () => {
  mocks.query.mockRejectedValue(new Error("missing migration"));
  await expect(claimDiscovery("source", 60_000)).rejects.toThrow("missing migration");
});

it.each([0, -1, NaN, Infinity, 1.5])("rejects invalid interval %s", async (value) => {
  await expect(claimDiscovery("source", value)).rejects.toThrow("inválido");
  expect(mocks.query).not.toHaveBeenCalled();
});
