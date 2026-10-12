import {
  createIdea,
  deleteIdea,
  findIdeaById,
  findIdeasByProjectId,
  updateIdea,
} from "./idea.repository.js";

import type {
  CreateIdeaInput,
  GenerateIdeaInput,
  Idea,
  UpdateIdeaInput,
} from "./idea.types.js";

import { runOrchestrator } from "../../orchestrate/orchestrator/orchestrator.service.js";
import { getResearchById } from "../researchs/research.service.js";

export async function createIdeaService(
  input: CreateIdeaInput
): Promise<Idea> {
  const title = input.title.trim();
  const description = input.description.trim();

  if (!input.projectId.trim()) {
    throw new Error("Project ID is required.");
  }

  if (!title) {
    throw new Error("Idea title is required.");
  }

  if (!description) {
    throw new Error("Idea description is required.");
  }

  return createIdea({
    userId: input.userId,
    projectId: input.projectId,
    researchId: input.researchId ?? null,
    title,
    description,
    type: input.type ?? "other",
  });
}

export async function generateIdeaService(
  input: GenerateIdeaInput
): Promise<Idea> {
  const prompt = input.prompt.trim();

  if (!input.projectId.trim()) {
    throw new Error("Project ID is required.");
  }

  if (!prompt) {
    throw new Error("Idea generation prompt is required.");
  }

  let researchContext: string | null = null;

  if (input.researchId) {
    const research = await getResearchById(
      input.researchId,
      input.userId
    );

    if (!research) {
      throw new Error("Research not found.");
    }

    if (research.projectId !== input.projectId) {
      throw new Error(
        "Research does not belong to this project."
      );
    }

    if (
      research.status !== "completed" ||
      !research.result
    ) {
      throw new Error(
        "Selected research is not completed."
      );
    }

    researchContext = research.result;
  }

  const orchestrationResult = await runOrchestrator({
    type: "idea_generation",
    input: prompt,
    contextualInput: researchContext ?? undefined,
    projectId: input.projectId,
    useRag: true,
    topK: 5,
    format: input.format,
    userId: input.userId,
  });

  const parsedIdea = parseGeneratedIdea(
    orchestrationResult.output
  );

  const idea = await createIdea({
    userId: input.userId,
    projectId: input.projectId,
    researchId: input.researchId ?? null,
    title: parsedIdea.title,
    description: parsedIdea.description,
    type: input.type ?? "other",
  });

  return updateIdea({
    id: idea.id,
    userId: input.userId,
    status: "generated",
  });
}

export async function getIdeaById(
  id: string,
  userId: string
): Promise<Idea | null> {
  return findIdeaById(
    id,
    userId
  );
}

export async function getIdeasByProjectId(
  projectId: string,
  userId: string
): Promise<Idea[]> {
  return findIdeasByProjectId(
    projectId,
    userId
  );
}

export async function updateIdeaService(
  input: UpdateIdeaInput
): Promise<Idea> {
  if (input.title !== undefined) {
    const title = input.title.trim();

    if (!title) {
      throw new Error(
        "Idea title cannot be empty."
      );
    }

    input.title = title;
  }

  if (input.description !== undefined) {
    const description =
      input.description.trim();

    if (!description) {
      throw new Error(
        "Idea description cannot be empty."
      );
    }

    input.description = description;
  }

  return updateIdea(input);
}

export async function deleteIdeaService(
  id: string,
  userId: string
): Promise<void> {
  await deleteIdea(
    id,
    userId
  );
}

function parseGeneratedIdea(
  output: string
): {
  title: string;
  description: string;
} {
  const titleMatch = output.match(
    /TITLE:\s*(.+?)(?:\n|$)/i
  );

  const descriptionMatch = output.match(
    /DESCRIPTION:\s*([\s\S]+)/i
  );

  const title =
    titleMatch?.[1]?.trim();

  const rawDescription =
    descriptionMatch?.[1]?.trim();

  const description =
    rawDescription
      ?.split(/\n\s*CONTEXT\s*:/i)[0]
      .trim();

  if (!title || !description) {
    throw new Error(
      "Generated idea has an invalid format."
    );
  }

  return {
    title,
    description,
  };
}