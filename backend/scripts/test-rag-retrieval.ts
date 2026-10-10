import { retrieveContext } from "../orchestrate/rag/rag.service.js";

const query =
  "Investigate whether the rumor that police in GTA 6 can identify a stolen vehicle through its license plate is actually true. Create a content idea around testing and revealing what really happens in the game.";

async function main(): Promise<void> {
  console.log("=".repeat(100));
  console.log("RAG RETRIEVAL TEST");
  console.log("=".repeat(100));

  console.log("\nQUERY:");
  console.log(query);

  const [factualContext, creativeContext] = await Promise.all([
    retrieveContext({
      query,
      topK: 5,
      sourceType: "global-rag",
    }),
    retrieveContext({
      query,
      topK: 5,
      sourceType: "creative-rag",
    }),
  ]);

  console.log("\n" + "=".repeat(100));
  console.log("FACTUAL CONTEXT — global-rag");
  console.log("=".repeat(100));

  console.log(
    `\nResultados encontrados: ${factualContext.length}`
  );

  factualContext.forEach((context, index) => {
    console.log(`\n#${index + 1}`);

    console.log(`SOURCE TYPE: ${context.sourceType}`);

    console.log(
      `RELEVANCE: ${context.relevance.toFixed(4)}`
    );

    console.log(
      `KNOWLEDGE TYPE: ${
        context.metadata?.knowledgeType ?? "unknown"
      }`
    );

    const preview = context.content
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 500);

    console.log(`CONTENT: ${preview}`);
  });

  console.log("\n" + "=".repeat(100));
  console.log("CREATIVE CONTEXT — creative-rag");
  console.log("=".repeat(100));

  console.log(
    `\nTécnicas encontradas: ${creativeContext.length}`
  );

  creativeContext.forEach((context, index) => {
    console.log(`\n#${index + 1}`);

    console.log(`SOURCE TYPE: ${context.sourceType}`);

    console.log(
      `RELEVANCE: ${context.relevance.toFixed(4)}`
    );

    console.log(
      `TECHNIQUE: ${
        context.metadata?.technique ?? "unknown"
      }`
    );

    console.log(
      `CATEGORY: ${
        context.metadata?.category ?? "unknown"
      }`
    );

    const preview = context.content
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 500);

    console.log(`CONTENT: ${preview}`);
  });

  console.log("\n" + "=".repeat(100));
  console.log("SUMMARY");
  console.log("=".repeat(100));

  console.log(
    `\nFactual contexts: ${factualContext.length}`
  );

  console.log(
    `Creative contexts: ${creativeContext.length}`
  );

  console.log(
    `Total contexts: ${
      factualContext.length + creativeContext.length
    }`
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});