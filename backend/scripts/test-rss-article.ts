import Parser from "rss-parser";

import { prepareRssArticle } from "../services/ingestion/rss-article.js";
import type { CollectedRssItem } from "../services/ingestion/rss.js";

async function main() {
  const parser = new Parser();

  const feed = await parser.parseURL(
    "https://www.gamespot.com/feeds/news/"
  );

  const rssItem = feed.items.find((item) =>
    item.title?.includes(
      "GTA 6 Fishing And Hunting"
    )
  );

  if (!rssItem) {
    throw new Error(
      "Artigo da GameSpot não encontrado no feed."
    );
  }

  const item: CollectedRssItem = {
    source: "gamespot",
    sourceTier: "high",
    title: rssItem.title ?? "",
    url: rssItem.link ?? "",
    publishedAt:
      rssItem.isoDate ??
      rssItem.pubDate ??
      null,
    summary:
      rssItem.contentSnippet ?? "",
    feedContent:
      rssItem.content ?? "",
    language: "en-US",
    status: "verified",
  };

  console.log(
    "Feed content recebido:",
    item.feedContent.length,
    "caracteres"
  );

  const article =
    await prepareRssArticle(item);

  console.log("Fonte:", article.source);
  console.log("Título:", article.title);
  console.log("URL:", article.url);
  console.log("Idioma:", article.language);
  console.log("Publicado:", article.publishedAt);
  console.log("Status:", article.status);
  console.log(
    "Caracteres:",
    article.content.length
  );

  const suspiciousTerms = [
  "cannotkeep",
  "completefishing",
];

console.log("\nTERMOS SUSPEITOS:");

for (const term of suspiciousTerms) {
  console.log(
    `${term}:`,
    article.content.includes(term)
  );
}

  console.log("\nINÍCIO DO CONTEÚDO:\n");

  console.log(
    article.content.slice(0, 1500)
  );
}

main().catch((error) => {
  console.error("Erro:", error);
  process.exit(1);
});