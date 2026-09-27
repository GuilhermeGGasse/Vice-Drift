import { cleanMarkdown } from "./markdown-cleaners.js";
import { sources, type SourceConfig } from "./sources.js";
import type {
  FirecrawlScrapedArticle,
} from "./firecrawl.service.js";

export interface PreparedFirecrawlArticle {
  url: string;
  title: string;
  description: string;
  content: string;
}

export class InsufficientArticleContentError
  extends Error {
  constructor(message: string) {
    super(message);
    this.name =
      "InsufficientArticleContentError";
  }
}

export function prepareFirecrawlArticle(
  article: FirecrawlScrapedArticle,
  source?: SourceConfig | string
): PreparedFirecrawlArticle {
  const originalLength =
    article.content.trim().length;

  const title =
    article.title.trim();

  const description =
    article.description.trim();

  // String IDs remain supported for existing diagnostic callers.
  const config = typeof source === "string" ? sources.find(candidate => candidate.id === source) : source;
  const content = cleanMarkdown(article.content, config?.extraction?.cleanerRules);

  if (!title) {
    throw new Error(
      `Firecrawl article missing title: ${article.url}`
    );
  }

  if (!content) {
    throw new InsufficientArticleContentError(
      `Firecrawl article has no usable content after cleaning: ${article.url} (originalChars=${originalLength})`
    );
  }

  return {
    url: article.url,
    title,
    description,
    content,
  };
}