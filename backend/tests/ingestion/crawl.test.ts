import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ claim: vi.fn(), get: vi.fn(), register: vi.fn(), update: vi.fn() }));
vi.mock("../../services/ingestion/discovery-state.js", () => ({ claimDiscovery: mocks.claim }));
vi.mock("../../services/ingestion/ingestion-registry.js", () => ({
  getIngestionItem: mocks.get, registerIngestionItem: mocks.register,
  updateIngestionStatus: mocks.update, MAX_INGESTION_ATTEMPTS: 3,
}));
import { discoverCrawlArticles } from "../../services/ingestion/crawl.js";
import { articleHtml, crawlSource, htmlResponse, robotsResponse } from "./discovery-fixtures.js";

const root = "https://news.example.test";
const navigation = `<a href="/articles/a">a</a><a href="/articles/a#part">duplicate</a>
  <a href="/gta6/page/2">next</a><a href="/gta6">loop</a>
  <a href="https://other.test/articles/x">external</a><a href="/articles/ads/x">excluded</a>
  <a href="/login">not allowed</a><a href="javascript:void(0)">invalid</a>`;

function installFetch(nav = navigation) {
  const fetch = vi.fn(async (url: string) => {
    if (url.endsWith("/robots.txt")) return robotsResponse();
    if (url === `${root}/gta6`) return htmlResponse(nav);
    if (url === `${root}/gta6/page/2`) return htmlResponse('<a href="/articles/b">b</a><a href="/gta6">loop</a>');
    return htmlResponse(articleHtml("GTA 6 trailer", '<a href="/articles/related">related</a>'));
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
beforeEach(() => { vi.resetAllMocks(); mocks.claim.mockResolvedValue(true); mocks.get.mockResolvedValue(null); });
afterEach(() => vi.unstubAllGlobals());

it("only navigation expands links; only article paths become candidates", async () => {
  const fetch = installFetch();
  const result = await discoverCrawlArticles(crawlSource(), { dryRun: true });
  expect(result.failed).toBe(0);
  expect(result.candidates.map((c) => c.url).sort()).toEqual([`${root}/articles/a`, `${root}/articles/b`]);
  expect(result.candidates.every((c) => c.kind === "article" && c.via === "crawl")).toBe(true);
  expect(fetch.mock.calls.map(([url]) => url).sort()).toEqual([
    `${root}/robots.txt`, `${root}/gta6`, `${root}/gta6/page/2`, `${root}/articles/a`, `${root}/articles/b`,
  ].sort());
  expect(mocks.register).not.toHaveBeenCalled();
  expect(mocks.claim).not.toHaveBeenCalled();
});

it.each([[0, []], [1, [`${root}/articles/a`]]])("obeys depth %s", async (maxDepth, expected) => {
  installFetch();
  const result = await discoverCrawlArticles(crawlSource({ maxDepth: maxDepth as number }), { dryRun: true });
  expect(result.candidates.map((c) => c.url)).toEqual(expected);
});

it("bounds the total number of queued URLs", async () => {
  const fetch = installFetch(Array.from({ length: 50 }, (_, i) => `<a href="/articles/${i}">article</a>`).join(""));
  const result = await discoverCrawlArticles(crawlSource({ maxQueueSize: 3 }), { dryRun: true });
  expect(result.candidates).toHaveLength(2); // the navigation seed consumes one slot
  expect(fetch).toHaveBeenCalledTimes(4); // robots + seed + 2 articles
});

it("obeys the page budget despite queued links and concurrency", async () => {
  const fetch = installFetch('<a href="/articles/a">a</a><a href="/articles/b">b</a><a href="/articles/c">c</a>');
  const result = await discoverCrawlArticles(crawlSource({ maxPages: 2, concurrency: 3 }), { dryRun: true });
  expect(result.candidates).toHaveLength(1);
  expect(fetch.mock.calls.filter(([url]) => !url.endsWith("robots.txt"))).toHaveLength(2);
});

it("skips terminal registry articles before downloading them but revisits navigation", async () => {
  const fetch = installFetch();
  mocks.get.mockImplementation(async (url: string) => url === `${root}/articles/a` ? { status: "processed", attempts: 1 } : null);
  const result = await discoverCrawlArticles(crawlSource());
  expect(result.candidates.map((c) => c.url)).toEqual([`${root}/articles/b`]);
  expect(fetch.mock.calls.map(([url]) => url)).not.toContain(`${root}/articles/a`);
  expect(mocks.register).not.toHaveBeenCalled(); // navigation never creates ingestion records
});

it("deduplicates against RSS before downloading an article", async () => {
  const fetch = installFetch();
  const result = await discoverCrawlArticles(crawlSource(), { dryRun: true, seenUrls: new Set([`${root}/articles/a`]) });
  expect(result.candidates.map((c) => c.url)).toEqual([`${root}/articles/b`]);
  expect(fetch.mock.calls.map(([url]) => url)).not.toContain(`${root}/articles/a`);
});

it("does no network work when the persistent source interval is active", async () => {
  const fetch = installFetch();
  mocks.claim.mockResolvedValue(false);
  expect(await discoverCrawlArticles(crawlSource())).toEqual({ candidates: [], failed: 0 });
  expect(fetch).not.toHaveBeenCalled();
  expect(mocks.claim).toHaveBeenCalledWith("fixture", 60_000);
});

it("tracks article request failures but never creates records for navigation failures", async () => {
  const fetch = vi.fn(async (url: string) => {
    if (url.endsWith("robots.txt")) return robotsResponse();
    if (url === `${root}/gta6`) return htmlResponse('<a href="/articles/a">a</a><a href="/gta6/page/2">next</a>');
    return new Response("", { status: 500 });
  });
  vi.stubGlobal("fetch", fetch);
  const result = await discoverCrawlArticles(crawlSource());
  expect(result.failed).toBe(2);
  expect(mocks.register).toHaveBeenCalledOnce();
  expect(mocks.register).toHaveBeenCalledWith(expect.objectContaining({ url: `${root}/articles/a` }));
  expect(mocks.update).toHaveBeenCalledWith(`${root}/articles/a`, "failed", expect.objectContaining({ incrementAttempts: true }));
});

it("respects robots nofollow metadata on navigation pages", async () => {
  const fetch = installFetch('<meta name="robots" content="nofollow">' + navigation);
  expect((await discoverCrawlArticles(crawlSource(), { dryRun: true })).candidates).toEqual([]);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("never exceeds worker concurrency", async () => {
  let active = 0;
  let maximum = 0;
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.endsWith("robots.txt")) return robotsResponse();
    active++;
    maximum = Math.max(maximum, active);
    await new Promise((resolve) => setTimeout(resolve, 5));
    active--;
    return htmlResponse(url.endsWith("/gta6")
      ? Array.from({ length: 8 }, (_, i) => `<a href="/articles/${i}">a</a>`).join("") : articleHtml());
  }));
  await discoverCrawlArticles(crawlSource({ concurrency: 2 }), { dryRun: true });
  expect(maximum).toBe(2);
});
