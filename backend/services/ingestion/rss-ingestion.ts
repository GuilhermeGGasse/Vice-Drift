import { sources } from "./sources.js";
import { collectRssItems } from "./rss.js";
import { processArticleCandidates } from "./article-pipeline.js";
import type { ArticleCandidate } from "./discovery-types.js";

/** Legacy entry point kept for the existing script and scheduler. */
export async function runRssIngestion(): Promise<void> {
  const items = await collectRssItems();
  const candidates: ArticleCandidate[] = items.map((item) => ({
    kind: "article", via: "rss", url: item.url, item,
    source: sources.find(source => source.id === item.source) ?? { id: item.source, name: item.source, sourceTier: item.sourceTier,
      language: item.language, defaultStatus: item.status, feedUrl: "" },
  }));
  const counts = await processArticleCandidates(candidates, { rssAlreadyAccepted: true, eventPrefix: "rss" });
  if (counts.failed) throw new Error(`${counts.failed} artigo(s) falharam na ingestão RSS; consulte os logs.`);
}
