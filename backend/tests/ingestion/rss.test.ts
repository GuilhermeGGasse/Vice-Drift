import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ parse: vi.fn(), get: vi.fn(), register: vi.fn(), update: vi.fn() }));
vi.mock("rss-parser", () => ({ default: class { parseURL = mocks.parse; } }));
vi.mock("../../services/ingestion/ingestion-registry.js", () => ({
  getIngestionItem: mocks.get, registerIngestionItem: mocks.register,
  updateIngestionStatus: mocks.update, MAX_INGESTION_ATTEMPTS: 3,
}));
import { collectRssItems } from "../../services/ingestion/rss.js";

const item = { title: "GTA 6 gameplay trailer", link: "https://example.test/a",
  contentSnippet: "Rockstar released a trailer.", content: "<p>Summary</p>",
  "content:encoded": "<p>Full article</p>" };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.get.mockResolvedValue(null);
  mocks.parse.mockResolvedValue({ items: [item] });
});

it("dry run uses the same filters and never accesses the registry", async () => {
  const [result] = await collectRssItems({ dryRun: true });
  expect(result).toMatchObject({ sourceTier: "high", feedContent: item["content:encoded"], status: "verified" });
  expect(mocks.get).not.toHaveBeenCalled();
  expect(mocks.register).not.toHaveBeenCalled();
  expect(mocks.update).not.toHaveBeenCalled();
});

it("ignores blank items and same-run duplicate URLs", async () => {
  mocks.parse.mockResolvedValue({ items: [item, item, { ...item, title: "  " }, { ...item, link: " " }] });
  expect(await collectRssItems()).toHaveLength(1);
  expect(mocks.register).toHaveBeenCalledTimes(1);
  expect(mocks.update).toHaveBeenCalledTimes(1);
});

it.each(["processed", "rejected"])("keeps terminal registry state %s", async (status) => {
  mocks.get.mockResolvedValue({ status, attempts: 1 });
  expect(await collectRssItems()).toEqual([]);
  expect(mocks.update).not.toHaveBeenCalled();
});

it("keeps the retry cap", async () => {
  mocks.get.mockResolvedValue({ status: "failed", attempts: 3 });
  expect(await collectRssItems()).toEqual([]);
  expect(mocks.update).not.toHaveBeenCalled();
});

it("accepts a retry below the cap without registering the URL again", async () => {
  mocks.get.mockResolvedValue({ status: "failed", attempts: 2 });
  expect(await collectRssItems()).toHaveLength(1);
  expect(mocks.register).not.toHaveBeenCalled();
  expect(mocks.update).toHaveBeenCalledWith(item.link, "accepted", expect.any(Object));
});

it("does not report an inaccessible feed as an empty successful run", async () => {
  mocks.parse.mockRejectedValue(new Error("timeout"));
  await expect(collectRssItems({ dryRun: true })).rejects.toThrow("Nenhuma fonte");
});

it("an accessible empty feed is a successful collection", async () => {
  mocks.parse.mockResolvedValue({ items: [] });
  expect(await collectRssItems({ dryRun: true })).toEqual([]);
});

it("preserves rejection of summary-only mentions and merchandise", async () => {
  mocks.parse.mockResolvedValue({ items: [
    { ...item, title: "PlayStation event", contentSnippet: "GTA 6 is one of many games." },
    { ...item, link: "https://example.test/b", title: "GTA 6 Limited-Edition DualSense Controllers", contentSnippet: "Special controllers." },
  ] });
  expect(await collectRssItems()).toEqual([]);
  expect(mocks.update).toHaveBeenCalledWith(item.link, "rejected", { reason: "relevance:summary-only-match" });
  expect(mocks.update).toHaveBeenCalledWith("https://example.test/b", "rejected", { reason: "editorial:low-value" });
});

it("reports stage counts and publication window", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  try {
    mocks.parse.mockResolvedValue({ items: [{ ...item, isoDate: "2026-09-24T10:00:00Z" }] });
    await collectRssItems({ dryRun: true });
    const summary = log.mock.calls.map(([line]) => JSON.parse(line)).find((e) => e.event === "rss_source_summary");
    expect(summary).toMatchObject({ source: "gamespot", dryRun: true, missingDates: 0,
      counts: { fetched: 1, relevancePassed: 1, accepted: 1 },
      oldestPublishedAt: "2026-09-24T10:00:00.000Z" });
  } finally { log.mockRestore(); }
});
