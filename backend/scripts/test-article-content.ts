import { extractArticleContent } from "../services/ingestion/article-content.js";

async function main() {
  const url =
    "https://br.ign.com/grand-theft-auto-vi/155717/e-um-passo-a-frente-em-todos-os-sentidos-entrevista-exclusiva-sobre-gta-6";

  console.log("Extraindo:");
  console.log(url);

  const content = await extractArticleContent(url);

  const suspiciousTerms = [
    "pressY",
    "Dependingon",
    "Thistime",
    "timeminigame",
  ];

  console.log("\nTERMOS SUSPEITOS:");

  for (const term of suspiciousTerms) {
    console.log(
      `${term}:`,
      content.includes(term)
    );
  }

  console.log("\nCaracteres extraídos:", content.length);

  console.log("\nINÍCIO DO CONTEÚDO:\n");
  console.log(content.slice(0, 3000));
}

main().catch((error) => {
  console.error("Erro ao extrair artigo:", error);
  process.exit(1);
});