import "dotenv/config";

import { runOrchestrator } from "../orchestrate/orchestrator/orchestrator.service.js";


async function main() {
  const result = await runOrchestrator({
    userId: "SUBSTITUA_PELO_ID_DO_USUARIO_DE_TESTE",
    type: "factual_qa",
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
