export type IdeaStatus =
  | "draft"
  | "generated"
  | "saved"
  | "discarded";

export type IdeaType =
  | "informative"
  | "visual"
  | "action"
  | "ambient"
  | "showcase"
  | "reaction"
  | "comparison"
  | "other";

export interface Idea {
  id: string;
  projectId: string;
  researchId: string | null;

  title: string;
  description: string;

  type: IdeaType;
  status: IdeaStatus;

  createdAt: string;
  updatedAt: string;
}

export interface CreateIdeaInput {
  projectId: string;
  researchId?: string | null;

  title: string;
  description: string;

  type?: IdeaType;
}

export interface GenerateIdeaInput {
  projectId: string;
  researchId?: string | null;

  prompt: string;
  type?: IdeaType;
}

export interface UpdateIdeaInput {
  title?: string;
  description?: string;
  type?: IdeaType;
  status?: IdeaStatus;
}