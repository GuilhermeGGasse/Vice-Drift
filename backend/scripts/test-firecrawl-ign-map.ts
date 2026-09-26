import FirecrawlApp from "@mendable/firecrawl-js";
import { env } from "../src/config/env.js";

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
      "https://www.ign.com",
      {
        search:
          "Grand Theft Auto VI",
        limit: 50,
        sitemap:
          "include",
        includeSubdomains:
          false,
      }
    );

  for (
    const link of
      result.links ?? []
  ) {
    console.log({
      title:
        link.title,
      description:
        link.description,
      url:
        link.url,
    });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});