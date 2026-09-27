import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  parse: vi.fn(), get: vi.fn(), register: vi.fn(), update: vi.fn(),
  state: vi.fn(), insert: vi.fn(), claim: vi.fn(), embedding: vi.fn(), translate: vi.fn()
}));
vi.mock("rss-parser", () => ({ default: class { parseURL = mocks.parse; } }));
vi.mock("../../services/ingestion/ingestion-registry.js", () => ({
  getIngestionItem: mocks.get,
  registerIngestionItem: mocks.register, updateIngestionStatus: mocks.update, MAX_INGESTION_ATTEMPTS: 3
}));
vi.mock("../../services/ingestion/db.js", () => ({ getArticleEmbeddingState: mocks.state, insertArticleEmbeddings: mocks.insert }));
vi.mock("../../services/ingestion/discovery-state.js", () => ({ claimDiscovery: mocks.claim }));
vi.mock("../../services/ingestion/embedding.js", () => ({ generateEmbedding: mocks.embedding }));
vi.mock("../../services/ingestion/translation.js", () => ({ translateToEnglish: mocks.translate }));
import { runHybridIngestion, ingestManualUrl } from "../../services/ingestion/discovery-ingestion.js";
import { processArticleCandidate } from "../../services/ingestion/article-pipeline.js";
import { prepareArticle } from "../../services/ingestion/prepare-article.js";
import * as ingestion from "../../services/ingestion/ingest-article.js";
import { articleHtml, crawlSource, htmlResponse, robotsResponse } from "./discovery-fixtures.js";
import type { ArticleCandidate } from "../../services/ingestion/discovery-types.js";

const root = "https://news.example.test";
// Reuses the existing GameSpot feed-content adapter; the HTTP domain is a fixture.
const source = { ...crawlSource(), id: "gamespot", extraction: { ...crawlSource().extraction, feedContent: "prefer" as const }, feedUrl: `${root}/feed.xml` };

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  mocks.get.mockResolvedValue(null);
  mocks.state.mockResolvedValue("absent");
  mocks.claim.mockResolvedValue(true);
  mocks.embedding.mockResolvedValue([0.1, 0.2]);
  mocks.translate.mockImplementation(async (text: string) => text);
  mocks.parse.mockResolvedValue({
    items: [{
      title: "GTA 6 gameplay trailer", link: `${root}/articles/a`,
      contentSnippet: "Rockstar Games confirmed a trailer.", content: articleHtml(), isoDate: "2026-09-24T10:00:00Z"
    }]
  });
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

