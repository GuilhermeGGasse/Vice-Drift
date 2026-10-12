import "dotenv/config";

import { generateText } from "../orchestrate/generation/generation.service.js";

async function main() {
  const result = await generateText({
    userId: "261",
    systemPrompt:
      "Answer clearly and briefly. Do not invent information.",
    userPrompt:
      "Explain in one sentence what vector embeddings are.",
  });

  console.log(result);
}

main().catch((error) => {
  console.error("Erro no teste de generation:", error);
  process.exit(1);
});