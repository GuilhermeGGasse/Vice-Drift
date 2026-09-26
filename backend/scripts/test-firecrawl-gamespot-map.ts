import FirecrawlApp from "@mendable/firecrawl-js";
import { env } from "../src/config/env.js";
import {
  decideWebDiscovery,
} from "../services/ingestion/web-discovery-decision.js";
import {
  scrapeArticleWithFirecrawl,
} from "../services/ingestion/firecrawl.service.js";

async function main() {
  if (!env.FIRECRAWL_API_KEY) {
    throw new Error(
      "Missing FIRECRAWL_API_KEY"
    );
  }

  const firecrawl =
    new FirecrawlApp({
      apiKey:
        env.FIRECRAWL_API_KEY,
    });

  const result =
    await firecrawl.map(
      "https://www.gamespot.com",
      {
        search:
          "Grand Theft Auto VI",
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
      description:
        link.description ?? "",
      url: link.url,
    };

    const decision =
      await decideWebDiscovery(
        candidate
      );

    console.log({
      approved:
        decision.approved,
      stage:
        decision.stage,
      reason:
        decision.reason,
      title:
        candidate.title,
      url:
        candidate.url,
    });

    if (!decision.approved) {
      continue;
    }

    // For this first GameSpot test,
    // scrape only editorial articles.
    if (
      !candidate.url.includes(
        "/articles/"
      )
    ) {
      continue;
    }

    if (
      scrapedCount >=
      MAX_SCRAPES
    ) {
      continue;
    }

    const scraped =
      await scrapeArticleWithFirecrawl(
        candidate.url
      );

    scrapedCount++;

    console.log({
      scraped: true,
      title:
        scraped.title,
      description:
        scraped.description,
      contentLength:
        scraped.content.length,
      preview:
        scraped.content.slice(
          0,
          500
        ),
      url:
        scraped.url,
    });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});