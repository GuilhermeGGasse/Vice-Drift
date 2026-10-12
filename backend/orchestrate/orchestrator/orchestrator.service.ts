import { validateInput } from "../guardrails/input/input.guardrail.js";
import { validateDomain } from "../guardrails/domain/domain.guardrail.js";
import { validateOutput } from "../guardrails/output/output.guardrail.js";

import { retrieveContext } from "../rag/rag.service.js";
import { buildPrompt } from "../prompts/prompt.builder.js";
import { generateText } from "../generation/generation.service.js";

import type { RetrievedContext } from "../types/context.js";

import type {
  RunOrchestratorInput,
  RunOrchestratorResult,
} from "./orchestrator.types.js";

import {
  AmbiguousDomainError,
  OutOfDomainError,
} from "../errors/domain.errors.js";

export async function runOrchestrator(
  input: RunOrchestratorInput
): Promise<RunOrchestratorResult> {
  // 1. Valida e normaliza a entrada do usuário.
  const inputValidation = validateInput({
    userInput: input.input,
  });

  if (!inputValidation.valid) {
    throw new Error(
      `Invalid orchestrator input: ${inputValidation.errors.join(" ")}`
    );
  }

  // 2. Verifica se a solicitação pertence ao domínio do ViceDrift.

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

  // 3. Recupera contexto, caso a tarefa use RAG.
  const retrievalQuery =
    input.contextualInput?.trim()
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

  // 4. Monta o prompt.
  const prompt = buildPrompt({
    taskType: input.type,
    userInput: inputValidation.normalizedUserInput,
    contextualInput: input.contextualInput,
    format: input.format,
    context,
  });

  // 5. Executa a geração.
  const generation = await generateText({
    userId: input.userId,
    systemPrompt: prompt.systemPrompt,
    userPrompt: prompt.userPrompt,
  });


  // 6. Valida a saída.
  const outputValidation = validateOutput({
    text: generation.text,
  });

  if (!outputValidation.valid) {
    throw new Error(
      `Invalid generated output: ${outputValidation.errors.join(" ")}`
    );
  }

  // 7. Retorna resultado padronizado.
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