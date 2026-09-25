import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ collect: vi.fn(), prepare: vi.fn(), ingest: vi.fn(), state: vi.fn(), update: vi.fn() }));
vi.mock("../../services/ingestion/rss.js", () => ({ collectRssItems: mocks.collect }));
vi.mock("../../services/ingestion/rss-article.js", () => ({ prepareRssArticle: mocks.prepare }));
vi.mock("../../services/ingestion/ingest-article.js", () => ({ ingestArticle: mocks.ingest }));
vi.mock("../../services/ingestion/db.js", () => ({ getArticleEmbeddingState: mocks.state }));
vi.mock("../../services/ingestion/ingestion-registry.js", () => ({ updateIngestionStatus: mocks.update }));
import { runRssIngestion } from "../../services/ingestion/rss-ingestion.js";

const item = { source: "gamespot", url: "https://example.test/a", title: "GTA 6", sourceTier: "high" };
beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  mocks.collect.mockResolvedValue([item]);
  mocks.prepare.mockResolvedValue(item);
  mocks.state.mockResolvedValue("absent");
});
afterEach(() => vi.useRealTimers());

it("marks processed only after ingest succeeds", async () => {
  const pending = runRssIngestion();
  await vi.runAllTimersAsync();
  await pending;
  expect(mocks.update).toHaveBeenCalledWith(item.url, "accepted", { incrementAttempts: true });
  expect(mocks.update).toHaveBeenCalledWith(item.url, "processed");
  expect(mocks.ingest).toHaveBeenCalledWith(item);
});

it("repairs the registry after a prior complete commit without generating again", async () => {
  mocks.state.mockResolvedValue("complete");
  const pending = runRssIngestion();
  await vi.runAllTimersAsync();
  await pending;
  expect(mocks.ingest).not.toHaveBeenCalled();
  expect(mocks.update).toHaveBeenCalledWith(item.url, "processed", expect.any(Object));
});

it("flags legacy or partial rows without overwriting or claiming success", async () => {
  mocks.state.mockResolvedValue("legacy-or-partial");
  const result = expect(runRssIngestion()).rejects.toThrow("1 artigo");
  await vi.runAllTimersAsync();
  await result;
  expect(mocks.ingest).not.toHaveBeenCalled();
  expect(mocks.update).toHaveBeenCalledWith(item.url, "failed", { lastError: expect.stringContaining("revisão manual") });
  expect(mocks.update.mock.calls.some(([, status]) => status === "processed")).toBe(false);
});

it("continues after a failed article but signals failure to the caller", async () => {
  mocks.collect.mockResolvedValue([item, { ...item, url: "https://example.test/b" }]);
  mocks.ingest.mockRejectedValueOnce(new Error("embedding failure")).mockResolvedValueOnce(undefined);
  const result = expect(runRssIngestion()).rejects.toThrow("1 artigo");
  await vi.runAllTimersAsync();
  await result;
  expect(mocks.ingest).toHaveBeenCalledTimes(2);
  expect(mocks.update).toHaveBeenCalledWith("https://example.test/b", "processed");
  expect(mocks.update).not.toHaveBeenCalledWith(item.url, "processed");
});

it("isolates failures while recording a failure in the registry", async () => {
  mocks.collect.mockResolvedValue([item, { ...item, url: "https://example.test/b" }]);
  mocks.prepare.mockRejectedValueOnce(new Error("bad content")).mockResolvedValueOnce(item);
  mocks.update.mockImplementation(async (_url: string, status: string) => {
    if (status === "failed") throw new Error("registry unavailable");
  });
  const result = expect(runRssIngestion()).rejects.toThrow("1 artigo");
  await vi.runAllTimersAsync();
  await result;
  expect(mocks.update).toHaveBeenCalledWith("https://example.test/b", "processed");
});
