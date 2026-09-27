import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ map: vi.fn(), scrape: vi.fn(), parse: vi.fn(), get: vi.fn(), register: vi.fn(),
  update: vi.fn(), state: vi.fn(), insert: vi.fn(), embedding: vi.fn(), translate: vi.fn(), classify: vi.fn() }));
vi.mock("@mendable/firecrawl-js", () => ({ default: class { map = mocks.map; scrapeUrl = mocks.scrape; } }));
vi.mock("rss-parser", () => ({ default: class { parseURL = mocks.parse; } }));
vi.mock("../../src/config/env.js", () => ({ env: { FIRECRAWL_API_KEY: "test-only" } }));
vi.mock("../../services/ingestion/web-discovery-classifier.js", () => ({ classifyWebDiscoveryReview: mocks.classify }));
vi.mock("../../services/ingestion/ingestion-registry.js", () => ({ getIngestionItem: mocks.get,
  registerIngestionItem: mocks.register, updateIngestionStatus: mocks.update, MAX_INGESTION_ATTEMPTS: 3 }));
vi.mock("../../services/ingestion/db.js", () => ({ getArticleEmbeddingState: mocks.state, insertArticleEmbeddings: mocks.insert }));
vi.mock("../../services/ingestion/embedding.js", () => ({ generateEmbedding: mocks.embedding }));
vi.mock("../../services/ingestion/translation.js", () => ({ translateToEnglish: mocks.translate }));
import { sources, type ContentSource } from "../../services/ingestion/sources.js";
import { DEFAULT_MARKDOWN_RULES, cleanMarkdown } from "../../services/ingestion/markdown-cleaners.js";
import { discoverFirecrawlArticles, allowedFirecrawlUrl } from "../../services/ingestion/firecrawl-discovery.js";
import { runHybridIngestion } from "../../services/ingestion/discovery-ingestion.js";
import { prepareArticle } from "../../services/ingestion/prepare-article.js";
import { processArticleCandidate } from "../../services/ingestion/article-pipeline.js";
import { prepareRssArticle } from "../../services/ingestion/rss-article.js";
import { discoveryUrlAliases } from "../../services/ingestion/url-policy.js";
import type { ArticleCandidate } from "../../services/ingestion/discovery-types.js";

const body = "Rockstar Games confirmed details in the GTA 6 trailer. " + "The trailer shows streets and buildings in Leonida. ".repeat(12);
const newSource: ContentSource = { id: "third-source", name: "Third source", sourceTier: "medium", language: "en-US", defaultStatus: "verified",
  firecrawl: { mapUrl: "https://news.example.test", search: "Grand Theft Auto VI", limit: 5, sitemap: "include", includeSubdomains: false,
    allowedHosts: ["news.example.test"], allowedPathPrefixes: ["/articles/"], excludedPathPrefixes: ["/articles/ads/"], scrapeDelayMs: 100 },
  extraction: { cleanerRules: [...DEFAULT_MARKDOWN_RULES, "advertisement-lines"] } };
const url = "https://news.example.test/articles/gta-6";
const link = (u = url) => ({ url: u, title: "GTA 6 trailer", description: "Rockstar Games confirmed details in the GTA 6 trailer." });
const candidate = (u = url): ArticleCandidate => ({ kind: "article", via: "firecrawl", source: newSource, url: u, requestedUrl: u,
  scraped: { url: u, title: "GTA 6 trailer", description: "GTA 6 trailer details", content: body } });
