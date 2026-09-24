// scripts/ingest.ts

import "dotenv/config";

import { rssSources } from "../services/ingestion/sources.js";
import { isSourceTier } from "../services/ingestion/epistemic-types.js";
import fs from "node:fs/promises";
import path from "node:path";

import {
  ingestArticle,
  type IngestibleArticle,
} from "../services/ingestion/ingest-article.js";

async function loadArticles(): Promise<IngestibleArticle[]> {
  const dataDir = path.resolve("data/rag-test");

  const files = await fs.readdir(dataDir);

  const jsonFiles = files.filter((file) =>
    file.endsWith(".json")
  );

  const articles: IngestibleArticle[] = [];

  for (const file of jsonFiles) {
    const filePath = path.join(dataDir, file);

    const raw = await fs.readFile(
      filePath,
      "utf-8"
    );

    const parsed =
      JSON.parse(raw) as IngestibleArticle[];

    for (const article of parsed) {
      // Legacy JSON fixtures predate sourceTier. Known sources use the registry;
      // unreviewed sources default to low, never inferred from legacy status.
      const sourceTier = article.sourceTier === undefined
        ? rssSources.find((source) => source.id === article.source)?.sourceTier ?? "low"
        : article.sourceTier;
      if (!isSourceTier(sourceTier)) {
        throw new Error(`Invalid sourceTier in ${file}`);
      }
      articles.push({ ...article, sourceTier });
    }
  }

  return articles;
}

async function main() {
  const articles = await loadArticles();

  console.log(
    `Artigos encontrados: ${articles.length}`
  );

  for (const article of articles) {
    await ingestArticle(article);
  }

  console.log("\nIngestão real concluída.");
}

main().catch((error) => {
  console.error(
    "Erro durante ingestão:",
    error
  );

  process.exit(1);
});