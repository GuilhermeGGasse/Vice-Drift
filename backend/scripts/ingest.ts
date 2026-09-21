// scripts/ingest.ts

import "dotenv/config";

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

    articles.push(...parsed);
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