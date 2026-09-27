import FirecrawlApp from "@mendable/firecrawl-js";

import { env } from "../../src/config/env.js";

import type {
  ArticleCandidate,
} from "./discovery-types.js";

import type {
  ContentSource,
  FirecrawlDiscoveryConfig,
} from "./sources.js";

import {
  decideWebDiscovery,
} from "./web-discovery-decision.js";

import {
  scrapeArticleWithFirecrawl,
} from "./firecrawl.service.js";

import {
  assertAllowedHost,
  discoveryUrlAliases,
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

/** Local policy is authoritative; provider map/search results are not trusted URLs. */
export function allowedFirecrawlUrl(raw: string, config: FirecrawlDiscoveryConfig): string {
  const url = assertAllowedHost(raw, config.allowedHosts ?? [new URL(config.mapUrl).hostname]);
  const path = url.pathname;
  if (/%(?:2f|5c|00|25)/i.test(path)) throw new Error("ambiguous-path");
  const decoded = decodeURIComponent(path);
  if (config.excludedPathPrefixes?.some(prefix => path.startsWith(prefix) || decoded.startsWith(prefix))) {
    throw new Error("path-excluded");
  }
  if (config.allowedPathPrefixes?.length && !config.allowedPathPrefixes.some(prefix =>
    path.startsWith(prefix) && decoded.startsWith(prefix))) throw new Error("path-not-allowed");
  return url.href;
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

  const config = source.firecrawl;
  assertAllowedHost(config.mapUrl, config.allowedHosts ?? [new URL(config.mapUrl).hostname]);
  if (!Number.isSafeInteger(config.limit) || config.limit <= 0 ||
      !Number.isSafeInteger(config.scrapeDelayMs ?? 0) || (config.scrapeDelayMs ?? 0) < 0 ||
      [...(config.allowedPathPrefixes ?? []), ...(config.excludedPathPrefixes ?? [])].some(path => !path.startsWith("/"))) {
    throw new Error("Configuração Firecrawl inválida.");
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

  for (const link of (result.links ?? []).slice(0, config.limit)) {
    const rawUrl = link.url;

    let url: string;

    try {
      url = allowedFirecrawlUrl(rawUrl, config);
    } catch (error) {
      skipped++;
      console.log(JSON.stringify({ event: "firecrawl_discovery_skipped", source: source.id,
        url: rawUrl, reason: error instanceof Error ? error.message : "invalid-url" }));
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

      for (const alias of discoveryUrlAliases(rawUrl, url)) {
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

      hasScraped = true; // Failed requests also consume provider capacity.
      const scraped =
        await scrapeArticleWithFirecrawl(
          url
        );

      const finalUrl = allowedFirecrawlUrl(scraped.url, config);
      if (finalUrl !== url && options.seenUrls.has(finalUrl)) {
        duplicates++;
        continue;
      }
      options.seenUrls.add(finalUrl);
      candidates.push({
        kind:
          "article",
        via:
          "firecrawl",
        source,
        url:
          finalUrl,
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

  console.log(JSON.stringify({ event: "firecrawl_source_summary", source: source.id,
    mapped: result.links?.length ?? 0, considered: Math.min(result.links?.length ?? 0, config.limit),
    candidates: candidates.length, failed, duplicates, rejected, skipped, dryRun: !!options.dryRun }));
  return {
    candidates,
    failed,
    duplicates,
    rejected,
    skipped,
  };
}