import { apiRequest } from "./api";

import type {
  CreateScreenplayInput,
  GenerateScreenplayInput,
  Screenplay,
  UpdateScreenplayInput,
} from "../types/screenplay";

export async function createScreenplay(
  input: CreateScreenplayInput
): Promise<Screenplay> {
  return apiRequest<Screenplay>("/screenplays", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function generateScreenplay(
  input: GenerateScreenplayInput
): Promise<Screenplay> {
  return apiRequest<Screenplay>(
    "/screenplays/generate",
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
}

export async function getScreenplayById(
  id: string
): Promise<Screenplay> {
  return apiRequest<Screenplay>(
    `/screenplays/${id}`
  );
}

export async function getScreenplaysByProjectId(
  projectId: string
): Promise<Screenplay[]> {
  return apiRequest<Screenplay[]>(
    `/projects/${projectId}/screenplays`
  );
}

export async function updateScreenplay(
  id: string,
  input: UpdateScreenplayInput
): Promise<Screenplay> {
  return apiRequest<Screenplay>(
    `/screenplays/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    }
  );
}

export async function deleteScreenplay(
  id: string
): Promise<void> {
  return apiRequest<void>(
    `/screenplays/${id}`,
    {
      method: "DELETE",
    }
  );
}