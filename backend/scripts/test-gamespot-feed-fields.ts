import Parser from "rss-parser";

const parser = new Parser();

async function main() {
  const feed = await parser.parseURL(
    "https://www.gamespot.com/feeds/news/"
  );

  const item = feed.items.find((item) =>
    item.title?.includes(
      "GTA 6 Fishing And Hunting"
    )
  );

  if (!item) {
    console.log("Artigo não encontrado no feed.");
    return;
  }

  console.log("Título:", item.title);
  console.log("\nCHAVES DISPONÍVEIS:");
  console.log(Object.keys(item));

  console.log("\nCONTENT:");
  console.log(item.content ?? "(vazio)");

  console.log("\nCONTENT SNIPPET:");
  console.log(item.contentSnippet ?? "(vazio)");

  console.log("\nOBJETO COMPLETO:");
  console.log(JSON.stringify(item, null, 2));
}

main().catch((error) => {
  console.error("Erro:", error);
  process.exit(1);
});