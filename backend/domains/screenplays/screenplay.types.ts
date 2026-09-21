export type ScreenplayStatus =
  | "draft"
  | "generated"
  | "saved"
  | "discarded";

export interface Screenplay {
  id: string;
  projectId: string;
  ideaId: string | null;
  title: string;
  content: string;
  status: ScreenplayStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateScreenplayInput {
  userId: string;
  projectId: string;
  ideaId?: string | null;
  title: string;
  content: string;
}

export interface UpdateScreenplayInput {
  id: string;
  userId: string;
  title?: string;
  content?: string;
  status?: ScreenplayStatus;
}

export interface GenerateScreenplayInput {
  userId: string;
  projectId: string;
  ideaId?: string | null;
  prompt: string;
}