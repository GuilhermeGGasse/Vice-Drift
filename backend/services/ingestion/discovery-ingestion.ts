// services/ingestion/discovery-ingestion.ts
import {
  sources as configuredSources,
  hasRss,
  type ContentSource,
} from "./sources.js";

import {
  discoverRssArticles,
} from "./rss.js";

import {
  discoverCrawlArticles,
} from "./crawl.js";

import {
  processArticleCandidates,
} from "./article-pipeline.js";

import {
  createCrawlHttp,
} from "./crawl-http.js";

import {
  crawlPageKind,
  DiscoverySkip,
  normalizeDiscoveryUrl,
  validateCrawlConfig,
} from "./url-policy.js";

import type {
  ArticleCandidate,
} from "./discovery-types.js";

import {
  scrapeArticleWithFirecrawl,
} from "./firecrawl.service.js";

export async function runHybridIngestion(
  options: {
    dryRun?: boolean;
    preview?: boolean;
    sources?: ContentSource[];
  } = {}
) {
  const sources =
    options.sources ?? configuredSources;

  if (
    new Set(
      sources.map(
        (source) => source.id
      )
    ).size !== sources.length
  ) {
    throw new Error(
      "IDs de fonte duplicados."
    );
  }

  const seenUrls =
    new Set<string>();

  const totals = {
    candidates: 0,
    processed: 0,
    alreadyComplete: 0,
    rejected: 0,
    skipped: 0,
    prepared: 0,
    failed: 0,
    discoveryFailures: 0,
    discoveryRejected: 0,
    duplicates: 0,
  };

  async function consume(
    candidates: ArticleCandidate[]
  ) {
    const counts =
      await processArticleCandidates(
        candidates,
        {
          dryRun: options.dryRun,
          preview: options.preview,
          eventPrefix:
            "discovery_batch",
        }
      );

    for (
      const key of Object.keys(
        counts
      ) as (
        keyof typeof counts
      )[]
    ) {
      totals[key] += counts[key];
    }
  }

  /*
   * 1. RSS discovery runs first.
   *
   * Crawling is explicit per source,
   * never activated because a feed was
   * small or had low acceptance.
   */
  for (
    const source of
    sources.filter(hasRss)
  ) {
    try {
      const candidates:
        ArticleCandidate[] = [];

      for (
        const candidate of
        await discoverRssArticles(
          source
        )
      ) {
        let key: string;

        try {
          key =
            normalizeDiscoveryUrl(
              candidate.url
            );
        } catch {
          totals.skipped++;
          continue;
        }

        if (seenUrls.has(key)) {
          totals.duplicates++;
          continue;
        }

        seenUrls.add(key);
        candidates.push(candidate);
      }

      await consume(candidates);
    } catch (error) {
      totals.discoveryFailures++;

      console.error(
        JSON.stringify({
          event:
            "discovery_failed",
          source: source.id,
          via: "rss",
          error:
            error instanceof Error
              ? error.message
              : String(error),
        })
      );
    }
  }

  /*
   * 2. Firecrawl discovery.
   *
   * Used only for sources that explicitly
   * declare source.firecrawl.
   *
   * Firecrawl map discovers candidates,
   * ViceDrift decides relevance, and only
   * approved URLs are scraped.
   */
  for (const source of sources) {
    if (!source.firecrawl) {
      continue;
    }

    try {
      const { discoverFirecrawlArticles } = await import("./firecrawl-discovery.js");
      const result =
        await discoverFirecrawlArticles(
          source,
          {
            dryRun:
              options.dryRun,
            seenUrls,
          }
        );

      totals.discoveryFailures +=
        result.failed;

      totals.discoveryRejected += result.rejected;
      totals.duplicates +=
        result.duplicates;

      totals.skipped +=
        result.skipped;

      await consume(
        result.candidates
      );
    } catch (error) {
      totals.discoveryFailures++;

      console.error(
        JSON.stringify({
          event:
            "discovery_failed",
          source: source.id,
          via: "firecrawl",
          error:
            error instanceof Error
              ? error.message
              : String(error),
        })
      );
    }
  }

  /*
   * 3. Legacy controlled HTTP crawling.
   *
   * Do not run it for a source that already
   * uses Firecrawl in the same ingestion
   * cycle.
   */
  for (const source of sources) {
    if (!source.crawl) {
      continue;
    }

    if (source.firecrawl) {
      continue;
    }

    try {
      const result =
        await discoverCrawlArticles(
          source,
          {
            dryRun:
              options.dryRun,
            seenUrls,
          }
        );

      totals.discoveryFailures +=
        result.failed;

      await consume(
        result.candidates
      );
    } catch (error) {
      totals.discoveryFailures++;

      console.error(
        JSON.stringify({
          event:
            "discovery_failed",
          source: source.id,
          via: "crawl",
          error:
            error instanceof Error
              ? error.message
              : String(error),
        })
      );
    }
  }

  console.log(
    JSON.stringify({
      event:
        "discovery_summary",
      dryRun:
        !!options.dryRun,
      totals,
    })
  );

  return totals;
}

