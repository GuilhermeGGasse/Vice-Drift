import { DEFAULT_MARKDOWN_RULES, type MarkdownCleanerRule } from "./markdown-cleaners.js";
import type { SourceTier } from "./epistemic-types.js";

export interface SourceConfig {
  sourceTier: SourceTier;
  id: string;
  name: string;
  language: string;
  defaultStatus: "verified" | "rumor";

  extraction?: ExtractionConfig;

  crawl?: CrawlConfig;

  firecrawl?: FirecrawlDiscoveryConfig;
}

export interface ExtractionConfig {
  contentSelector?: string;
  titleSelector?: string;

  /** Prefer full RSS paragraphs; short bodies still fall back to article HTML. */
  feedContent?: "prefer" | "ignore";

  /** Replaces default ordered Markdown rules; [] disables optional cleaning. */
  cleanerRules?: readonly MarkdownCleanerRule[];

  /** Domain lookup for legacy URL-only extraction callers. */
  hosts?: string[];
  includeSubdomains?: boolean;

  /** Elements removed from the selected HTML article body before text extraction. */
  removeSelectors?: readonly string[];
}
// Compatibility for existing IGN URL-only scripts; not an activated source.
export const legacyHtmlExtractors: ExtractionConfig[] = [
  { hosts: ["ign.com"], includeSubdomains: true, contentSelector: ".article-content p" },
];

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

  maxHtmlBytes?: number;
}

export interface FirecrawlDiscoveryConfig {
  mapUrl: string;
  search: string;
  limit: number;
  sitemap: "include" | "skip" | "only";
  includeSubdomains: boolean;

