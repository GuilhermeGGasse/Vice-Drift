import * as cheerio from "cheerio";
import type { ArticleCandidate } from "./discovery-types.js";
import type { ContentSource } from "./sources.js";
import { createCrawlHttp } from "./crawl-http.js";
import { crawlPageKind, DiscoverySkip, normalizeDiscoveryUrl, validateCrawlConfig } from "./url-policy.js";

export async function discoverCrawlArticles(source: ContentSource, options: {
  dryRun?: boolean;
  seenUrls?: Set<string>;
} = {}): Promise<{ candidates: ArticleCandidate[]; failed: number }> {
  const config = source.crawl;
  if (!config) return { candidates: [], failed: 0 };
  validateCrawlConfig(config);
  if (!source.extraction?.contentSelector) throw new Error(`Extrator de artigo obrigatório: ${source.id}`);
  const registry = options.dryRun ? null : await import("./ingestion-registry.js");
  if (!options.dryRun) {
    const { claimDiscovery } = await import("./discovery-state.js");
    // Reserve at least the whole bounded crawl window, even with a shorter cooldown.
    if (!await claimDiscovery(source.id, Math.max(config.cooldownMs, config.maxDurationMs + 10_000))) {
      console.log(JSON.stringify({ event: "crawl_deferred", source: source.id, reason: "cooldown" }));
      return { candidates: [], failed: 0 };
    }
  }
  const http = createCrawlHttp(config);
  const seen = options.seenUrls ?? new Set<string>();
  const queued = new Set<string>();
  const finalUrls = new Set<string>();
  const queue: { url: string; originalUrl: string; depth: number; kind: "navigation" | "article" }[] = [];
  const candidates: ArticleCandidate[] = [];
  const counts = { queued: 0, navigation: 0, candidates: 0, duplicate: 0, known: 0,
    excluded: 0, queueLimit: 0, blocked: 0, failed: 0 };

  function enqueue(raw: string, base: string, depth: number) {
    try {
      const originalUrl = new URL(raw, base).href;
      const url = normalizeDiscoveryUrl(originalUrl);
      const kind = crawlPageKind(url, config!);
      if (!kind || depth > config!.maxDepth) { counts.excluded++; return; }
      if (queued.has(url) || (kind === "article" && seen.has(url))) { counts.duplicate++; return; }
      if (queued.size >= config!.maxQueueSize) { counts.queueLimit++; return; }
      queued.add(url);
      queue.push({ url, originalUrl, depth, kind });
      counts.queued++;
    } catch { counts.excluded++; }
  }

  async function isKnown(url: string, originalUrl: string) {
    if (!registry) return false;
    for (const key of new Set([url, originalUrl])) {
      const item = await registry.getIngestionItem(key);
      if (item?.status === "processed" || item?.status === "rejected" ||
          (item?.status === "failed" && item.attempts >= registry.MAX_INGESTION_ATTEMPTS)) return true;
    }
    return false;
  }

  async function visit(page: typeof queue[number]) {
    try {
      if (page.kind === "article" && await isKnown(page.url, page.originalUrl)) { counts.known++; return; }
      const fetched = await http.getPage(page.url, seen);
      if (finalUrls.has(fetched.url)) { counts.duplicate++; return; }
      finalUrls.add(fetched.url);
      const kind = crawlPageKind(fetched.url, config!);
      if (kind === "article") {
        if (seen.has(fetched.url)) { counts.duplicate++; return; }
        if (await isKnown(fetched.url, page.originalUrl)) { counts.known++; return; }
        seen.add(fetched.url);
        candidates.push({ kind: "article", via: "crawl", source, url: fetched.url,
          requestedUrl: page.originalUrl, html: fetched.html });
        counts.candidates++;
        return; // Articles are leaves. Never fan out through related-story links.
      }
      // Navigation pages ONLY produce links. Never create a registry article or ingest them.
      if (kind !== "navigation") return;
      counts.navigation++;
      if (page.depth >= config!.maxDepth) return;
      const $ = cheerio.load(fetched.html);
      if ($('meta[name="robots"]').attr("content")?.toLowerCase().split(/[ ,]+/).some((v) => v === "nofollow" || v === "none")) return;
      $("a[href]").each((_, element) => {
        if ($(element).attr("rel")?.toLowerCase().split(/\s+/).includes("nofollow")) return;
        enqueue($(element).attr("href")!, fetched.url, page.depth + 1);
      });
    } catch (error) {
      const skipped = error instanceof DiscoverySkip;
      if (skipped) counts.blocked++; else counts.failed++;
      const message = error instanceof Error ? error.message : String(error);
      console.warn(JSON.stringify({ event: skipped ? "crawl_blocked" : "crawl_failed", source: source.id,
        url: page.url, reason: skipped ? error.reason : "request", error: message }));
      if (!skipped && registry && page.kind === "article") {
        await registry.registerIngestionItem({ source: source.id, url: page.url, title: page.url,
          publishedAt: null, status: "seen" });
        await registry.updateIngestionStatus(page.url, "failed", { lastError: message, incrementAttempts: true });
      }
    }
  }

  for (const url of config.startUrls) enqueue(url, url, 0);
  while (queue.length && http.counts.pageRequests < config.maxPages) {
    try { http.remaining(); } catch { break; }
    const batch = queue.splice(0, config.concurrency);
    const results = await Promise.allSettled(batch.map(visit));
    for (const result of results) if (result.status === "rejected") {
      counts.failed++;
      console.error(JSON.stringify({ event: "crawl_registry_failed", source: source.id,
        error: result.reason instanceof Error ? result.reason.message : String(result.reason) }));
    }
  }
  console.log(JSON.stringify({ event: "crawl_summary", source: source.id, dryRun: !!options.dryRun,
    counts, ...http.counts, pending: queue.length }));
  return { candidates, failed: counts.failed };
}