/**
 * A manual URL is a single candidate,
 * not a seed or a bypass of robots/filters.
 */
export async function ingestManualUrl(
  source: ContentSource,
  raw: string,
  options: {
    dryRun?: boolean;
    preview?: boolean;
  } = {}
) {
  const url = normalizeDiscoveryUrl(raw);

  const registry =
    options.dryRun
      ? null
      : await import(
        "./ingestion-registry.js"
      );

  if (registry) {
    for (
      const key of new Set([
        url,
        raw,
      ])
    ) {
      const item =
        await registry.getIngestionItem(
          key
        );

      if (
        item?.status ===
        "processed" ||
        item?.status ===
        "rejected" ||
        (
          item?.status ===
          "failed" &&
          item.attempts >=
          registry
            .MAX_INGESTION_ATTEMPTS
        )
      ) {
        console.log(
          JSON.stringify({
            event:
              "manual_skipped",
            url,
            reason: "registry",
          })
        );

        return {
          failed: 0,
          skipped: 1,
        };
      }
    }
  }

  // Se a fonte utiliza Firecrawl, fazemos a extração via navegador protegido
  if (source.firecrawl) {
    try {
      const scraped =
        await scrapeArticleWithFirecrawl(
          url
        );

      return processArticleCandidates(
        [
          {
            kind: "article",
            via: "firecrawl",
            source,
            url: scraped.url || url,
            requestedUrl: raw,
            scraped,
          },
        ],
        {
          dryRun:
            options.dryRun,
          preview: options.preview,
          eventPrefix:
            "manual",
        }
      );
    } catch (error) {
      if (registry) {
        const message =
          error instanceof Error
            ? error.message
            : String(error);

        try {
          await registry
            .registerIngestionItem({
              source: source.id,
              url,
              title: url,
              publishedAt: null,
              status: "seen",
            });

          await registry
            .updateIngestionStatus(
              url,
              "failed",
              {
                lastError: message,
                incrementAttempts: true,
              }
            );
        } catch {}
      }

      throw error;
    }
  }

  // Fallback para o método tradicional via controlled HTTP crawl
  if (
    !source.crawl ||
    !source.extraction
  ) {
    throw new Error(
      "URL manual exige política de host/caminho e extrator configurados."
    );
  }

  validateCrawlConfig(
    source.crawl
  );

  if (
    crawlPageKind(
      url,
      source.crawl
    ) !== "article"
  ) {
    throw new Error(
      "URL manual não é um caminho de artigo permitido."
    );
  }

  let fetched: {
    url: string;
    html: string;
  };

  try {
    fetched =
      await createCrawlHttp(
        source.crawl
      ).getPage(url);

    if (
      crawlPageKind(
        fetched.url,
        source.crawl
      ) !== "article"
    ) {
      throw new Error(
        "URL manual redirecionou para navegação."
      );
    }
  } catch (error) {
    if (
      registry &&
      !(
        error instanceof
        DiscoverySkip
      )
    ) {
      const message =
        error instanceof Error
          ? error.message
          : String(error);

      try {
        await registry
          .registerIngestionItem({
            source:
              source.id,
            url,
            title: url,
            publishedAt: null,
            status: "seen",
          });

        await registry
          .updateIngestionStatus(
            url,
            "failed",
            {
              lastError:
                message,
              incrementAttempts:
                true,
            }
          );
      } catch {}
    }

    throw error;
  }

  return processArticleCandidates(
    [
      {
        kind: "article",
        via: "manual",
        source,
        url: fetched.url,
        requestedUrl: raw,
        html: fetched.html,
      },
    ],
    {
      dryRun:
        options.dryRun,
      preview: options.preview,
      eventPrefix:
        "manual",
    }
  );
}