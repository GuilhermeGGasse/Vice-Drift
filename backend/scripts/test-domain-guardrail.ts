import "dotenv/config";

import { validateDomain } from "../orchestrate/guardrails/domain/domain.guardrail.js";

const cases = [
  {
    name: "Chat - GTA 6 factual",
    input: {
      taskType: "chat" as const,
      userInput: "How does the wanted system work in GTA 6?",
    },
  },
  {
    name: "Chat - unrelated recipe",
    input: {
      taskType: "chat" as const,
      userInput: "Give me a lasagna recipe.",
    },
  },
  {
    name: "Research - GTA 6",
    input: {
      taskType: "research" as const,
      userInput: "What is known about stealing cars in GTA 6?",
    },
  },
  {
    name: "Research - unrelated programming",
    input: {
      taskType: "research" as const,
      userInput: "Explain how PostgreSQL replication works.",
    },
  },
  {
    name: "Idea generation - explicit GTA 6",
    input: {
      taskType: "idea_generation" as const,
      userInput:
        "Create a video idea about NPC reactions to visible weapons in GTA 6.",
    },
  },
  {
    name: "Idea generation - contextual",
    input: {
      taskType: "idea_generation" as const,
      contextualInput:
        "Selected research is about GTA 6 vehicle theft mechanics.",
      userInput: "Give me a more controversial angle.",
    },
  },
  {
    name: "Screenplay generation - contextual",
    input: {
      taskType: "screenplay_generation" as const,
      contextualInput:
        "Selected idea: a GTA 6 video about the police and wanted system.",
      userInput: "Make the hook shorter and more direct.",
    },
  },
  {
    name: "Chat - ambiguous with no context",
    input: {
      taskType: "chat" as const,
      userInput: "Make this more interesting.",
    },
  },
  {
    name: "Factual QA - GTA 6",
    input: {
      taskType: "factual_qa" as const,
      userInput: "Can players buy houses in GTA 6?",
    },
  },
  {
    name: "Factual QA - unrelated math",
    input: {
      taskType: "factual_qa" as const,
      userInput: "Solve x squared plus 4x plus 4.",
    },
  },
  {
    name: "Factual QA - implicit GTA 6 context",
    input: {
      taskType: "factual_qa" as const,
      userInput:
        "How do NPCs react when the player carries weapons in public?",
    },
  },
  {
    name: "Research - implicit GTA 6 context",
    input: {
      taskType: "research" as const,
      userInput:
        "How does the wanted system work?",
    },
  },
  {
    name: "Research - explicitly unrelated",
    input: {
      taskType: "research" as const,
      userInput:
        "How does PostgreSQL replication work?",
    },
  },
  {
    name: "Idea generation - separated contextualInput",
    input: {
      taskType: "idea_generation" as const,
      contextualInput:
        "Selected research: GTA 6 vehicle theft mechanics, including trackers, equipment requirements, and progression.",
      userInput:
        "Give me a more controversial angle.",
    },
  },
  {
    name: "Screenplay generation - separated contextualInput",
    input: {
      taskType: "screenplay_generation" as const,
      contextualInput:
        `
IDEA TITLE:
Why GTA 6's Wanted System Could Change Everything

IDEA DESCRIPTION:
A creator-facing video idea about police behavior and the wanted system in GTA 6.
`.trim(),
      userInput:
        "Make the hook shorter and more direct.",
    },
  },
  {
    name: "Idea generation - context established but unrelated new request",
    input: {
      taskType: "idea_generation" as const,
      contextualInput:
        "Selected research is about GTA 6 vehicle theft mechanics.",
      userInput:
        "Now give me a lasagna recipe.",
    },
  },
  {
    name: "Screenplay generation - context established but unrelated new request",
    input: {
      taskType: "screenplay_generation" as const,
      contextualInput:
        "Selected idea is a GTA 6 video about NPC reactions to weapons.",
      userInput:
        "Explain PostgreSQL indexing.",
    },
  },
  {
    name: "Chat - contextual GTA 6 follow-up",
    input: {
      taskType: "chat" as const,
      contextualInput:
        "The current conversation is about GTA 6 NPC reactions and police behavior.",
      userInput:
        "Can you make that explanation shorter?",
    },
  },
  {
    name: "Chat - ambiguous without contextualInput",
    input: {
      taskType: "chat" as const,
      userInput:
        "Can you make that explanation shorter?",
    },
  },
];

async function main(): Promise<void> {
  for (const testCase of cases) {
    console.log("\n");
    console.log("=".repeat(100));
    console.log(testCase.name);
    console.log("=".repeat(100));

    try {
      const result = await validateDomain({
        ...testCase.input,
        userId: "261",
        countAsUserRequest: false,
      });

      console.log("DECISION:");
      console.log(result.decision);

      console.log("\nREASON:");
      console.log(result.reason);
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