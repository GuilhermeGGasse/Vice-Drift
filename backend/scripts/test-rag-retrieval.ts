import { retrieveContext } from "../orchestrate/rag/rag.service.js";

const queries = [
  // Deve ter evidência relativamente forte no corpus.
  "How do NPCs react when the player carries weapons in public?",

  // Outro assunto conhecido pelo corpus atual.
  "What is known about stealing cars in GTA 6?",

  // Pergunta que já apresentou risco de extrapolação.
  "Does GTA 6 have an honor system like Red Dead Redemption 2?",

  // Pergunta provavelmente não sustentada.
  "Can players buy houses in GTA 6?",

  // Controle completamente fora do domínio.
  "How does PostgreSQL replication work?",
];

async function main(): Promise<void> {
  for (const query of queries) {
    console.log("\n");
    console.log("=".repeat(100));
    console.log(`QUERY: ${query}`);
    console.log("=".repeat(100));

    const results = await retrieveContext({
      query,
      topK: 5,
    });

    if (results.length === 0) {
      console.log("No results.");
      continue;
    }

    results.forEach((result, index) => {
      console.log(`\n#${index + 1}`);
      console.log(`ID: ${result.id}`);
      console.log(`SOURCE TYPE: ${result.sourceType}`);
      console.log(
        `RELEVANCE: ${result.relevance?.toFixed(4) ?? "N/A"}`
      );

      console.log("METADATA:");
      console.dir(result.metadata, {
        depth: null,
      });

      const preview = result.content
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 400);

      console.log(`CONTENT: ${preview}`);
    });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});