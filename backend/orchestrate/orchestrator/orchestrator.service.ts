
import { createHash } from "node:crypto";

import { validateInput } from "../guardrails/input/input.guardrail.js";
import { validateDomain } from "../guardrails/domain/domain.guardrail.js";
import { validateOutput } from "../guardrails/output/output.guardrail.js";

import { retrieveContext } from "../rag/rag.service.js";
import { buildPrompt } from "../prompts/prompt.builder.js";
import { generateText } from "../generation/generation.service.js";

import {
  findSemanticCache,
  saveSemanticCache,
} from "../../services/ingestion/semantic-cache.js";

import type { RetrievedContext } from "../types/context.js";

import type {
  RunOrchestratorInput,
  RunOrchestratorResult,
} from "./orchestrator.types.js";

import {
  AmbiguousDomainError,
  OutOfDomainError,
} from "../errors/domain.errors.js";

import {
  checkSemanticCacheCompatibility,
} from "../../services/ingestion/semantic-cache-compatibility.js";

function isSemanticCacheEnabled(
  taskType: RunOrchestratorInput["type"],
): boolean {
  return taskType === "factual_qa" || taskType === "research";
}

function buildSemanticCacheContextHash(
  systemPrompt: string | undefined,
  userPrompt: string,
): string {
  const userInputMarker = "\nUSER INPUT:\n";
  const markerIndex = userPrompt.indexOf(userInputMarker);

  // Exclude the current question so semantically similar questions
  // can match, while retaining the instructions and retrieved evidence.
  const stableUserPrompt =
    markerIndex >= 0
      ? userPrompt.slice(0, markerIndex)
      : userPrompt;

  return createHash("sha256")
    .update(
      JSON.stringify({
        systemPrompt: systemPrompt ?? "",
        stableUserPrompt,
      }),
    )
    .digest("hex");
}

export async function runOrchestrator(
  input: RunOrchestratorInput,
): Promise<RunOrchestratorResult> {
  // 1. Validate and normalize the user's input.
  const inputValidation = validateInput({
    userInput: input.input,
  });

  if (!inputValidation.valid) {
    throw new Error(
      `Invalid orchestrator input: ${inputValidation.errors.join(" ")}`,
    );
  }

  // 2. Validate the domain before consulting the cache.
  const domainValidation = await validateDomain({
    userId: input.userId,
    taskType: input.type,
    userInput: inputValidation.normalizedUserInput,
    contextualInput: input.contextualInput,
  });

  if (domainValidation.decision === "out_of_domain") {
    throw new OutOfDomainError();
  }

  if (domainValidation.decision === "ambiguous") {
    throw new AmbiguousDomainError();
  }

  // 3. Retrieve context when RAG is enabled.
  const retrievalQuery = input.contextualInput?.trim()
    ? [
      input.contextualInput.trim(),
      "",
      "Current user request:",
      inputValidation.normalizedUserInput,
    ].join("\n")
    : inputValidation.normalizedUserInput;

  const topK = input.topK ?? 5;

  let context: RetrievedContext[] = [];

  if (input.useRag) {
    if (
      input.type === "idea_generation" ||
      input.type === "chat"
    ) {
      const [factualContext, creativeContext] =
        await Promise.all([
          retrieveContext({
            query: retrievalQuery,
            userId: input.userId,
            topK,
            sourceType: "global-rag",
          }),
          retrieveContext({
            query: retrievalQuery,
            userId: input.userId,
            topK,
            sourceType: "creative-rag",
          }),
        ]);

      context = [
        ...factualContext,
        ...creativeContext,
      ];
    } else {
      context = await retrieveContext({
        query: retrievalQuery,
        userId: input.userId,
        topK,
      });
    }
  }

  // 4. Build the prompt.
  const prompt = buildPrompt({
    taskType: input.type,
    userInput: inputValidation.normalizedUserInput,
    contextualInput: input.contextualInput,
    format: input.format,
    context,
  });

  // 5. Look for a compatible cached response.
  // Cache failures must not prevent normal generation.
  const cacheEnabled = isSemanticCacheEnabled(input.type);

  const contextHash = cacheEnabled
    ? buildSemanticCacheContextHash(
      prompt.systemPrompt,
      prompt.userPrompt,
    )
    : null;

  let cacheEmbedding: number[] | null = null;

  if (cacheEnabled && contextHash) {
    try {
      const lookup = await findSemanticCache({
        userId: input.userId,
        projectId: input.projectId,
        taskType: input.type,
        contextHash,
        prompt: inputValidation.normalizedUserInput,
      });

      cacheEmbedding = lookup.embedding;

      if (lookup.cachedResponse) {
        const compatibility = checkSemanticCacheCompatibility({
          currentPrompt: inputValidation.normalizedUserInput,
          cachedPrompt: lookup.cachedResponse.prompt,
        });

        if (compatibility.decision === "allow") {
          const cachedValidation = validateOutput({
            text: lookup.cachedResponse.response,
          });

          if (cachedValidation.valid) {
            return {
              output: cachedValidation.normalizedText,
              contextUsed: context,
              metadata: {
                model: lookup.cachedResponse.modelName,
                ragUsed: input.useRag ?? false,
                retrievedContexts: context.length,
              },
            };
          }

          console.warn(
            "Semantic cache returned an invalid response; generating a new response.",
          );
        } else {
          console.info(
            `Semantic cache reuse rejected: ${compatibility.reason}`,
          );
        }
      }
    } catch (error) {
      console.error(
        "Semantic cache lookup or compatibility check failed; continuing with generation:",
        error,
      );
    }
  }

  // 6. Generate a new response on a cache miss.
  const generation = await generateText({
    userId: input.userId,
    systemPrompt: prompt.systemPrompt,
    userPrompt: prompt.userPrompt,
  });

  // 7. Validate the generated output.
  const outputValidation = validateOutput({
    text: generation.text,
  });

  if (!outputValidation.valid) {
    throw new Error(
      `Invalid generated output: ${outputValidation.errors.join(" ")}`,
    );
  }

  // 8. Save valid responses when the cache lookup provided an embedding.
  // Cache persistence failures must not invalidate a successful response.
  if (
    cacheEnabled &&
    contextHash &&
    cacheEmbedding !== null
  ) {
    try {
      await saveSemanticCache({
        userId: input.userId,
        projectId: input.projectId,
        taskType: input.type,
        contextHash,
        prompt: inputValidation.normalizedUserInput,
        response: outputValidation.normalizedText,
        modelName: generation.model,
        embedding: cacheEmbedding,
      });
    } catch (error) {
      console.error(
        "Failed to save semantic cache; returning generated response:",
        error,
      );
    }
  }

  // 9. Return the standard result.
  return {
    output: outputValidation.normalizedText,
    contextUsed: context,
    metadata: {
      model: generation.model,
      ragUsed: input.useRag ?? false,
      retrievedContexts: context.length,
    },
  };
}
