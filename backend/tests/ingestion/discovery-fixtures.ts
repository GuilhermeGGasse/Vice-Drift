import type { ContentSource, CrawlConfig } from "../../services/ingestion/sources.js";

export function crawlConfig(overrides: Partial<CrawlConfig> = {}): CrawlConfig {
  return { startUrls: ["https://news.example.test/gta6"], allowedHosts: ["news.example.test"],
    navigationPaths: ["/gta6$", "/gta6/page/*"], articlePaths: ["/articles/*"], excludePaths: ["/articles/ads/*"],
    maxDepth: 2, maxPages: 10, maxQueueSize: 20, concurrency: 2,
    delayMs: 0, maxDurationMs: 30_000, cooldownMs: 60_000, ...overrides };
}

export function crawlSource(overrides: Partial<CrawlConfig> = {}): ContentSource {
  return { id: "fixture", name: "Fixture", sourceTier: "high", language: "en-US",
    defaultStatus: "verified", crawl: crawlConfig(overrides),
    extraction: { contentSelector: "article p", titleSelector: "h1" } };
}

export const articleHtml = (title = "GTA 6 gameplay trailer", extra = "") =>
  `<html><head><meta name="description" content="Rockstar Games confirmed a new trailer.">
  <meta property="article:published_time" content="2026-09-24T10:00:00Z"></head>
  <body><h1>${title}</h1><article><p>Rockstar Games confirmed a new trailer. ${"The city has streets and buildings. ".repeat(12)}</p></article>${extra}</body></html>`;

export function htmlResponse(body: string) { return new Response(body, { headers: { "content-type": "text/html" } }); }
export function robotsResponse(body = "User-agent: *\nAllow: /") { return new Response(body, { headers: { "content-type": "text/plain" } }); }
