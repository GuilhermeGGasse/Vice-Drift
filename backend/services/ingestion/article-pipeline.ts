import type { ArticleCandidate } from "./discovery-types.js";
import { evaluateArticle } from "./article-filter.js";
import { prepareArticle } from "./prepare-article.js";
import { discoveryUrlAliases } from "./url-policy.js";
import {
  InsufficientArticleContentError,
} from "./firecrawl-article.js";

export type ArticleOutcome =
  | "processed"
  | "alreadyComplete"
  | "rejected"
  | "skipped"
  | "prepared";

/** Common coordinator. No chunking/embedding logic belongs here. */
export async function processArticleCandidate(
  candidate: ArticleCandidate,
  options: {
    dryRun?: boolean;
    preview?: boolean;

    /** Only the legacy RSS adapter uses this:
     * collection already registered/filtered the item.
     */
    rssAlreadyAccepted?: boolean;
  } = {}
): Promise<ArticleOutcome> {
  if (candidate.kind !== "article") {
    throw new Error(
      "Página de navegação não pode ser ingerida."
    );
  }

  const registry = options.dryRun
    ? null
    : await import("./ingestion-registry.js");

  const {
    source,
    via,
    url,
  } = candidate;

  const acceptedRss =
    via === "rss" &&
    options.rssAlreadyAccepted;

  let registered = !!acceptedRss;
  let attempted = false;

  const title =
    via === "rss"
      ? candidate.item.title
      : via === "firecrawl"
        ? candidate.scraped.title
        : url;

  const publishedAt =
    via === "rss"
      ? candidate.item.publishedAt
      : null;

  try {
    if (registry && !acceptedRss) {
      const aliases = discoveryUrlAliases(url, via === "rss" ? url : candidate.requestedUrl);

      for (const alias of aliases) {
        const existing =
          await registry.getIngestionItem(alias);

        if (
          existing?.status === "processed" ||
          existing?.status === "rejected" ||
          (
            existing?.status === "failed" &&
            existing.attempts >=
              registry.MAX_INGESTION_ATTEMPTS
          )
        ) {
          console.log(
            JSON.stringify({
              event: "article_skipped",
              source: source.id,
              via,
              url,
              reason: "registry",
              matchedUrl: alias,
            })
          );

          return "skipped";
        }
      }

      await registry.registerIngestionItem({
        source: source.id,
        url,
        title,
        publishedAt,
        status: "seen",
      });

      registered = true;
    }

    // Preserve the RSS prefilter exactly, including summary precedence.
    // Do not replace it with the article body or force a page download
    // for an RSS item already rejected.
    if (
      via === "rss" &&
      !acceptedRss
    ) {
      const decision =
        evaluateArticle(
          candidate.item.title,
          candidate.item.summary
        );

      console.log(
        JSON.stringify({
          event: "article_decision",
          source: source.id,
          via,
          url,
          ...decision,
        })
      );

      await registry?.updateIngestionStatus(
        url,
        decision.accepted
          ? "accepted"
          : "rejected",
        {
          reason: decision.reason,
        }
      );

      if (!decision.accepted) {
        return "rejected";
      }
    }

    if (!options.dryRun) {
      const {
        getArticleEmbeddingState,
      } = await import("./db.js");

      const states = [];
      for (const alias of discoveryUrlAliases(url, via === "rss" ? url : candidate.requestedUrl)) {
        states.push(await getArticleEmbeddingState(alias));
      }
      // An incomplete legacy alias must never be hidden by a complete canonical URL.
      const state = states.includes("legacy-or-partial") ? "legacy-or-partial"
        : states.includes("complete") ? "complete" : "absent";

      if (
        state === "legacy-or-partial"
      ) {
        throw new Error(
          `Embeddings legados ou parciais exigem revisão manual: ${url}`
        );
      }

      if (state === "complete") {
        await registry!.updateIngestionStatus(
          url,
          "processed",
          {
            reason:
              "already-present-in-embeddings",
          }
        );

        return "alreadyComplete";
      }

      await registry!.updateIngestionStatus(
        url,
        via === "rss"
          ? "accepted"
          : "seen",
        {
          incrementAttempts: true,
        }
      );

      attempted = true;
    }

    const prepared =
      await prepareArticle(candidate);

    // Resolve provenance from the trusted source config,
    // never from page claims.
    prepared.article.source =
      source.id;

    prepared.article.sourceTier =
      source.sourceTier;

    if (via !== "rss") {
      const decision =
        evaluateArticle(
          prepared.article.title,
          prepared.filterSummary
        );

      console.log(
        JSON.stringify({
          event: "article_decision",
          source: source.id,
          via,
          url,
          ...decision,
        })
      );

      await registry?.updateIngestionStatus(
        url,
        decision.accepted
          ? "accepted"
          : "rejected",
        {
          reason: decision.reason,
        }
      );

      if (!decision.accepted) {
        return "rejected";
      }
    }

    if (options.dryRun) {
      if (options.preview) console.log(JSON.stringify({ event: "article_preview", via, article: prepared.article }));
      return "prepared";
    }

    const {
      ingestArticle,
    } = await import(
      "./ingest-article.js"
    );

    await ingestArticle(
      prepared.article
    );

    await registry!.updateIngestionStatus(
      url,
      "processed"
    );

    return "processed";
  } catch (error) {
    /*
     * The acquisition itself succeeded, but the resulting
     * article contains no usable material for ingestion.
     *
     * This is a content rejection, not an operational failure.
     */
    if (
      error instanceof
      InsufficientArticleContentError
    ) {
      const message =
        error.message;

      if (registry && registered) {
        try {
          await registry.updateIngestionStatus(
            url,
            "rejected",
            {
              reason:
                "insufficient-article-content",
              lastError:
                message,
            }
          );
        } catch (registryError) {
          console.error(
            JSON.stringify({
              event:
                "article_registry_failed",
              source:
                source.id,
              url,
              error:
                registryError instanceof Error
                  ? registryError.message
                  : String(
                      registryError
                    ),
            })
          );

          /*
           * Content was rejected correctly, but persistence of
           * that state failed. Treat that as an operational error.
           */
          throw registryError;
        }
      }

      console.log(
        JSON.stringify({
          event:
            "article_rejected",
          source:
            source.id,
          via,
          url,
          reason:
            "insufficient-article-content",
          error:
            message,
        })
      );

      return "rejected";
    }

    const message =
      error instanceof Error
        ? error.message
        : String(error);

    if (
      registry &&
      registered
    ) {
      try {
        await registry.updateIngestionStatus(
          url,
          "failed",
          {
            lastError:
              message,
            ...(
              !attempted &&
              via !== "rss"
                ? {
                    incrementAttempts:
                      true,
                  }
                : {}
            ),
          }
        );
      } catch (registryError) {
        console.error(
          JSON.stringify({
            event:
              "article_registry_failed",
            source:
              source.id,
            url,
            error:
              registryError instanceof Error
                ? registryError.message
                : String(
                    registryError
                  ),
          })
        );
      }
    }

    throw error;
  }
}

