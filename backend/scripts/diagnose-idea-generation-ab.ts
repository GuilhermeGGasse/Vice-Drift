
import "dotenv/config";

import { validateInput } from "../orchestrate/guardrails/input/input.guardrail.js";
import { validateDomain } from "../orchestrate/guardrails/domain/domain.guardrail.js";
import { validateOutput } from "../orchestrate/guardrails/output/output.guardrail.js";

import { retrieveContext } from "../orchestrate/rag/rag.service.js";
import { buildPrompt } from "../orchestrate/prompts/prompt.builder.js";
import { generateText } from "../orchestrate/generation/generation.service.js";

import type { RetrievedContext } from "../orchestrate/types/context.js";

import {
  AmbiguousDomainError,
  OutOfDomainError,
} from "../orchestrate/errors/domain.errors.js";

const IDEA_PROMPT =
  "Create a GTA 6 content idea about how the police respond to vehicle theft. Use the available evidence to establish the subject and develop an engaging approach for content creators.";

const TOP_K = 5;
const FORMAT = "long" as const;
const TEST_USER_ID = "261";

function getMetadataValue(
  metadata: unknown,
  key: string
): unknown {
  if (!metadata || typeof metadata !== "object") {
    return undefined;
  }

  return (metadata as Record<string, unknown>)[key];
}

function displayValue(value: unknown): string {
  if (value === undefined || value === null || value === "") {
    return "unknown";
  }

  return String(value);
}

function printContexts(
  title: string,
  contexts: RetrievedContext[]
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
      "KNOWLEDGE TYPE:",
      displayValue(getMetadataValue(metadata, "knowledgeType"))
    );

    console.log("RELEVANCE:", context.relevance);

    console.log(
      "TECHNIQUE:",
      displayValue(getMetadataValue(metadata, "technique"))
    );

    console.log(
      "CATEGORY:",
      displayValue(getMetadataValue(metadata, "category"))
    );

    console.log(
      "SOURCE:",
      displayValue(getMetadataValue(metadata, "source"))
    );

    console.log(
      "TITLE:",
      displayValue(getMetadataValue(metadata, "title"))
    );

    console.log("\nCONTENT:");
    console.log(context.content);
  }
}

async function generateCondition(
  label: string,
  contexts: RetrievedContext[],
  normalizedUserInput: string
): Promise<void> {
  console.log("\n" + "#".repeat(100));
  console.log(label);
  console.log("#".repeat(100));

  console.log(`Contextos utilizados: ${contexts.length}`);

  const prompt = buildPrompt({
    taskType: "idea_generation",
    userInput: normalizedUserInput,
    format: FORMAT,
    context: contexts,
  });

  const generation = await generateText({
    userId: TEST_USER_ID,
    systemPrompt: prompt.systemPrompt,
    userPrompt: prompt.userPrompt,
  });

  const outputValidation = validateOutput({
    text: generation.text,
  });

  if (!outputValidation.valid) {
    throw new Error(
      `Invalid generated output: ${outputValidation.errors.join(" ")}`
    );
  }

  console.log("\nMODEL:");
  console.log(generation.model);

  console.log("\nGENERATED IDEA:");
  console.log(outputValidation.normalizedText);
}

async function main(): Promise<void> {
  console.log("VICE DRIFT — A/B TEST DE GERAÇÃO DE IDEIAS");
  console.log("=".repeat(100));

  console.log("\nPROMPT:");
  console.log(IDEA_PROMPT);

  console.log("\nFORMAT:", FORMAT);
  console.log("TOP_K FACTUAL:", TOP_K);

  // 1. Validar a entrada, como no orquestrador de produção.
  const inputValidation = validateInput({
    userInput: IDEA_PROMPT,
  });

  if (!inputValidation.valid) {
    throw new Error(
      `Invalid orchestrator input: ${inputValidation.errors.join(" ")}`
    );
  }

  const normalizedUserInput =
    inputValidation.normalizedUserInput;

  // 2. Validar o domínio uma única vez.
  const domainValidation = await validateDomain({
    userId: TEST_USER_ID,
    taskType: "idea_generation",
    userInput: normalizedUserInput,
    contextualInput: undefined,
    countAsUserRequest: false,
  });

  if (domainValidation.decision === "out_of_domain") {
    throw new OutOfDomainError();
  }

  if (domainValidation.decision === "ambiguous") {
    throw new AmbiguousDomainError();
  }

  // 3. Recuperar os dois conjuntos de contexto separadamente.
  // Os mesmos contextos factuais serão usados nos testes A e B.
  const retrievalQuery = normalizedUserInput;

  const [factualContexts, creativeContexts] = await Promise.all([
    retrieveContext({
      query: retrievalQuery,
      topK: TOP_K,
      sourceType: "global-rag",
    }),

    retrieveContext({
      query: retrievalQuery,
      topK: TOP_K,
      sourceType: "creative-rag",
    }),
  ]);

  printContexts(
    "CONTEXTOS FACTUAIS — COMPARTILHADOS ENTRE A E B",
    factualContexts
  );

  printContexts(
    "TÉCNICAS CRIATIVAS — UTILIZADAS SOMENTE EM B",
    creativeContexts
  );

  if (factualContexts.length === 0) {
    throw new Error(
      "Nenhum contexto factual foi recuperado. O teste foi interrompido."
    );
  }

  if (creativeContexts.length === 0) {
    console.warn(
      "\nAVISO: nenhuma técnica criativa foi recuperada. " +
      "A comparação não poderá avaliar a influência de técnicas presentes."
    );
  }

  // 4. Teste A: somente evidências factuais.
  await generateCondition(
    "TESTE A — RAG FACTUAL, SEM CONTEXTOS CRIATIVOS",
    factualContexts,
    normalizedUserInput
  );

  // 5. Teste B: as mesmas evidências factuais + técnicas criativas.
  const combinedContexts = [
    ...factualContexts,
    ...creativeContexts,
  ];

  await generateCondition(
    "TESTE B — RAG FACTUAL + RAG CRIATIVO",
    combinedContexts,
    normalizedUserInput
  );

  // 6. Resumo da comparação.
  console.log("\n" + "=".repeat(100));
  console.log("RESUMO DO TESTE A/B");
  console.log("=".repeat(100));

  console.log(`Contextos factuais compartilhados: ${factualContexts.length}`);
  console.log(`Contextos criativos adicionados em B: ${creativeContexts.length}`);
  console.log(`Total de contextos em A: ${factualContexts.length}`);
  console.log(`Total de contextos em B: ${combinedContexts.length}`);

  console.log("\nTeste concluído.");
}

main().catch((error) => {
  console.error("\nA/B test failed:", error);
  process.exitCode = 1;
});
