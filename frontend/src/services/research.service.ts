import { apiRequest } from "./api";

import type {
  CreateResearchInput,
  Research,
} from "../types/research";

export async function createResearch(
  input: CreateResearchInput
): Promise<Research> {
  return apiRequest<Research>("/research", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function getResearchByProjectId(
  projectId: string
): Promise<Research[]> {
  return apiRequest<Research[]>(
    `/projects/${projectId}/research`
  );
}

export async function getResearchById(
  id: string
): Promise<Research> {
  return apiRequest<Research>(`/research/${id}`);
}

export async function deleteResearch(
  id: string
): Promise<void> {
  return apiRequest<void>(
    `/research/${id}`,
    {
      method: "DELETE",
    }
  );
}