export async function processArticleCandidates(
  candidates: ArticleCandidate[],
  options: {
    dryRun?: boolean;
    preview?: boolean;
    rssAlreadyAccepted?: boolean;
    delayMs?: number;
    eventPrefix?: string;
  } = {}
) {
  const counts = {
    candidates:
      candidates.length,
    processed: 0,
    alreadyComplete: 0,
    rejected: 0,
    skipped: 0,
    prepared: 0,
    failed: 0,
  };

  for (const candidate of candidates) {
    const startedAt =
      Date.now();

    try {
      counts[
        await processArticleCandidate(
          candidate,
          options
        )
      ]++;
    } catch (error) {
      counts.failed++;

      console.error(
        JSON.stringify({
          event:
            "article_failed",
          source:
            candidate.source.id,
          via:
            candidate.via,
          url:
            candidate.url,
          error:
            error instanceof Error
              ? error.message
              : String(error),
        })
      );
    } finally {
      console.log(
        JSON.stringify({
          event:
            "article_finished",
          url:
            candidate.url,
          durationMs:
            Date.now() -
            startedAt,
        })
      );

      if (
        !options.dryRun &&
        (options.delayMs ?? 2000) > 0
      ) {
        await new Promise(
          (resolve) =>
            setTimeout(
              resolve,
              options.delayMs ??
                2000
            )
        );
      }
    }
  }

  console.log(
    JSON.stringify({
      event:
        `${
          options.eventPrefix ??
          "hybrid"
        }_ingestion_summary`,
      counts,
    })
  );

  return counts;
}