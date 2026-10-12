
import "dotenv/config";

import {
  runOrchestrator,
} from "../orchestrate/orchestrator/orchestrator.service.js";

import {
  createProject,
  deleteProject,
} from "../domains/projects/project.repository.js";

const TEST_USER_ID = "1";

const IDEA_PROMPT =
  "Create a GTA 6 content idea about how the police respond to vehicle theft. Use the available evidence to establish the subject and develop an engaging approach for content creators.";

const TOP_K = 5;

function getMetadataValue(
  metadata: unknown,
  key: string
): unknown {
  if (
    !metadata ||
    typeof metadata !== "object"
  ) {
    return undefined;
  }

  return (
    metadata as Record<string, unknown>
  )[key];
}

function displayValue(
  value: unknown
): string {
  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    return "unknown";
  }

  return String(value);
}

function printContexts<
  T extends {
    id: unknown;
    content: string;
    relevance: number;
    metadata?: unknown;
  }
>(
  title: string,
  contexts: T[]
): void {
  console.log("\n" + "=".repeat(100));
  console.log(title);
  console.log("=".repeat(100));

  console.log(`Total de contextos: ${contexts.length}`);

  for (const [index, context] of contexts.entries()) {
    const metadata = context.metadata;

    console.log(`\n--- CONTEXTO ${index + 1} ---`);

    console.log(`ID: ${displayValue(context.id)}`);

    console.log(
      "SOURCE TYPE:",
      displayValue(
        getMetadataValue(metadata, "sourceType")
      )
    );

    console.log(
      "KNOWLEDGE TYPE:",
      displayValue(
        getMetadataValue(metadata, "knowledgeType")
      )
    );

    console.log(
      "RELEVANCE:",
      context.relevance
    );

    console.log(
      "TECHNIQUE:",
      displayValue(
        getMetadataValue(metadata, "technique")
      )
    );

    console.log(
      "CATEGORY:",
      displayValue(
        getMetadataValue(metadata, "category")
      )
    );

    console.log(
      "SOURCE:",
      displayValue(
        getMetadataValue(metadata, "source")
      )
    );

    console.log(
      "TITLE:",
      displayValue(
        getMetadataValue(metadata, "title")
      )
    );

    console.log("\nCONTENT:");
    console.log(context.content);
  }
}

async function main(): Promise<void> {
  let projectId: string | undefined;

  try {
    const project = await createProject({
      userId: TEST_USER_ID,
      name: "Idea Generation Diagnostic",
    });

    projectId = project.id;

    console.log("IDEA GENERATION DIAGNOSTIC");
    console.log("=".repeat(100));

    console.log("\nPROMPT:");
    console.log(IDEA_PROMPT);

    console.log("\nFORMAT: long");
    console.log(`TOP_K: ${TOP_K}`);
    console.log(`PROJECT ID: ${projectId}`);


    const result = await runOrchestrator({
      userId: TEST_USER_ID,
      type: "idea_generation",
      input: IDEA_PROMPT,
      projectId,
      useRag: true,
      topK: TOP_K,
      format: "long",
    });


    const contexts = result.contextUsed ?? [];

    const creativeContexts = contexts.filter(
      (context) =>
        getMetadataValue(
          context.metadata,
          "knowledgeType"
        ) === "creative_technique"
    );

    const factualContexts = contexts.filter(
      (context) =>
        getMetadataValue(
          context.metadata,
          "knowledgeType"
        ) !== "creative_technique"
    );

    printContexts(
      "FACTUAL CONTEXTS",
      factualContexts
    );

    printContexts(
      "CREATIVE TECHNIQUES",
      creativeContexts
    );

    console.log("\n" + "=".repeat(100));
    console.log("GENERATED IDEA");
    console.log("=".repeat(100));

    console.log(result.output);

    console.log("\n" + "=".repeat(100));
    console.log("ORCHESTRATOR METADATA");
    console.log("=".repeat(100));

    console.dir(result.metadata, {
      depth: null,
    });

    console.log("\n" + "=".repeat(100));
    console.log("DIAGNOSTIC SUMMARY");
    console.log("=".repeat(100));

    console.log(
      `Total retrieved contexts: ${contexts.length}`
    );

    console.log(
      `Factual contexts: ${factualContexts.length}`
    );

    console.log(
      `Creative technique contexts: ${creativeContexts.length}`
    );

    if (creativeContexts.length === 0) {
      console.warn(
        "\nWARNING: No creative techniques were identified in contextUsed."
      );
    }

    if (factualContexts.length === 0) {
      console.warn(
        "\nWARNING: No factual contexts were identified in contextUsed."
      );
    }
  } finally {
    if (projectId) {
      try {
        await deleteProject(
          projectId,
          TEST_USER_ID
        );

        console.log(
          "\nTemporary diagnostic project deleted."
        );
      } catch (cleanupError) {
        console.error(
          "\nFailed to delete the temporary diagnostic project:",
          cleanupError
        );
      }
    }
  }
}

main().catch((error) => {
  console.error(
    "\nIdea generation diagnostic failed:",
    error
  );

  process.exitCode = 1;
});
