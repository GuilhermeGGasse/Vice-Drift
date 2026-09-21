import {
  createProject,
  deleteProject,
  findAllProjects,
  findProjectById,
  updateProject,
} from "./project.repository.js";

import type {
  CreateProjectInput,
  Project,
  UpdateProjectInput,
} from "./project.types.js";

export async function createProjectService(
  input: CreateProjectInput
): Promise<Project> {
  const name = input.name.trim();

  if (!name) {
    throw new Error("Project name is required.");
  }

  return createProject({
    userId: input.userId,
    name,
  });
}

export async function getAllProjects(
  userId: string
): Promise<Project[]> {
  return findAllProjects(userId);
}

export async function getProjectById(
  id: string,
  userId: string
): Promise<Project | null> {
  return findProjectById(id, userId);
}

export async function updateProjectService(
  input: UpdateProjectInput
): Promise<Project> {
  const name = input.name.trim();

  if (!name) {
    throw new Error("Project name is required.");
  }

  return updateProject({
    id: input.id,
    userId: input.userId,
    name,
  });
}

export async function deleteProjectService(
  id: string,
  userId: string
): Promise<void> {
  await deleteProject(id, userId);
}