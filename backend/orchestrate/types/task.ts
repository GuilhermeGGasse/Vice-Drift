export const ORCHESTRATE_TASK_TYPES = [
  "factual_qa",
  "research",
  "idea_generation",
  "screenplay_generation",
  "chat",
] as const;

export type OrchestrateTaskType =
  (typeof ORCHESTRATE_TASK_TYPES)[number];

export interface OrchestrateTask {
  userId: string;
  type: OrchestrateTaskType;
  input: string;
  contextualInput?: string;
  projectId?: string;
  metadata?: Record<string, unknown>;
}
