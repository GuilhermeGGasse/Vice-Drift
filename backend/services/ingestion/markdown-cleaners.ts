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

function cleanIframes(markdown: string): string {
  return markdown
    .replace(/<iframe[\s\S]*?(?:<\/iframe>|\/>)/gi, "")
    .replace(/<iframe[^>]*>/gi, "")
    .trim();
}

export const DEFAULT_MARKDOWN_RULES = [
  "skip-menu",
  "markdown-images",
  "video-ui",
  "related-stories",
  "social-embeds",
  "iframes",
] as const;

export type MarkdownCleanerRule =
  | typeof DEFAULT_MARKDOWN_RULES[number]
  | "skip-content-link"
  | "advertisement-lines"
  | "author-footer";

function cutAtHeading(content: string, heading: RegExp): string {
  const index = content.search(heading);
  return index < 0 ? content : content.slice(0, index);
}

const cleaners: Record<MarkdownCleanerRule, (content: string) => string> = {
  "skip-menu": (content) => content.replace(/^\s*Skip the Menu\s*/i, ""),
  "markdown-images": (content) => content.replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1"),
  "video-ui": (content) => content.replace(/^\s*Tap to unmute\s*$/gim, ""),
  "related-stories": (content) => cutAtHeading(content, /^#{1,6}\s+Related Stories\s*$/im),
  "social-embeds": cleanSocialEmbeds,
  "iframes": cleanIframes,
  "skip-content-link": (content) => content.replace(/^\s*\[Skip to content\]\([^)]+\)\s*$/gim, ""),
  "advertisement-lines": (content) => content.replace(/^\s*Advertisement\s*$/gim, ""),
  "author-footer": (content) => cutAtHeading(content, /^#{1,6}\s+About the Authors\s*$/im),
};

export function cleanMarkdown(
  markdown: string,
  rules: readonly MarkdownCleanerRule[] = DEFAULT_MARKDOWN_RULES
): string {
  let content = markdown;
  const changes: { rule: MarkdownCleanerRule; beforeChars: number; afterChars: number }[] = [];
  for (const rule of rules) {
    if (!Object.hasOwn(cleaners, rule)) throw new Error("Unknown Markdown cleaner rule: " + rule);
    const next = cleaners[rule](content);
    if (next !== content) changes.push({ rule, beforeChars: content.length, afterChars: next.length });
    content = next;
  }
  content = content.replace(/\n{3,}/g, "\n\n").trim();
  console.log(JSON.stringify({ event: "markdown_cleaned", originalChars: markdown.length, contentChars: content.length, rules, changes }));
  return content;
}