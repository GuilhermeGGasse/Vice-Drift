import { buildPrompt } from "../orchestrate/prompts/prompt.builder.js";

const prompt = buildPrompt({
  task: "Answer a question using the supplied context.",
  userInput: "What happens if an NPC sees a visible weapon?",
  context: [
    {
      id: "1",
      sourceType: "global-rag",
      content:
        "NPCs may call the police if they see the player carrying a visible weapon.",
      metadata: {
        source: "test",
      },
      relevance: 0.9,
    },
  ],
});

console.log("SYSTEM PROMPT:\n");
console.log(prompt.systemPrompt);

console.log("\nUSER PROMPT:\n");
console.log(prompt.userPrompt);