beforeEach(() => {
  vi.resetAllMocks(); vi.useFakeTimers(); vi.setSystemTime(new Date("2026-09-26T12:00:00Z"));
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.map.mockResolvedValue({ links: [link()] });
  mocks.scrape.mockImplementation(async (u: string) => ({ markdown: body, metadata: { title: "GTA 6 trailer", sourceURL: u } }));
  mocks.parse.mockResolvedValue({ items: [] }); mocks.get.mockResolvedValue(null); mocks.state.mockResolvedValue("absent");
  mocks.embedding.mockResolvedValue([0.1, 0.2]); mocks.translate.mockImplementation(async (text: string) => text);
  mocks.classify.mockResolvedValue({ decision: "ambiguous", reason: "insufficient-evidence" });
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Unexpected HTTP crawl"); }));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

it.each(["gamespot", "rockstar"])("runs a complete offline dry-run of configured %s without registry or embeddings", async id => {
  const source = sources.find(source => source.id === id)!;
  const u = id === "gamespot" ? "https://www.gamespot.com/articles/gta-6" : "https://www.rockstargames.com/newswire/article/gta-6";
  mocks.map.mockResolvedValue({ links: [link(u)] });
  const result = await runHybridIngestion({ sources: [source], dryRun: true, preview: true });
  expect(result).toMatchObject({ prepared: 1, failed: 0, discoveryFailures: 0 });
  expect(mocks.map).toHaveBeenCalledWith(source.firecrawl!.mapUrl, expect.objectContaining({ search: source.firecrawl!.search, limit: 50 }));
  expect(mocks.register).not.toHaveBeenCalled(); expect(mocks.embedding).not.toHaveBeenCalled(); expect(fetch).not.toHaveBeenCalled();
  const preview = vi.mocked(console.log).mock.calls.map(([line]) => { try { return JSON.parse(line); } catch { return null; } })
    .find(event => event?.event === "article_preview");
  expect(preview.article).toMatchObject({ sourceTier: source.sourceTier, publishedAtSource: "fallback", publishedAt: "2026-09-26T12:00:00.000Z" });
});
it("adds a third Firecrawl-only source entirely through config, persists real chunk metadata", async () => {
  vi.useRealTimers();
  expect(await runHybridIngestion({ sources: [newSource] })).toMatchObject({ processed: 1, failed: 0, discoveryFailures: 0 });
  expect(mocks.insert).toHaveBeenCalledOnce();
  const [key, chunks] = mocks.insert.mock.calls[0]; expect(key).toBe(url);
  expect(chunks[0].metadata).toMatchObject({ source: "third-source", sourceTier: "medium", evidenceType: "reported", status: "verified" });
});
it("RSS wins over Firecrawl across trailing slash and fragment variants", async () => {
  const source = sources.find(source => source.id === "gamespot")!;
  const u = "https://www.gamespot.com/articles/gta-6";
  mocks.parse.mockResolvedValue({ items: [{ title: "GTA 6 trailer", link: u + "/", contentSnippet: "GTA 6 trailer details", content: `<p>${body}</p>` }] });
  mocks.map.mockResolvedValue({ links: [link(u + "#trailer")] });
  expect(await runHybridIngestion({ sources: [source], dryRun: true })).toMatchObject({ prepared: 1, duplicates: 1, failed: 0 });
  expect(mocks.scrape).not.toHaveBeenCalled();
});
it.each(["processed", "rejected", "failed"])("skips a terminal %s trailing-slash registry alias before scraping", async status => {
  mocks.get.mockImplementation(async key => key === url + "/" ? { status, attempts: 3 } : null);
  const result = await discoverFirecrawlArticles(newSource, { seenUrls: new Set() });
  expect(result.skipped).toBe(1); expect(mocks.scrape).not.toHaveBeenCalled();
});
it("permits failed rows below the attempt limit", async () => {
  mocks.get.mockResolvedValue({ status: "failed", attempts: 2 });
  expect((await discoverFirecrawlArticles(newSource, { seenUrls: new Set() })).candidates).toHaveLength(1);
});
it.each(["legacy-or-partial", "complete"])("honors embedding state %s on old URL aliases", async state => {
  mocks.state.mockImplementation(async key => key === url + "/" ? state : "absent");
  if (state === "legacy-or-partial") await expect(processArticleCandidate(candidate())).rejects.toThrow("Legados".toLowerCase());
  else expect(await processArticleCandidate(candidate())).toBe("alreadyComplete");
  expect(mocks.embedding).not.toHaveBeenCalled();
});
it("does not let a complete URL hide partial embeddings on an alias", async () => {
  mocks.state.mockImplementation(async key => key === url ? "complete" : "legacy-or-partial");
  await expect(processArticleCandidate(candidate())).rejects.toThrow("parciais");
  expect(mocks.insert).not.toHaveBeenCalled();
});
it.each(["https://external.test/articles/gta-6", "https://news.example.test.attacker.test/articles/gta-6", "https://news.example.test/articles/ads/gta-6", "https://news.example.test/articles/%61ds/gta-6", "https://news.example.test/videos/gta-6", "https://news.example.test/articles/a%2fb"])("blocks untrusted candidate %s before scraping", async u => {
  mocks.map.mockResolvedValue({ links: [link(u)] });
  const result = await discoverFirecrawlArticles(newSource, { dryRun: true, seenUrls: new Set() });
  expect(result.skipped).toBe(1); expect(mocks.scrape).not.toHaveBeenCalled();
});
it("rejects an external returned source URL before preparation", async () => {
  mocks.scrape.mockResolvedValue({ markdown: body, metadata: { title: "GTA 6", sourceURL: "https://external.test/articles/gta-6" } });
  const result = await discoverFirecrawlArticles(newSource, { dryRun: true, seenUrls: new Set() });
  expect(result.failed).toBe(1); expect(result.candidates).toHaveLength(0);
});
it("normalizes and deduplicates returned aliases", async () => {
  mocks.map.mockResolvedValue({ links: [link(), link(url + "-2")] });
  mocks.scrape.mockResolvedValue({ markdown: body, metadata: { title: "GTA 6", sourceURL: url + "/#post" } });
  const pending = discoverFirecrawlArticles(newSource, { dryRun: true, seenUrls: new Set() }); await vi.runAllTimersAsync();
  const result = await pending; expect(result.candidates).toHaveLength(1); expect(result.duplicates).toBe(1); expect(result.candidates[0].url).toBe(url);
});
it("applies the local limit even if provider returns more links", async () => {
  mocks.map.mockResolvedValue({ links: [link(), link(url + "-2")] });
  const result = await discoverFirecrawlArticles({ ...newSource, firecrawl: { ...newSource.firecrawl!, limit: 1 } }, { dryRun: true, seenUrls: new Set() });
  expect(result.candidates).toHaveLength(1); expect(mocks.scrape).toHaveBeenCalledOnce();
});
it("throttles even after a failed scrape", async () => {
  mocks.map.mockResolvedValue({ links: [link(), link(url + "-2")] }); mocks.scrape.mockRejectedValueOnce(new Error("429"));
  const pending = discoverFirecrawlArticles(newSource, { dryRun: true, seenUrls: new Set() });
  await vi.advanceTimersByTimeAsync(0); expect(mocks.scrape).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(99); expect(mocks.scrape).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1); expect(mocks.scrape).toHaveBeenCalledTimes(2);
  expect((await pending).failed).toBe(1);
});
it("retains discovery rejection and never scrapes unrelated content", async () => {
  mocks.map.mockResolvedValue({ links: [{ url, title: "Red Dead Redemption update", description: "Red Dead Redemption" }] });
  const result = await discoverFirecrawlArticles(newSource, { dryRun: true, seenUrls: new Set() });
  expect(result.rejected).toBe(1); expect(mocks.scrape).not.toHaveBeenCalled();
});
it("can reuse feed HTML on a new source without checking its ID", async () => {
  const source = { ...newSource, extraction: { feedContent: "prefer" as const } };
  const result = await prepareRssArticle({ source: source.id, sourceTier: "medium", url, title: "GTA 6 trailer", summary: "", feedContent: `<p>${body}</p>`,
    publishedAt: null, language: "en-US", status: "verified" }, source);
  expect(result.content).toBe(body.trim()); expect(fetch).not.toHaveBeenCalled();
});
it("allows source rules to opt out without changing factual sentences or image alt text", () => {
  const markdown = "Advertisement\nFacts about GTA 6.\n## Related Stories\nMore facts.";
  expect(cleanMarkdown(markdown, [])).toBe(markdown);
  expect(cleanMarkdown(markdown, ["advertisement-lines"])).toContain("More facts.");
  expect(cleanMarkdown("![Leonida city](https://example.test/image)", ["markdown-images"])).toBe("Leonida city");
  expect(() => cleanMarkdown(body, ["invalid" as never])).toThrow("Unknown Markdown cleaner");
});
it("keeps query values/order in registry aliases", () => {
  expect(discoveryUrlAliases(url + "/?b=2&a=1#x")).toContain(url + "/?b=2&a=1");
  expect(discoveryUrlAliases(url + "/?b=2&a=1#x")).toContain(url + "?b=2&a=1");
});
it("allows explicitly configured aliases, not implicit subdomains", () => {
  expect(() => allowedFirecrawlUrl("https://sub.news.example.test/articles/a", { ...newSource.firecrawl!, includeSubdomains: true })).toThrow();
});
it("preserves fallback date and tier through Firecrawl preparation", async () => {
  expect((await prepareArticle(candidate())).article).toMatchObject({ sourceTier: "medium", publishedAtSource: "fallback", publishedAt: "2026-09-26T12:00:00.000Z" });
});

it("uses configured HTML selectors for a conventional third source", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(`<article><p>${body}</p></article><aside>Noise</aside>`, { status: 200 })));
  const source = { ...newSource, extraction: { contentSelector: "article p", feedContent: "ignore" as const } };
  const article = await prepareRssArticle({ source: source.id, sourceTier: "medium", url, title: "GTA 6 trailer", summary: "", feedContent: "<p>Unused feed</p>",
    publishedAt: null, language: "en-US", status: "verified" }, source);
  expect(article.content).toBe(body.trim()); expect(article.content).not.toContain("Noise");
});
it("preserves configured cleaner behavior after renaming the source ID", async () => {
  const gamespot = sources.find(source => source.id === "gamespot")!;
  const input = candidate();
  if (input.via !== "firecrawl") throw new Error("fixture");
  input.source = { ...gamespot, id: "renamed-source" };
  input.scraped.content = "Advertisement\n" + body + "\n## About the Authors\nBiography";
  const prepared = await prepareArticle(input);
  expect(prepared.article.content).toBe(body.trim());
});
it("counts discovery rejection separately from article editorial rejection", async () => {
  mocks.map.mockResolvedValue({ links: [{ url, title: "Red Dead Redemption", description: "Red Dead Redemption" }] });
  expect(await runHybridIngestion({ sources: [newSource], dryRun: true })).toMatchObject({ discoveryRejected: 1, rejected: 0, prepared: 0 });
});
