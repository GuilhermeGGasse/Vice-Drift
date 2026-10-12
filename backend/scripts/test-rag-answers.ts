import { runOrchestrator } from "../orchestrate/orchestrator/orchestrator.service.js";

const TEST_USER_ID = "261";

const queries = [
  //"How do NPCs react when the player carries weapons in public?",
  //"What is known about stealing cars in GTA 6?",
  //"Does GTA 6 have an honor system like Red Dead Redemption 2?",
  "Will GTA 6's Criminal Profile system work exactly like Red Dead Redemption 2's Honor System?",
  "What does the 'shattered' state of GTA 6's Criminal Profile mean for players?",
  //"Can players buy houses in GTA 6?",
  //"How does PostgreSQL replication work?",
];

async function main(): Promise<void> {
  for (const query of queries) {
    console.log("\n");
    console.log("=".repeat(100));
    console.log(`QUERY: ${query}`);
    console.log("=".repeat(100));

    try {
      const result = await runOrchestrator({
        userId: TEST_USER_ID,
        type: "factual_qa",
        input: query,
        useRag: true,
        topK: 5,
      });;

      console.log("\nANSWER:");
      console.log(result.output);

      console.log("\nMETADATA:");
      console.dir(result.metadata, {
        depth: null,
      });

      console.log("\nCONTEXT USED:");

      if (result.contextUsed.length === 0) {
        console.log("No context passed the retrieval threshold.");
        continue;
      }

      result.contextUsed.forEach((context, index) => {
        console.log(`\n#${index + 1}`);

        console.log(`ID: ${context.id}`);

        console.log(
          `SOURCE TYPE: ${context.sourceType}`
        );

        console.log(
          `KNOWLEDGE TYPE: ${typeof context.metadata.knowledgeType === "string"
            ? context.metadata.knowledgeType
            : "unknown"
          }`
        );

        console.log(
          `RELEVANCE: ${context.relevance.toFixed(4)}`
        );

        const source =
          typeof context.metadata.source === "string"
            ? context.metadata.source
            : "unknown";

        const title =
          typeof context.metadata.title === "string"
            ? context.metadata.title
            : "unknown";

        console.log(`SOURCE: ${source}`);
        console.log(`TITLE: ${title}`);

        const preview = context.content
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 500);

        console.log(`CONTENT: ${preview}`);
      });
    } catch (error) {
      console.error("ERROR:");
      console.error(error);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});