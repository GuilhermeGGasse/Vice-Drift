import {
  createScreenplay,
  deleteScreenplay,
  findScreenplayById,
  findScreenplaysByProjectId,
  updateScreenplay,
} from "./screenplay.repository.js";

import type {
  CreateScreenplayInput,
  GenerateScreenplayInput,
  Screenplay,
  UpdateScreenplayInput,
} from "./screenplay.types.js";

import { getIdeaById } from "../ideas/idea.service.js";

import { runOrchestrator } from "../../orchestrate/orchestrator/orchestrator.service.js";

export async function createScreenplayService(
  input: CreateScreenplayInput
): Promise<Screenplay> {
  const title = input.title.trim();
  const content = input.content.trim();

  if (!input.projectId.trim()) {
    throw new Error("Project ID is required.");
  }

  if (!title) {
    throw new Error("Screenplay title is required.");
  }

  if (!content) {
    throw new Error("Screenplay content is required.");
  }

  return createScreenplay({
    userId: input.userId,
    projectId: input.projectId,
    ideaId: input.ideaId ?? null,
    title,
    content,
  });
}

export async function generateScreenplayService(
  input: GenerateScreenplayInput
): Promise<Screenplay> {
  const prompt = input.prompt.trim();

  if (!input.projectId.trim()) {
    throw new Error("Project ID is required.");
  }

  if (!prompt) {
    throw new Error(
      "Screenplay generation prompt is required."
    );
  }

  let ideaContext: string | null = null;

  if (input.ideaId) {
    const idea = await getIdeaById(
      input.ideaId,
      input.userId
    );

    if (!idea) {
      throw new Error("Idea not found.");
    }

    if (idea.projectId !== input.projectId) {
      throw new Error(
        "Idea does not belong to this project."
      );
    }

    ideaContext = `
IDEA TITLE:

${idea.title}

IDEA DESCRIPTION:

${idea.description}
`.trim();
  }

  const orchestrationResult = await runOrchestrator({
    type: "screenplay_generation",
    input: prompt,
    contextualInput: ideaContext ?? undefined,
    projectId: input.projectId,
    useRag: true,
    topK: 5,
    userId: input.userId,
  });

  const parsedScreenplay = parseGeneratedScreenplay(
    orchestrationResult.output
  );

  const screenplay = await createScreenplay({
    userId: input.userId,
    projectId: input.projectId,
    ideaId: input.ideaId ?? null,
    title: parsedScreenplay.title,
    content: parsedScreenplay.content,
  });

  return updateScreenplay({
    id: screenplay.id,
    userId: input.userId,
    status: "generated",
  });
}

export async function getScreenplayById(
  id: string,
  userId: string
): Promise<Screenplay | null> {
  return findScreenplayById(
    id,
    userId
  );
}

export async function getScreenplaysByProjectId(
  projectId: string,
  userId: string
): Promise<Screenplay[]> {
  return findScreenplaysByProjectId(
    projectId,
    userId
  );
}

export async function updateScreenplayService(
  input: UpdateScreenplayInput
): Promise<Screenplay> {
  if (input.title !== undefined) {
    const title = input.title.trim();

    if (!title) {
      throw new Error(
        "Screenplay title cannot be empty."
      );
    }

    input.title = title;
  }

  if (input.content !== undefined) {
    const content = input.content.trim();

    if (!content) {
      throw new Error(
        "Screenplay content cannot be empty."
      );
    }

    input.content = content;
  }

  return updateScreenplay(input);
}

export async function deleteScreenplayService(
  id: string,
  userId: string
): Promise<void> {
  await deleteScreenplay(
    id,
    userId
  );
}

function parseGeneratedScreenplay(
  output: string
): {
  title: string;
  content: string;
} {
  const titleMatch = output.match(
    /TITLE:\s*(.+?)(?:\n|$)/i
  );

  const contentMatch = output.match(
    /CONTENT:\s*([\s\S]+)/i
  );

  const title =
    titleMatch?.[1]?.trim();

  const rawContent =
    contentMatch?.[1]?.trim();

  const content = rawContent
    ?.split(/\n\s*CONTEXT\s*:/i)[0]
    .replace(/<\/?script>/gi, "")
    .trim();

  if (!title || !content) {
    throw new Error(
      "Generated screenplay has an invalid format."
    );
  }

  return {
    title,
    content,
  };
}