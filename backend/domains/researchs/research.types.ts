export type ResearchStatus =
  | "pending"
  | "processing"
  | "completed"
  | "failed";

export interface Research {
  id: string;
  projectId: string;
  query: string;
  result: string | null;
  status: ResearchStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateResearchInput {
  userId: string;
  projectId: string;
  query: string;
}

export interface UpdateResearchResultInput {
  id: string;
  userId: string;
  result?: string;
  status: ResearchStatus;
}