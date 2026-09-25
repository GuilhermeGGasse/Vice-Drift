import FirecrawlApp from "@mendable/firecrawl-js";

import { env } from "../src/config/env.js";

import {
  decideWebDiscovery,
} from "../services/ingestion/web-discovery-decision.js";

import {
  scrapeArticleWithFirecrawl,
} from "../services/ingestion/firecrawl.service.js";

import type {
  ArticleCandidate,
} from "../services/ingestion/discovery-types.js";

import {
  processArticleCandidate,
} from "../services/ingestion/article-pipeline.js";

import {
  sources,
} from "../services/ingestion/sources.js";

async function main() {
  if (!env.FIRECRAWL_API_KEY) {
    throw new Error(
      "Missing FIRECRAWL_API_KEY"
    );
  }

  const source = sources.find(
    (source) => source.id === "rockstar"
  );

  if (!source) {
    throw new Error(
      "Rockstar source not configured"
    );
  }

  const firecrawl = new FirecrawlApp({
    apiKey: env.FIRECRAWL_API_KEY,
  });

  const result = await firecrawl.map(
    "https://www.rockstargames.com/newswire",
    {
      search: "Grand Theft Auto VI",
      limit: 50,
      sitemap: "include",
      includeSubdomains: false,
    }
  );

  let scrapedCount = 0;

  const MAX_SCRAPES = 1;

  for (const link of result.links ?? []) {
    const candidate = {
      title: link.title ?? "",
      description: link.description ?? "",
      url: link.url,
    };

    const decision =
      await decideWebDiscovery(candidate);

    console.log({
      approved: decision.approved,
      stage: decision.stage,
      reason: decision.reason,
      title: candidate.title,
      url: candidate.url,
    });

    if (!decision.approved) {
      continue;
    }

    if (scrapedCount >= MAX_SCRAPES) {
      console.log({
        skippedScrape: true,
        reason: "test-scrape-limit",
        title: candidate.title,
        url: candidate.url,
      });

      continue;
    }

    const scraped =
      await scrapeArticleWithFirecrawl(
        candidate.url
      );

    const articleCandidate:
      ArticleCandidate = {
      kind: "article",
      via: "firecrawl",
      source,
      url: scraped.url,
      requestedUrl: candidate.url,
      scraped,
    };

    const outcome =
      await processArticleCandidate(
        articleCandidate,
        {
          dryRun: false,
        }
      );

    scrapedCount++;

    console.log({
      pipeline: true,
      outcome,
      title: scraped.title,
      url: scraped.url,
    });
  }

  console.log({
    testSummary: {
      scrapedCount,
      maxScrapes: MAX_SCRAPES,
    },
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});