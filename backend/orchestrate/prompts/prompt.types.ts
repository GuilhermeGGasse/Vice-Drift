import type { RetrievedContext } from "../types/context.js";
import type { OrchestrateTaskType } from "../types/task.js";

export type IdeaFormat = "short" | "long";

export interface BuildPromptInput {
  taskType: OrchestrateTaskType;
  userInput: string;
  contextualInput?: string;
  format?: IdeaFormat;
  context: RetrievedContext[];
}

export interface BuiltPrompt {
  systemPrompt: string;
  userPrompt: string;
}