import FirecrawlApp from "@mendable/firecrawl-js";

import { env } from "../../src/config/env.js";

const firecrawl = new FirecrawlApp({
  apiKey: env.FIRECRAWL_API_KEY,
});

export interface FirecrawlScrapedArticle {
  url: string;
  title: string;
  description: string;
  content: string;
}

export async function scrapeArticleWithFirecrawl(
  url: string
): Promise<FirecrawlScrapedArticle> {
  if (!env.FIRECRAWL_API_KEY) {
    throw new Error(
      "Missing FIRECRAWL_API_KEY"
    );
  }

  const result =
    await firecrawl.scrapeUrl(url, {
      formats: ["markdown"],
      onlyMainContent: true,
    });

  const content =
    result.markdown?.trim() ?? "";

  if (!content) {
    throw new Error(
      `Firecrawl returned empty content: ${url}`
    );
  }

  const metadata = result.metadata ?? {};

  const title =
    String(
      metadata.title ??
      metadata.ogTitle ??
      ""
    ).trim();

  const description =
    String(
      metadata.description ??
      metadata.ogDescription ??
      ""
    ).trim();

  if (!title) {
    throw new Error(
      `Firecrawl returned article without title: ${url}`
    );
  }

  return {
    url:
      String(
        metadata.sourceURL ??
        metadata.url ??
        url
      ),
    title,
    description,
    content,
  };
}