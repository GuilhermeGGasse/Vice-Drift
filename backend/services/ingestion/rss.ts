import type { SourceTier } from "./epistemic-types.js";
import Parser from "rss-parser";
import { rssSources, type RssSource } from "./sources.js";
import { evaluateArticle } from "./article-filter.js";
import type { ArticleCandidate } from "./discovery-types.js";


const parser = new Parser({ timeout: 15_000 });

export interface CollectedRssItem {
  source: string;
  sourceTier: SourceTier;
  title: string;
  url: string;
  publishedAt: string | null;
  summary: string;
  feedContent: string;
  language: string;
  status: "verified" | "rumor";
}

function toRssItem(source: RssSource, item: Parser.Item & { "content:encoded"?: string }): CollectedRssItem | null {
  const title = item.title?.trim();
  const url = item.link?.trim();
  if (!title || !url) return null;
  return { source: source.id, sourceTier: source.sourceTier, title, url,
    publishedAt: item.isoDate ?? item.pubDate ?? null,
    // This precedence and whitespace behavior is frozen by rss-regression.test.ts.
    summary: item.contentSnippet?.trim() || item.content?.trim() || "",
    feedContent: item["content:encoded"]?.trim() || item.content || "",
    language: source.language, status: source.defaultStatus };
}

/** Discovery-only entry for the hybrid runner. Legacy collectRssItems remains compatible. */
export async function discoverRssArticles(source: RssSource): Promise<ArticleCandidate[]> {
  const feed = await parser.parseURL(source.feedUrl);
  const candidates: ArticleCandidate[] = [];
  for (const raw of feed.items) {
    const item = toRssItem(source, raw);
    if (item) candidates.push({ kind: "article", via: "rss", source, url: item.url, item });
  }
  console.log(JSON.stringify({ event: "rss_discovered", source: source.id,
    fetched: feed.items.length, candidates: candidates.length }));
  return candidates;
}

/** dryRun deliberately does not import the registry, env or database. */
export async function collectRssItems(
  options: { dryRun?: boolean; logDecisions?: boolean; sources?: RssSource[] } = {}
): Promise<CollectedRssItem[]> {
  const registry = options.dryRun ? null : await import("./ingestion-registry.js");
  const collected: CollectedRssItem[] = [];
  const seenUrls = new Set<string>();
  let successfulSources = 0;

  for (const source of options.sources ?? rssSources) {
    const startedAt = Date.now();
    const counts = {
      fetched: 0, invalid: 0, duplicate: 0, knownProcessed: 0,
      knownRejected: 0, retryLimit: 0, relevancePassed: 0,
      relevanceRejected: 0, editorialRejected: 0, accepted: 0,
    };
    const reasons: Record<string, number> = {};
    let stage = "feed";
    let errorMessage: string | null = null;
    let oldestPublishedAt: string | null = null;
    let newestPublishedAt: string | null = null;
    let missingDates = 0;
    try {
      const feed = await parser.parseURL(source.feedUrl);
      counts.fetched = feed.items.length;
      const dates = feed.items.map((item) => Date.parse(item.isoDate ?? item.pubDate ?? ""));
      const validDates = dates.filter(Number.isFinite).sort((a, b) => a - b);
      missingDates = dates.length - validDates.length;
      if (validDates.length) {
        oldestPublishedAt = new Date(validDates[0]).toISOString();
        newestPublishedAt = new Date(validDates[validDates.length - 1]).toISOString();
      }
      stage = "items";
      for (const item of feed.items) {
        const candidate = toRssItem(source, item);
        if (!candidate) { counts.invalid++; continue; }
        const { title, url, summary } = candidate;
        if (seenUrls.has(url)) { counts.duplicate++; continue; }
        seenUrls.add(url);
        const registryItem = await registry?.getIngestionItem(url);
        if (registryItem?.status === "processed") { counts.knownProcessed++; continue; }
        if (registryItem?.status === "rejected") { counts.knownRejected++; continue; }
        if (registry && registryItem?.status === "failed" &&
            registryItem.attempts >= registry.MAX_INGESTION_ATTEMPTS) {
          counts.retryLimit++;
          continue;
        }
        if (registry && !registryItem) {
          await registry.registerIngestionItem({ source: source.id, url, title,
            publishedAt: item.isoDate ?? item.pubDate ?? null, status: "seen" });
        }
        const { relevance, editorial, accepted, reason } = evaluateArticle(title, summary);
        if (relevance.relevant) counts.relevancePassed++;
        reasons[reason] = (reasons[reason] ?? 0) + 1;
        if (options.logDecisions ?? options.dryRun) {
          console.log(JSON.stringify({ event: "rss_decision", source: source.id,
            url, title, accepted, reason, relevance, editorial }));
        }
        await registry?.updateIngestionStatus(url, accepted ? "accepted" : "rejected", { reason });
        if (!accepted) {
          if (!relevance.relevant) counts.relevanceRejected++;
          else counts.editorialRejected++;
          continue;
        }
        counts.accepted++;
        collected.push(candidate);
      }
      successfulSources++;
    } catch (error) {
      errorMessage = error instanceof Error ? error.message : String(error);
      console.error(JSON.stringify({ event: "rss_source_failed", source: source.id, stage, error: errorMessage }));
    } finally {
      console.log(JSON.stringify({ event: "rss_source_summary", source: source.id,
        sourceTier: source.sourceTier, dryRun: !!options.dryRun,
        counts, reasons, oldestPublishedAt, newestPublishedAt, missingDates,
        durationMs: Date.now() - startedAt, error: errorMessage }));
    }
  }
  if (!successfulSources) throw new Error("Nenhuma fonte RSS foi coletada com sucesso.");
  return collected;
}
