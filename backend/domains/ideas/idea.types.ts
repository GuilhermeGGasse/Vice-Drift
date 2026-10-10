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

export type IdeaFormat =
  | "short"
  | "long";

export interface Idea {
  id: string;
  projectId: string;
  researchId: string | null;
  title: string;
  description: string;
  type: IdeaType;
  status: IdeaStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateIdeaInput {
  userId: string;
  projectId: string;
  researchId?: string | null;
  title: string;
  description: string;
  type?: IdeaType;
}

export interface UpdateIdeaInput {
  id: string;
  userId: string;
  title?: string;
  description?: string;
  type?: IdeaType;
  status?: IdeaStatus;
}

export interface GenerateIdeaInput {
  userId: string;
  projectId: string;
  researchId?: string | null;
  prompt: string;
  type?: IdeaType;
  format?: IdeaFormat;
}