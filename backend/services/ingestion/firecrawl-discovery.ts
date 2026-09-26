import FirecrawlApp from "@mendable/firecrawl-js";

import { env } from "../../src/config/env.js";

import type {
  ArticleCandidate,
} from "./discovery-types.js";

import type {
  ContentSource,
} from "./sources.js";

import {
  decideWebDiscovery,
} from "./web-discovery-decision.js";

import {
  scrapeArticleWithFirecrawl,
} from "./firecrawl.service.js";

import {
  normalizeDiscoveryUrl,
} from "./url-policy.js";

export interface FirecrawlDiscoveryResult {
  candidates: ArticleCandidate[];
  failed: number;
  duplicates: number;
  rejected: number;
  skipped: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function discoverFirecrawlArticles(
  source: ContentSource,
  options: {
    dryRun?: boolean;
    seenUrls: Set<string>;
  }
): Promise<FirecrawlDiscoveryResult> {
  if (!source.firecrawl) {
    throw new Error(
      `Firecrawl não configurado para ${source.id}.`
    );
  }

  if (!env.FIRECRAWL_API_KEY) {
    throw new Error(
      "Missing FIRECRAWL_API_KEY"
    );
  }

  const firecrawl = new FirecrawlApp({
    apiKey: env.FIRECRAWL_API_KEY,
  });

  const result = await firecrawl.map(
    source.firecrawl.mapUrl,
    {
      search: source.firecrawl.search,
      limit: source.firecrawl.limit,
      sitemap: source.firecrawl.sitemap,
      includeSubdomains:
        source.firecrawl.includeSubdomains,
    }
  );

  const candidates: ArticleCandidate[] = [];

  let failed = 0;
  let duplicates = 0;
  let rejected = 0;
  let skipped = 0;

  let hasScraped = false;

  const registry = options.dryRun
    ? null
    : await import("./ingestion-registry.js");

  for (const link of result.links ?? []) {
    const rawUrl = link.url;

    let url: string;

    try {
      url = normalizeDiscoveryUrl(rawUrl);

      const allowedPathPrefixes =
        source.firecrawl.allowedPathPrefixes;

      if (
        allowedPathPrefixes?.length
      ) {
        const pathname =
          new URL(url).pathname;

        const allowed =
          allowedPathPrefixes.some(
            (prefix) =>
              pathname.startsWith(prefix)
          );

        if (!allowed) {
          skipped++;

          console.log(
            JSON.stringify({
              event:
                "firecrawl_discovery_skipped",
              source:
                source.id,
              url,
              reason:
                "path-not-allowed",
            })
          );

          continue;
        }
      }
    } catch {
      skipped++;
      continue;
    }

    if (options.seenUrls.has(url)) {
      duplicates++;
      continue;
    }

    options.seenUrls.add(url);

    /*
     * Important: check terminal registry states BEFORE
     * spending a Firecrawl scrape credit.
     */
    if (registry) {
      let terminal = false;

      for (const alias of new Set([
        rawUrl,
        url,
      ])) {
        const existing =
          await registry.getIngestionItem(
            alias
          );

        if (
          existing?.status === "processed" ||
          existing?.status === "rejected" ||
          (
            existing?.status === "failed" &&
            existing.attempts >=
              registry.MAX_INGESTION_ATTEMPTS
          )
        ) {
          terminal = true;

          console.log(
            JSON.stringify({
              event:
                "firecrawl_discovery_skipped",
              source:
                source.id,
              url,
              reason:
                "registry",
              matchedUrl:
                alias,
            })
          );

          break;
        }
      }

      if (terminal) {
        skipped++;
        continue;
      }
    }

    const candidate = {
      title:
        link.title ?? "",
      description:
        link.description ?? "",
      url,
    };

    try {
      const decision =
        await decideWebDiscovery(
          candidate
        );

      console.log(
        JSON.stringify({
          event:
            "firecrawl_discovery_decision",
          source:
            source.id,
          url,
          approved:
            decision.approved,
          stage:
            decision.stage,
          reason:
            decision.reason,
        })
      );

      if (!decision.approved) {
        rejected++;
        continue;
      }

      const scrapeDelayMs =
        source.firecrawl.scrapeDelayMs ?? 0;

      if (
        hasScraped &&
        scrapeDelayMs > 0
      ) {
        await sleep(
          scrapeDelayMs
        );
      }

      const scraped =
        await scrapeArticleWithFirecrawl(
          url
        );

      hasScraped = true;

      candidates.push({
        kind:
          "article",
        via:
          "firecrawl",
        source,
        url:
          scraped.url,
        requestedUrl:
          rawUrl,
        scraped,
      });
    } catch (error) {
      failed++;

      console.error(
        JSON.stringify({
          event:
            "firecrawl_discovery_failed",
          source:
            source.id,
          url,
          error:
            error instanceof Error
              ? error.message
              : String(error),
        })
      );
    }
  }

  return {
    candidates,
    failed,
    duplicates,
    rejected,
    skipped,
  };
}