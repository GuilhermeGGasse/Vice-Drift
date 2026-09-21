export interface Project {
  id: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateProjectInput {
  userId: string;
  name: string;
}

export interface UpdateProjectInput {
  id: string;
  userId: string;
  name: string;
}