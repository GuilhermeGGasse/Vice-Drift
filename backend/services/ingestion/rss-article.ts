import type { SourceTier } from "./epistemic-types.js";
import * as cheerio from "cheerio";

import { extractArticleContent } from "./article-content.js";
import { normalizeText } from "./normalize-text.js";
import type { CollectedRssItem } from "./rss.js";

const MIN_ARTICLE_CHARS = 300;
const MAX_ARTICLE_CHARS = 100_000;

export interface PreparedArticle {
  source: string;
  sourceTier: SourceTier;
  url: string;
  title: string;
  language: string;
  publishedAt: string;
  content: string;
  status: "verified" | "rumor";
}

function extractFeedHtmlContent(html: string): string {
  const $ = cheerio.load(html);

  const paragraphs = $("p")
    .map((_, element) => $(element).text().trim())
    .get()
    .filter((text) => text.length > 0);

  return normalizeText(
    paragraphs.join("\n\n")
  );
}

export async function prepareRssArticle(
  item: CollectedRssItem
): Promise<PreparedArticle> {
  let content: string;

  if (
    item.source === "gamespot" &&
    item.feedContent.trim()
  ) {
    content = extractFeedHtmlContent(
      item.feedContent
    );
  } else {
    content = await extractArticleContent(
      item.url
    );
  }

  if (!content.trim()) {
    throw new Error(
      `Conteúdo vazio extraído do artigo: ${item.url}`
    );
  }

  if (content.length < MIN_ARTICLE_CHARS) {
    throw new Error(
      `Conteúdo muito curto (${content.length} caracteres): ${item.url}`
    );
  }

  if (content.length > MAX_ARTICLE_CHARS) {
    throw new Error(
      `Conteúdo excessivamente grande (${content.length} caracteres): ${item.url}`
    );
  }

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
    status: item.status,
  };
}