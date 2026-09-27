import { sources, type SourceConfig } from "./sources.js";
import type { SourceTier } from "./epistemic-types.js";
import * as cheerio from "cheerio";

import { extractArticleContent } from "./article-content.js";
import { normalizeText } from "./normalize-text.js";
import type { CollectedRssItem } from "./rss.js";
import type { PublishedAtSource } from "./discovery-types.js";
import { validateArticleContent } from "./article-validation.js";

const MIN_ARTICLE_CHARS = 300;

export interface PreparedArticle {
  source: string;
  sourceTier: SourceTier;
  url: string;
  title: string;
  language: string;
  publishedAt: string;
  /** Preparation/log provenance only; ingestArticle and embedding metadata stay intact. */
  publishedAtSource: PublishedAtSource;
  content: string;
  status: "verified" | "rumor";
}

function extractFeedHtmlContent(html: string): string {
  const $ = cheerio.load(html);
  $("script, style, nav, footer, header, aside").remove();

  const paragraphs = $("p")
    .map((_, element) => $(element).text().trim())
    .get()
    .filter((text) => text.length > 0);

  return normalizeText(
    paragraphs.join("\n\n")
  );
}

export async function prepareRssArticle(
  item: CollectedRssItem,
  source: SourceConfig | undefined = sources.find(source => source.id === item.source),
): Promise<PreparedArticle> {
  let content: string;
  let extractionMethod = "article-html";

  if (
    source?.extraction?.feedContent === "prefer" &&
    item.feedContent.trim()
  ) {
    content = extractFeedHtmlContent(
      item.feedContent
    );
    extractionMethod = "feed-html";
    if (content.length < MIN_ARTICLE_CHARS) {
      console.warn(JSON.stringify({ event: "rss_content_fallback", url: item.url,
        feedChars: content.length, reason: "feed-too-short" }));
      content = await extractArticleContent(item.url, source?.extraction);
      extractionMethod = "article-html-fallback";
    }
  } else {
    content = await extractArticleContent(
      item.url, source?.extraction
    );
  }

  validateArticleContent(content, item.url);

  console.log(JSON.stringify({ event: "rss_article_prepared", url: item.url,
    source: item.source, sourceTier: item.sourceTier, extractionMethod,
    contentChars: content.length, missingPublishedAt: !item.publishedAt,
    publishedAtSource: item.publishedAt == null ? "fallback" : "feed" }));

  return {
    source: item.source,
    sourceTier: item.sourceTier,
    url: item.url,
    title: item.title,
    language: item.language,
    publishedAt:
      item.publishedAt ??
      new Date().toISOString(),
    content,
    publishedAtSource: item.publishedAt == null ? "fallback" : "feed",
    status: item.status,
  };
}
