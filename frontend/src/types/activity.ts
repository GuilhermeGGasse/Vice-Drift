export interface RecentResearch {
  id: string;
  projectId: string;
  query: string;
  result: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface RecentIdea {
  id: string;
  projectId: string;
  researchId: string | null;
  title: string;
  description: string;
  type: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface RecentScreenplay {
  id: string;
  projectId: string;
  ideaId: string | null;
  title: string;
  content: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface RecentActivityResponse {
  research: RecentResearch | null;
  idea: RecentIdea | null;
  screenplay: RecentScreenplay | null;
}