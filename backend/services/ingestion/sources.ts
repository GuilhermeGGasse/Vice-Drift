import type { SourceTier } from "./epistemic-types.js";

export interface SourceConfig {
  sourceTier: SourceTier;
  id: string;
  name: string;
  language: string;
  defaultStatus: "verified" | "rumor";

  extraction?: {
    contentSelector: string;
    titleSelector?: string;
  };

  crawl?: CrawlConfig;

  firecrawl?: FirecrawlDiscoveryConfig;
}

export interface CrawlConfig {
  startUrls: string[];

  /** Exact hosts, including www aliases only when explicitly configured. */
  allowedHosts: string[];

  /** Anchored path patterns: * matches any characters; $ anchors the end. */
  navigationPaths: string[];
  articlePaths: string[];
  excludePaths: string[];

  maxDepth: number;
  maxPages: number;
  maxQueueSize: number;
  concurrency: number;
  delayMs: number;
  maxDurationMs: number;
  cooldownMs: number;
}

export interface FirecrawlDiscoveryConfig {
  mapUrl: string;
  search: string;
  limit: number;
  sitemap: "include" | "skip" | "only";
  includeSubdomains: boolean;

  allowedPathPrefixes?: string[];

  scrapeDelayMs?: number;
}

export interface RssSource extends SourceConfig {
  feedUrl: string;
}

export type ContentSource =
  | RssSource
  | (SourceConfig & {
    crawl: CrawlConfig;
    feedUrl?: undefined;
  });

export function hasRss(
  source: ContentSource
): source is RssSource {
  return (
    typeof source.feedUrl === "string" &&
    source.feedUrl.trim().length > 0
  );
}

export const sources: ContentSource[] = [
  {
    id: "gamespot",
    name: "GameSpot",
    sourceTier: "high",
    feedUrl: "https://www.gamespot.com/feeds/news/",
    language: "en-US",
    defaultStatus: "verified",

    firecrawl: {
      mapUrl: "https://www.gamespot.com",
      search: "Grand Theft Auto VI",
      limit: 50,
      sitemap: "include",
      includeSubdomains: false,

      allowedPathPrefixes: [
        "/articles/",
      ],

      scrapeDelayMs: 7000,
    },
  },

  {
    id: "rockstar",
    name: "Rockstar Games",
    sourceTier: "primary",
    language: "en-US",
    defaultStatus: "verified",

    firecrawl: {
      mapUrl: "https://www.rockstargames.com/newswire",
      search: "Grand Theft Auto VI",
      limit: 50,
      sitemap: "include",
      includeSubdomains: false,
    },

    crawl: {
      startUrls: [
        "https://www.rockstargames.com/newswire?tag=vi",
      ],

      allowedHosts: [
        "www.rockstargames.com",
      ],

      navigationPaths: [
        "/newswire$",
      ],

      articlePaths: [
        "/newswire/article/*",
      ],

      excludePaths: [],

      maxDepth: 1,
      maxPages: 10,
      maxQueueSize: 30,
      concurrency: 1,
      delayMs: 1000,
      maxDurationMs: 30000,
      cooldownMs: 3600000,
    },

    extraction: {
      titleSelector:
        '[data-context="newswire-article"] h1[data-context="newswire-title"]',

      contentSelector:
        '[data-context="newswire-article"] span[class^="rockstargames-modules-core-newswire-article"]',
    },
  },
];

/**
 * Backward-compatible RSS view;
 * existing collectors/scripts retain their contract.
 */
export const rssSources: RssSource[] =
  sources.filter(hasRss);