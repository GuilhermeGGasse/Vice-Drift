import {
  createResearch,
  deleteResearch,
  findResearchById,
  findResearchByProjectId,
  hasIdeasLinkedToResearch,
  updateResearchResult,
} from "./research.repository.js";

import { runOrchestrator } from "../../orchestrate/orchestrator/orchestrator.service.js";

import type {
  CreateResearchInput,
  Research,
} from "./research.types.js";

export async function createAndProcessResearch(
  input: CreateResearchInput
): Promise<Research> {
  const research = await createResearch(
    input
  );

  try {
    await updateResearchResult({
      id: research.id,
      userId: input.userId,
      result: "",
      status: "processing",
    });

    const orchestrationResult =
      await runOrchestrator({
        type: "research",
        input: research.query,
        useRag: true,
        topK: 5,
        projectId: research.projectId,
        userId: input.userId,
      });

    return await updateResearchResult({
      id: research.id,
      userId: input.userId,
      result: orchestrationResult.output,
      status: "completed",
    });
  } catch (error) {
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

export async function deleteResearchById(
  id: string,
  userId: string
): Promise<void> {
  const research =
    await findResearchById(
      id,
      userId
    );

  if (!research) {
    throw new Error(
      "Research not found."
    );
  }

  const hasLinkedIdeas =
    await hasIdeasLinkedToResearch(
      id,
      userId
    );

  if (hasLinkedIdeas) {
    throw new Error(
      "Research cannot be deleted because it has linked ideas."
    );
  }

  await deleteResearch(
    id,
    userId
  );
}