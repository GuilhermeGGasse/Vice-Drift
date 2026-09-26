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

function cleanSocialEmbeds(
  markdown: string
): string {
  let content = markdown;

  /*
   * Remove interface labels emitted by
   * Twitter/X embeds while preserving
   * the actual text of the post.
   */
  content = content.replace(
    /^\s*Twitter Embed\s*$/gim,
    ""
  );

  content = content.replace(
    /^\s*\[Visit this post on X\]\([^)]+\)\s*$/gim,
    ""
  );

  content = content.replace(
    /^\s*\[Follow\]\([^)]+\)\s*$/gim,
    ""
  );

  content = content.replace(
    /^\s*\[View on X\]\([^)]+\)\s*$/gim,
    ""
  );

  content = content.replace(
    /^\s*\[Watch on X\]\([^)]+\)\s*$/gim,
    ""
  );

  content = content.replace(
    /^\s*\[X Ads info and privacy\]\([^)]+\)\s*$/gim,
    ""
  );

  content = content.replace(
    /^\s*\[Image\]\([^)]+\)\s*$/gim,
    ""
  );

  content = content.replace(
    /^\s*\[Read\s+\d+\s+repl(?:y|ies)\]\([^)]+\)\s*$/gim,
    ""
  );

  content = content.replace(
    /^\s*Copy link\s*$/gim,
    ""
  );

  content = content.replace(
    /^\s*·\s*$/gim,
    ""
  );

  /*
   * Remove Twitter/X timestamp rows.
   *
   * Examples:
   * [7:59 AM · Feb 26, 2024](...)
   * [1:10 PM · Sep 22, 2026](...) from [Miami, FL](...)
   */
  content = content.replace(
    /^\s*\[\d{1,2}:\d{2}\s+(?:AM|PM)\s+·\s+[^\]]+\]\([^)]+\)(?:\s+from\s+\[[^\]]+\]\([^)]+\))?\s*$/gim,
    ""
  );

  /*
   * Remove engagement rows such as:
   *
   * [1.2K](...) [Reply](...)
   * [159](...) [Reply](...)
   */
  content = content.replace(
    /^\s*\[[\d.,]+[KMB]?\]\([^)]+\)\s+\[Reply\]\([^)]+\)\s*$/gim,
    ""
  );

  /*
   * "Show more" is embed UI. When it
   * appears at the end of real post text,
   * remove only the UI link and preserve
   * the preceding text.
   */
  content = content.replace(
    /\s*\[Show more\]\(https?:\/\/(?:www\.)?(?:x\.com|twitter\.com)\/[^)]+\)/gi,
    ""
  );

  /*
   * Remaining Twitter/X links may contain
   * useful author names, handles or mentions.
   * Keep their visible text but discard the
   * tracking-heavy URL.
   */
  content = content.replace(
    /\[([^\]]*)\]\(https?:\/\/(?:www\.)?(?:x\.com|twitter\.com)\/[^)]+\)/gi,
    "$1"
  );

  /*
   * Remove small YouTube embed UI fragments,
   * without removing the linked video title
   * or surrounding editorial text.
   */
  content = content.replace(
    /^\s*\[Watch on\]\(https?:\/\/(?:www\.)?youtube\.com\/[^)]+\)\s*$/gim,
    ""
  );

  content = content.replace(
    /^\s*[^\n]*\d+(?:\.\d+)?[KMB]?\s+subscribers\s*$/gim,
    ""
  );

  return content
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function cleanFirecrawlMarkdown(
  markdown: string
): string {
  let content = markdown;

  content = content.replace(
    /^\s*Skip the Menu\s*/i,
    ""
  );

  /*
   * Preserve useful image alt text while
   * discarding markdown image syntax/URL.
   */
  content = content.replace(
    /!\[([^\]]*)\]\([^)]+\)/g,
    "$1"
  );

  content = content.replace(
    /^\s*Tap to unmute\s*$/gim,
    ""
  );

  const relatedStoriesIndex =
    content.search(
      /^#{1,6}\s+Related Stories\s*$/im
    );

  if (relatedStoriesIndex >= 0) {
    content =
      content.slice(
        0,
        relatedStoriesIndex
      );
  }

  content =
    cleanSocialEmbeds(content);

  return content
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function cleanGameSpotMarkdown(
  markdown: string
): string {
  let content = markdown;

  content = content.replace(
    /^\s*\[Skip to content\]\([^)]+\)\s*$/gim,
    ""
  );

  content = content.replace(
    /^\s*Advertisement\s*$/gim,
    ""
  );

  const aboutAuthorsIndex =
    content.search(
      /^#{1,6}\s+About the Authors\s*$/im
    );

  if (aboutAuthorsIndex >= 0) {
    content =
      content.slice(
        0,
        aboutAuthorsIndex
      );
  }

  return content
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function prepareFirecrawlArticle(
  article: FirecrawlScrapedArticle,
  sourceId?: string
): PreparedFirecrawlArticle {
  const originalLength =
    article.content.trim().length;

  const title =
    article.title.trim();

  const description =
    article.description.trim();

  let content =
    cleanFirecrawlMarkdown(
      article.content
    );

  if (sourceId === "gamespot") {
    content =
      cleanGameSpotMarkdown(
        content
      );
  }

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