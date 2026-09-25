import type { CollectedRssItem } from "./rss.js";
import type { ContentSource } from "./sources.js";
import type {
  FirecrawlScrapedArticle,
} from "./firecrawl.service.js";

export type PublishedAtSource =
  | "feed"
  | "page"
  | "fallback";

// Navigation pages deliberately have NO candidate representation here.
export type ArticleCandidate =
  | {
      kind: "article";
      via: "rss";
      source: ContentSource;
      url: string;
      item: CollectedRssItem;
    }
  | {
      kind: "article";
      via: "crawl" | "manual";
      source: ContentSource;
      url: string;
      requestedUrl: string;
      html: string;
    }
  | {
      kind: "article";
      via: "firecrawl";
      source: ContentSource;
      url: string;
      requestedUrl: string;
      scraped: FirecrawlScrapedArticle;
    };