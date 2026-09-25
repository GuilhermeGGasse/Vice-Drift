import FirecrawlApp from "@mendable/firecrawl-js";
import { env } from "../src/config/env.js";

async function main() {
  if (!env.FIRECRAWL_API_KEY) {
    throw new Error(
      "Missing FIRECRAWL_API_KEY"
    );
  }

  const firecrawl = new FirecrawlApp({
    apiKey: env.FIRECRAWL_API_KEY,
  });

  const result = await firecrawl.crawl(
    "https://www.rockstargames.com/newswire?tag=vi",
    {
      limit: 10,

      includePaths: [
        "^/newswire/article/.*",
      ],

      scrapeOptions: {
        formats: ["markdown"],
        onlyMainContent: true,
      },
    }
  );

  console.dir(result, {
    depth: 4,
    maxArrayLength: 20,
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});