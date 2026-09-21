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

  createdAt: string;
  updatedAt: string;
}

export interface CreateScreenplayInput {
  projectId: string;
  ideaId?: string | null;

  title: string;
  content: string;
}

export interface GenerateScreenplayInput {
  projectId: string;
  ideaId?: string | null;

  prompt: string;
}

export interface UpdateScreenplayInput {
  title?: string;
  content?: string;
  status?: ScreenplayStatus;
}