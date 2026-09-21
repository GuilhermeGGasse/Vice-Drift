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

  createdAt: string;
  updatedAt: string;
}

export interface CreateResearchInput {
  projectId: string;
  query: string;
}