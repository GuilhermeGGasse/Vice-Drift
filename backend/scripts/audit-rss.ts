// No env, database, translation or embeddings are imported by this diagnostic.
import { collectRssItems } from "../services/ingestion/rss.js";
import { prepareRssArticle } from "../services/ingestion/rss-article.js";
import { chunkText } from "../services/ingestion/chunking.js";
import { classifyEvidenceType } from "../services/ingestion/epistemic-classification.js";

async function main(): Promise<void> {
  const items = await collectRssItems({ dryRun: true, logDecisions: true });
  let prepared = 0;
  let failed = 0;
  // Preparation downloads only accepted candidates; filters are identical to production.
  for (const item of items) {
    try {
      const article = await prepareRssArticle(item);
      // English content follows the production path without needing translation.
      if (article.language.startsWith("en")) {
        const chunks = chunkText(article.content, 120, 20);
        const evidenceCounts: Record<string, number> = {};
        for (const chunk of chunks) {
          const evidence = classifyEvidenceType(chunk.text, article.sourceTier);
          evidenceCounts[evidence] = (evidenceCounts[evidence] ?? 0) + 1;
        }
        console.log(JSON.stringify({ event: "rss_evidence_preview", url: item.url,
          sourceTier: article.sourceTier, chunkCount: chunks.length, evidenceCounts }));
      }
      prepared++;
    } catch (error) {
      failed++;
      console.error(JSON.stringify({ event: "rss_audit_preparation_failed", url: item.url,
        error: error instanceof Error ? error.message : String(error) }));
    }
  }
  console.log(JSON.stringify({ event: "rss_audit_summary", checkedAt: new Date().toISOString(),
    candidates: items.length, prepared, failed, registryChecked: false, writes: 0 }));
  if (failed) process.exitCode = 1;
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
