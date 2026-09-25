import type {
  FirecrawlScrapedArticle,
} from "./firecrawl.service.js";

export interface PreparedFirecrawlArticle {
  url: string;
  title: string;
  description: string;
  content: string;
}

function cleanFirecrawlMarkdown(
  markdown: string
): string {
  let content = markdown;

  // Navigation noise observed in Rockstar pages.
  content = content.replace(
    /^\s*Skip the Menu\s*/i,
    ""
  );

  // Remove standalone embedded-image markdown.
  // We preserve normal links and textual content.
  content = content.replace(
    /!\[[^\]]*\]\([^)]+\)/g,
    ""
  );

  // Remove common YouTube embed controls.
  content = content.replace(
    /^\s*Tap to unmute\s*$/gim,
    ""
  );

  // Related stories are not part of the article itself
  // and can contaminate later chunks.
  const relatedStoriesIndex =
    content.search(
      /^#{1,6}\s+Related Stories\s*$/im
    );

  if (relatedStoriesIndex >= 0) {
    content = content.slice(
      0,
      relatedStoriesIndex
    );
  }

  // Collapse excessive blank lines.
  content = content
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return content;
}

export function prepareFirecrawlArticle(
  article: FirecrawlScrapedArticle
): PreparedFirecrawlArticle {
  const title = article.title.trim();
  const description =
    article.description.trim();

  const content =
    cleanFirecrawlMarkdown(
      article.content
    );

  if (!title) {
    throw new Error(
      `Firecrawl article missing title: ${article.url}`
    );
  }

  if (!content) {
    throw new Error(
      `Firecrawl article has no usable content after cleaning: ${article.url}`
    );
  }

  return {
    url: article.url,
    title,
    description,
    content,
  };
}