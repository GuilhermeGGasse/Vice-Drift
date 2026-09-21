// domains/research/research.service.ts

import {
  createResearch,
  findResearchById,
  updateResearchResult,
  findResearchByProjectId,
} from "./research.repository.js";

import { runOrchestrator } from "../../orchestrate/orchestrator/orchestrator.service.js";

import type {
  CreateResearchInput,
  Research,
} from "./research.types.js";

export async function createAndProcessResearch(
  input: CreateResearchInput
): Promise<Research> {
  // 1. Cria a research como pending.
  // O repository também valida se o projeto pertence ao usuário.
  const research = await createResearch(input);

  try {
    // 2. Marca como processing.
    await updateResearchResult({
      id: research.id,
      userId: input.userId,
      result: "",
      status: "processing",
    });

    // 3. Executa a pesquisa usando a camada ORCHESTRATE.
    const orchestrationResult = await runOrchestrator({
      type: "research",
      input: research.query,
      useRag: true,
      topK: 5,
      projectId: research.projectId,
    });

    // 4. Persiste o resultado final.
    return await updateResearchResult({
      id: research.id,
      userId: input.userId,
      result: orchestrationResult.output,
      status: "completed",
    });
  } catch (error) {
    // 5. Em caso de erro, marca como failed.
    await updateResearchResult({
      id: research.id,
      userId: input.userId,
      result: "",
      status: "failed",
    });

    throw error;
  }
}

export async function getResearchById(
  id: string,
  userId: string
): Promise<Research | null> {
  return findResearchById(
    id,
    userId
  );
}

export async function getResearchByProjectId(
  projectId: string,
  userId: string
): Promise<Research[]> {
  return findResearchByProjectId(
    projectId,
    userId
  );
}