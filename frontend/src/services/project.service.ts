import { apiRequest } from "./api";

import type {
  CreateProjectInput,
  Project,
  UpdateProjectInput,
} from "../types/project";

export async function createProject(
  input: CreateProjectInput
): Promise<Project> {
  return apiRequest<Project>("/projects", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function getAllProjects(): Promise<Project[]> {
  return apiRequest<Project[]>("/projects");
}

export async function getProjectById(
  id: string
): Promise<Project> {
  return apiRequest<Project>(`/projects/${id}`);
}

export async function updateProject(
  id: string,
  input: UpdateProjectInput
): Promise<Project> {
  return apiRequest<Project>(`/projects/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function deleteProject(
  id: string
): Promise<void> {
  return apiRequest<void>(`/projects/${id}`, {
    method: "DELETE",
  });
}