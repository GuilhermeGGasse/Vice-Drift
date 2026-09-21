import { apiRequest } from "./api";

import type {
  CreateIdeaInput,
  GenerateIdeaInput,
  Idea,
  UpdateIdeaInput,
} from "../types/idea";

export async function createIdea(
  input: CreateIdeaInput
): Promise<Idea> {
  return apiRequest<Idea>("/ideas", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function generateIdea(
  input: GenerateIdeaInput
): Promise<Idea> {
  return apiRequest<Idea>("/ideas/generate", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function getIdeaById(
  id: string
): Promise<Idea> {
  return apiRequest<Idea>(`/ideas/${id}`);
}

export async function getIdeasByProjectId(
  projectId: string
): Promise<Idea[]> {
  return apiRequest<Idea[]>(
    `/projects/${projectId}/ideas`
  );
}

export async function updateIdea(
  id: string,
  input: UpdateIdeaInput
): Promise<Idea> {
  return apiRequest<Idea>(`/ideas/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function deleteIdea(
  id: string
): Promise<void> {
  return apiRequest<void>(`/ideas/${id}`, {
    method: "DELETE",
  });
}