  allowedHosts?: string[];
  allowedPathPrefixes?: string[];
  excludedPathPrefixes?: string[];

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
  })
  | (SourceConfig & { firecrawl: FirecrawlDiscoveryConfig; feedUrl?: undefined });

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

    extraction: {
      hosts: ["gamespot.com"], includeSubdomains: true,
      contentSelector: ".entry-content p", feedContent: "prefer",
      cleanerRules: [...DEFAULT_MARKDOWN_RULES, "skip-content-link", "advertisement-lines", "author-footer"],
    },

    firecrawl: {
      mapUrl: "https://www.gamespot.com",
      allowedHosts: ["www.gamespot.com", "gamespot.com"],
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
      allowedHosts: ["www.rockstargames.com"],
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
  {
    id: "pcgamer",
    name: "PC Gamer",
    sourceTier: "high",
    language: "en-US",
    defaultStatus: "verified",

    extraction: {
      hosts: [
        "pcgamer.com",
      ],
      includeSubdomains: true,

      titleSelector: "h1",
      contentSelector: "#article-body",

      removeSelectors: [
        "#utility-bar",
        ".newsletter-form__wrapper--inbodyContent",
        'div[class~="my-6"][class~="w-full"][class~="overflow-hidden"][class~="rounded-[10px]"][class~="lg:my-8"]',
        ".ecom-root",
      ],
    },

    crawl: {
      startUrls: [
        "https://www.pcgamer.com/grand-theft-auto-6",
      ],

      allowedHosts: [
        "www.pcgamer.com",
        "pcgamer.com",
      ],

      navigationPaths: [
        "/grand-theft-auto-6$",
        "/grand-theft-auto-6/page/*",
      ],

      articlePaths: [
        "/games/grand-theft-auto/*",
      ],

      excludePaths: [],

      maxDepth: 2,
      maxPages: 10,
      maxQueueSize: 30,
      concurrency: 1,
      delayMs: 1500,
      maxDurationMs: 30000,
      cooldownMs: 3600000,

      maxHtmlBytes: 5_000_000,
    },
  },
  {
    id: "kotaku",
    name: "Kotaku",
    sourceTier: "high",
    language: "en-US",
    defaultStatus: "verified",

    extraction: {
      hosts: ["kotaku.com"],
      includeSubdomains: true,
      titleSelector: "h1.entry-title",
      contentSelector: "div.entry-content",
      removeSelectors: [
        ".twitter-tweet",
        'div.not-prose:has(> div.aspect-video > cnx.cnx-main-container)',
        "[data-openweb-ad]",
        ".od-wrapper",
        "iframe",
      ],
    },

    crawl: {
      startUrls: [
        "https://kotaku.com/tag/grand-theft-auto-6",
      ],
      allowedHosts: ["www.kotaku.com", "kotaku.com"],
      navigationPaths: [
        "/tag/grand-theft-auto-6",
      ],
      articlePaths: [
        "/*-200*$",
      ],
      excludePaths: [],
      maxDepth: 2,
      maxPages: 10,
      maxQueueSize: 30,
      concurrency: 1,
      delayMs: 1500,
      maxDurationMs: 30000,
      cooldownMs: 3600000,
      maxHtmlBytes: 5_000_000,
    },
  },
  {
    id: "ign",
    name: "IGN",
    sourceTier: "high",
    feedUrl: "https://www.ign.com/rss/v2/articles/feed",
    //feedUrl: "https://feeds.feedburner.com/ign/games-all",
    language: "en-US",
    defaultStatus: "verified",

    extraction: {
      hosts: ["ign.com"],
      includeSubdomains: true,
      titleSelector: "h1",
      contentSelector: ".article-content",
      feedContent: "prefer",
      removeSelectors: [
        ".social-embed",
        ".related-content",
        "iframe",
        "script",
        "style",
      ],
      cleanerRules: [...DEFAULT_MARKDOWN_RULES, "skip-content-link", "advertisement-lines"],
    },

    crawl: {
      startUrls: [
        "https://www.ign.com/games/grand-theft-auto-6",
      ],
      allowedHosts: [
        "www.ign.com",
        "ign.com",
      ],
      navigationPaths: [
        "/games/grand-theft-auto-6$",
      ],
      articlePaths: [
        "/articles/*",
      ],
      excludePaths: [],
      maxDepth: 2,
      maxPages: 10,
      maxQueueSize: 30,
      concurrency: 1,
      delayMs: 1500,
      maxDurationMs: 30000,
      cooldownMs: 3600000,
      maxHtmlBytes: 5_000_000,
    },
  },
  {
    id: "eurogamer",
    name: "Eurogamer",
    sourceTier: "high",
    feedUrl: "https://www.eurogamer.net/feed",
    language: "en-US",
    defaultStatus: "verified",

    extraction: {
      hosts: ["eurogamer.net"],
      includeSubdomains: true,
      titleSelector: "h1",
      contentSelector: "article",
      feedContent: "prefer",
      removeSelectors: [
        ".social-embed",
        ".related-content",
        "iframe",
        "script",
        "style",
      ],
      cleanerRules: [...DEFAULT_MARKDOWN_RULES, "skip-content-link", "advertisement-lines"],
    },

    crawl: {
      startUrls: [
        "https://www.eurogamer.net",
      ],
      allowedHosts: [
        "www.eurogamer.net",
        "eurogamer.net",
      ],
      navigationPaths: [
        "/$",
      ],
      articlePaths: [
        "/*",
      ],
      excludePaths: [],
      maxDepth: 1,
      maxPages: 5,
      maxQueueSize: 20,
      concurrency: 1,
      delayMs: 1500,
      maxDurationMs: 30000,
      cooldownMs: 3600000,
      maxHtmlBytes: 5_000_000,
    },
  },
  {
    id: "gematsu",
    name: "Gematsu",
    sourceTier: "high",
    feedUrl: "https://www.gematsu.com/feed",
    language: "en-US",
    defaultStatus: "verified",

    extraction: {
      hosts: ["gematsu.com"],
      includeSubdomains: true,
      titleSelector: "h1.entry-title",
      contentSelector: "div.entry-content",
      feedContent: "prefer",
      removeSelectors: [
        ".sharedaddy",
        ".jp-relatedposts",
        "iframe",
        "script",
        "style",
      ],
      cleanerRules: [...DEFAULT_MARKDOWN_RULES, "skip-content-link", "advertisement-lines"],
    },

    crawl: {
      startUrls: [
        "https://www.gematsu.com",
      ],
      allowedHosts: [
        "www.gematsu.com",
        "gematsu.com",
      ],
      navigationPaths: [
        "/$",
      ],
      articlePaths: [
        "/*/*/*",
      ],
      excludePaths: [],
      maxDepth: 1,
      maxPages: 5,
      maxQueueSize: 20,
      concurrency: 1,
      delayMs: 1500,
      maxDurationMs: 30000,
      cooldownMs: 3600000,
      maxHtmlBytes: 5_000_000,
    },
  },
  /*
  {
    id: "famitsu",
    name: "Famitsu",
    sourceTier: "high",
    feedUrl: "https://feeder.co/discover/92d3d13fb1/famitsu-com", // ou feed oficial correspondente
    language: "ja", // Nativo em japonês; o pipeline traduz automaticamente para o inglês
    defaultStatus: "verified",

    extraction: {
      hosts: ["famitsu.com"],
      includeSubdomains: true,
      titleSelector: "h1",
      contentSelector: "article",
      feedContent: "prefer",
      removeSelectors: [
        "iframe",
        "script",
        "style",
      ],
      cleanerRules: [...DEFAULT_MARKDOWN_RULES],
    },

    crawl: {
      startUrls: [
        "https://www.famitsu.com",
      ],
      allowedHosts: [
        "www.famitsu.com",
        "famitsu.com",
      ],
      navigationPaths: [
        "/$",
      ],
      articlePaths: [
        "/news/*",
      ],
      excludePaths: [],
      maxDepth: 1,
      maxPages: 5,
      maxQueueSize: 20,
      concurrency: 1,
      delayMs: 1500,
      maxDurationMs: 30000,
      cooldownMs: 3600000,
      maxHtmlBytes: 5_000_000,
    },
  },*/
  {
    id: "playground",
    name: "Playground.ru",
    sourceTier: "high",
    feedUrl: "https://www.playground.ru/rss/news.xml",
    language: "ru", // Nativo em russo; traduzido automaticamente pelo pipeline para o inglês
    defaultStatus: "verified",

    extraction: {
      hosts: ["playground.ru"],
      includeSubdomains: true,
      titleSelector: "h1",
      contentSelector: "div.article-text, div.blog-content, div.content, div.text-container, article div.text",
      feedContent: "prefer",
      removeSelectors: [
        ".social-buttons",
        ".advertisement",
        "iframe",
        "script",
        "style",
      ],
      cleanerRules: [...DEFAULT_MARKDOWN_RULES, "skip-content-link", "advertisement-lines"],
    },

    crawl: {
      startUrls: [
        "https://www.playground.ru",
      ],
      allowedHosts: [
        "www.playground.ru",
        "playground.ru",
      ],
      navigationPaths: [
        "/$",
      ],
      articlePaths: [
        "/*/*",
      ],
      excludePaths: [],
      maxDepth: 1,
      maxPages: 5,
      maxQueueSize: 20,
      concurrency: 1,
      delayMs: 1500,
      maxDurationMs: 30000,
      cooldownMs: 3600000,
      maxHtmlBytes: 5_000_000,
    },
  },
  {
    id: "vgc",
    name: "Video Games Chronicle",
    sourceTier: "high",
    feedUrl: "https://www.videogameschronicle.com/feed/",
    language: "en-US",
    defaultStatus: "verified",

    extraction: {
      hosts: ["videogameschronicle.com"],
      includeSubdomains: true,
      titleSelector: "h1.entry-title",
      contentSelector: "div.entry-content",
      feedContent: "prefer",
      removeSelectors: [
        ".sharedaddy",
        ".jp-relatedposts",
        "iframe",
        "script",
        "style",
      ],
      cleanerRules: [...DEFAULT_MARKDOWN_RULES, "skip-content-link", "advertisement-lines"],
    },

    crawl: {
      startUrls: [
        "https://www.videogameschronicle.com",
      ],
      allowedHosts: [
        "www.videogameschronicle.com",
        "videogameschronicle.com",
      ],
      navigationPaths: [
        "/$",
      ],
      articlePaths: [
        "/*/*/*",
      ],
      excludePaths: [],
      maxDepth: 1,
      maxPages: 5,
      maxQueueSize: 20,
      concurrency: 1,
      delayMs: 1500,
      maxDurationMs: 30000,
      cooldownMs: 3600000,
      maxHtmlBytes: 5_000_000,
    },
  },
  {
    id: "stopgame",
    name: "StopGame.ru",
    sourceTier: "high",
    feedUrl: "https://rss.stopgame.ru/rss_news.xml", // Feed RSS principal do StopGame
    language: "ru",
    defaultStatus: "verified",

    extraction: {
      hosts: ["stopgame.ru"],
      includeSubdomains: true,
      titleSelector: "h1",
      contentSelector: "div.article-content, div.story-body, article",
      feedContent: "prefer",
      removeSelectors: [
        ".social-buttons",
        "iframe",
        "script",
        "style",
      ],
      cleanerRules: [...DEFAULT_MARKDOWN_RULES, "skip-content-link", "advertisement-lines"],
    },

    crawl: {
      startUrls: [
        "https://stopgame.ru",
      ],
      allowedHosts: [
        "www.stopgame.ru",
        "stopgame.ru",
      ],
      navigationPaths: [
        "/$",
      ],
      articlePaths: [
        "/news/*",
      ],
      excludePaths: [],
      maxDepth: 1,
      maxPages: 5,
      maxQueueSize: 20,
      concurrency: 1,
      delayMs: 1500,
      maxDurationMs: 30000,
      cooldownMs: 3600000,
      maxHtmlBytes: 5_000_000,
    },
  },
  {
    id: "adrenaline",
    name: "Adrenaline",
    sourceTier: "high",
    feedUrl: "https://www.adrenaline.com.br/feed/",
    language: "pt-BR", // Português do Brasil; sem custos de tradução
    defaultStatus: "verified",

    extraction: {
      hosts: ["adrenaline.com.br"],
      includeSubdomains: true,
      titleSelector: "h1.entry-title, h1",
      contentSelector: "div.entry-content, div.post-content, article",
      feedContent: "prefer",
      removeSelectors: [
        ".social-share",
        ".sharedaddy",
        "iframe",
        "script",
        "style",
      ],
      cleanerRules: [...DEFAULT_MARKDOWN_RULES, "skip-content-link", "advertisement-lines"],
    },

    crawl: {
      startUrls: [
        "https://www.adrenaline.com.br",
      ],
      allowedHosts: [
        "www.adrenaline.com.br",
        "adrenaline.com.br",
      ],
      navigationPaths: [
        "/$",
      ],
      articlePaths: [
        "/*/*/*",
      ],
      excludePaths: [],
      maxDepth: 1,
      maxPages: 5,
      maxQueueSize: 20,
      concurrency: 1,
      delayMs: 1500,
      maxDurationMs: 30000,
      cooldownMs: 3600000,
      maxHtmlBytes: 5_000_000,
    },
  },
  {
    id: "exame",
    name: "Exame",
    sourceTier: "high",
    language: "pt-BR",
    defaultStatus: "verified",

    firecrawl: {
      mapUrl: "https://exame.com",
      allowedHosts: ["www.exame.com", "exame.com"],
      search: "Grand Theft Auto VI",
      limit: 10,
      sitemap: "include",
      includeSubdomains: false,
    },
  },
  {
    id: "comboinfinito",
    name: "Combo Infinito",
    sourceTier: "high",
    language: "pt-BR",
    defaultStatus: "verified",

    firecrawl: {
      mapUrl: "https://www.comboinfinito.com.br",
      allowedHosts: ["www.comboinfinito.com.br", "comboinfinito.com.br"],
      search: "Grand Theft Auto VI",
      limit: 10,
      sitemap: "include",
      includeSubdomains: false,
    },
  },
  {
    id: "tecmundo",
    name: "TecMundo (Estadão)",
    sourceTier: "high",
    language: "pt-BR",
    defaultStatus: "verified",

    firecrawl: {
      mapUrl: "https://www.estadao.com.br",
      allowedHosts: ["www.estadao.com.br", "estadao.com.br"],
      search: "Grand Theft Auto VI",
      limit: 10,
      sitemap: "include",
      includeSubdomains: false,
    },
  },
  {
    id: "tudocelular",
    name: "TudoCelular",
    sourceTier: "high",
    language: "pt-BR",
    defaultStatus: "verified",

    firecrawl: {
      mapUrl: "https://www.tudocelular.com",
      allowedHosts: ["www.tudocelular.com", "tudocelular.com"],
      search: "Grand Theft Auto VI",
      limit: 10,
      sitemap: "include",
      includeSubdomains: false,
    },
  },
  {
    id: "omelete",
    name: "Omelete",
    sourceTier: "high",
    language: "pt-BR",
    defaultStatus: "verified",

    firecrawl: {
      mapUrl: "https://www.omelete.com.br",
      allowedHosts: ["www.omelete.com.br", "omelete.com.br"],
      search: "Grand Theft Auto VI",
      limit: 10,
      sitemap: "include",
      includeSubdomains: false,
    },
  },
];

/**
 * Backward-compatible RSS view;
 * existing collectors/scripts retain their contract.
 */
export const rssSources: RssSource[] =
  sources.filter(hasRss);