function installFetch() {
  const fetch = vi.fn(async (url: string) => {
    if (url.endsWith("robots.txt")) return robotsResponse();
    if (url.endsWith("/gta6")) return htmlResponse('<a href="/articles/a">same RSS</a><a href="/articles/b">new</a><a href="/articles/c">unrelated</a>');
    return htmlResponse(articleHtml(url.endsWith("/c") ? "A different game" : "GTA 6 trailer"));
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

it("RSS and crawl converge on the real ingestArticle once per accepted URL", async () => {
  const fetch = installFetch();
  const ingest = vi.spyOn(ingestion, "ingestArticle");
  const pending = runHybridIngestion({ sources: [source] });
  await vi.runAllTimersAsync();
  const result = await pending;
  expect(result).toMatchObject({ processed: 2, rejected: 1, failed: 0, discoveryFailures: 0 });
  expect(ingest).toHaveBeenCalledTimes(2);
  expect(ingest.mock.calls.map(([a]) => a.url)).toEqual([`${root}/articles/a`, `${root}/articles/b`]);
  expect(ingest.mock.calls[0][0]).toMatchObject({ sourceTier: "high", publishedAtSource: "feed" });
  expect(ingest.mock.calls[1][0]).toMatchObject({ sourceTier: "high", publishedAtSource: "page" });
  expect(fetch.mock.calls.map(([url]) => url)).not.toContain(`${root}/articles/a`);
  expect(mocks.insert).toHaveBeenCalledTimes(2);
  for (const [, chunks] of mocks.insert.mock.calls) {
    expect(chunks[0].metadata).toMatchObject({ sourceTier: "high", evidenceType: "reported", status: "verified" });
    expect(chunks.every((chunk: { metadata: Record<string, unknown> }) => chunk.metadata.chunkCount === chunks.length)).toBe(true);
  }
  expect(mocks.update).toHaveBeenCalledWith(`${root}/articles/c`, "rejected", expect.any(Object));
});

it("dry run performs extraction/filtering but no registry, cooldown, AI or persistence", async () => {
  installFetch();
  const result = await runHybridIngestion({ sources: [source], dryRun: true });
  expect(result).toMatchObject({ prepared: 2, rejected: 1, failed: 0 });
  for (const mock of [mocks.get, mocks.register, mocks.update, mocks.claim, mocks.embedding, mocks.translate, mocks.insert]) {
    expect(mock).not.toHaveBeenCalled();
  }
});

it("manual URL uses the same pipeline and cannot expand into links", async () => {
  const fetch = installFetch();
  const ingest = vi.spyOn(ingestion, "ingestArticle");
  const pending = ingestManualUrl(source, `${root}/articles/manual#part`);
  await vi.runAllTimersAsync();
  expect(await pending).toMatchObject({ processed: 1, failed: 0 });
  expect(ingest).toHaveBeenCalledWith(expect.objectContaining({ url: `${root}/articles/manual`, sourceTier: "high" }));
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([`${root}/robots.txt`, `${root}/articles/manual`]);
  expect(mocks.claim).not.toHaveBeenCalled();
});

it("manual navigation and known articles are skipped before HTTP", async () => {
  const fetch = installFetch();
  await expect(ingestManualUrl(source, `${root}/gta6`)).rejects.toThrow("caminho de artigo");
  mocks.get.mockResolvedValue({ status: "processed", attempts: 1 });
  expect(await ingestManualUrl(source, `${root}/articles/manual`)).toMatchObject({ skipped: 1 });
  expect(fetch).not.toHaveBeenCalled();
});

it("never accepts a navigation page disguised as a candidate", async () => {
  await expect(processArticleCandidate({ kind: "navigation" } as unknown as ArticleCandidate)).rejects.toThrow("navegação");
  expect(mocks.embedding).not.toHaveBeenCalled();
});

it("missing page dates are explicitly marked as fallback", async () => {
  const { article } = await prepareArticle({
    kind: "article", via: "crawl", source,
    url: `${root}/articles/a`, requestedUrl: `${root}/articles/a`,
    html: articleHtml().replace('2026-09-24T10:00:00Z', 'not-a-date')
  });
  expect(article.publishedAtSource).toBe("fallback");
  expect(article.publishedAt).toBe(new Date().toISOString());
});

it("fails extraction on missing selectors rather than ingesting whole pages", async () => {
  const candidate: ArticleCandidate = {
    kind: "article", via: "crawl", source,
    url: `${root}/articles/a`, requestedUrl: `${root}/articles/a`, html: "<h1>GTA 6</h1><nav>Menu only</nav>"
  };
  await expect(
    processArticleCandidate(candidate)
  ).rejects.toThrow(
    'Nenhum elemento encontrado usando o seletor "article p"'
  );
  expect(mocks.embedding).not.toHaveBeenCalled();
  expect(mocks.update).toHaveBeenCalledWith(candidate.url, "failed", expect.any(Object));
});

it("keeps an explicitly configured crawl usable when RSS is unavailable, while reporting the RSS failure", async () => {
  installFetch();
  mocks.parse.mockRejectedValue(new Error("feed offline"));
  const result = await runHybridIngestion({ sources: [source], dryRun: true });
  expect(result).toMatchObject({ prepared: 2, rejected: 1, discoveryFailures: 1 });
});

it("does not crawl or extract an article rejected by the unchanged RSS policy", async () => {
  const fetch = installFetch();
  mocks.parse.mockResolvedValue({ items: [{ title: "Other event", link: `${root}/articles/a`, contentSnippet: "GTA 6 also appeared." }] });
  const result = await runHybridIngestion({ sources: [source], dryRun: true });
  expect(result).toMatchObject({ prepared: 1, rejected: 2 });
  expect(fetch.mock.calls.map(([url]) => url)).not.toContain(`${root}/articles/a`);
});

it("checks legacy exact URL registry keys without destructive normalization", async () => {
  installFetch();
  mocks.get.mockImplementation(async (url: string) => url === `${root}/articles/manual#old` ? { status: "processed", attempts: 1 } : null);
  expect(await ingestManualUrl(source, `${root}/articles/manual#old`)).toMatchObject({ skipped: 1 });
  expect(mocks.insert).not.toHaveBeenCalled();
});

it("records manual HTTP failures as attempts instead of bypassing the registry", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(robotsResponse())
    .mockResolvedValueOnce(new Response("", { status: 500 })));
  await expect(ingestManualUrl(source, `${root}/articles/manual`)).rejects.toThrow("500");
  expect(mocks.update).toHaveBeenCalledWith(`${root}/articles/manual`, "failed", expect.objectContaining({ incrementAttempts: true }));
  expect(mocks.insert).not.toHaveBeenCalled();
});
