import FirecrawlApp from "@mendable/firecrawl-js";
import { env } from "../src/config/env.js";
import {
  filterWebDiscovery,
} from "../services/ingestion/web-discovery-filter.js";

import {
  classifyWebDiscoveryReview,
} from "../services/ingestion/web-discovery-classifier.js";

async function main() {
  if (!env.FIRECRAWL_API_KEY) {
    throw new Error(
      "Missing FIRECRAWL_API_KEY"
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

  for (const link of result.links ?? []) {
    const title = link.title ?? "";
    const description =
      link.description ?? "";

    const preFilter =
      filterWebDiscovery({
        title,
        description,
        url: link.url,
      });

    if (preFilter.decision !== "review") {
      console.log({
        decision: preFilter.decision,
        stage: "deterministic",
        reason: preFilter.reason,
        score:
          preFilter.relevance.score,
        title,
        url: link.url,
      });

      continue;
    }

    const llm =
      await classifyWebDiscoveryReview({
        title,
        description,
        url: link.url,
      });

    console.log({
      decision: llm.decision,
      stage: "llm-review",
      reason: llm.reason,
      originalReason:
        preFilter.reason,
      score:
        preFilter.relevance.score,
      title,
      url: link.url,
    });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});