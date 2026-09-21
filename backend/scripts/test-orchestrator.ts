import "dotenv/config";

import { runOrchestrator } from "../orchestrate/orchestrator/orchestrator.service.js";

async function main() {
  const result = await runOrchestrator({
    type: "Answer the user's question using the available context.",
    input:
      "How can players steal cars in different ways in GTA 6?",
    useRag: true,
    topK: 5,
  });

  console.log("OUTPUT:\n");
  console.log(result.output);

  console.log("\nMETADATA:");
  console.log(result.metadata);

  console.log(
    "\nCONTEXTS USED:",
    result.contextUsed?.length ?? 0
  );
}

main().catch((error) => {
  console.error("Erro no teste do orchestrator:", error);
  process.exit(1);
});