import { collectRssItems } from "../services/ingestion/rss.js";

async function main() {
  const items = await collectRssItems();

  console.log(`\nTotal coletado: ${items.length}`);

  for (const item of items.slice(0, 10)) {
    console.log("\n------------------------------");
    console.log("Fonte:", item.source);
    console.log("Título:", item.title);
    console.log("URL:", item.url);
    console.log("Publicado:", item.publishedAt);
    console.log("Resumo:", item.summary.slice(0, 300));
  }
}

main().catch((error) => {
  console.error("Erro no teste RSS:", error);
  process.exit(1);
});