import type { RetrievedContext } from "../types/context.js";
import type { OrchestrateTaskType } from "../types/task.js";

export interface BuildPromptInput {
  taskType: OrchestrateTaskType;
  userInput: string;
  contextualInput?: string;
  context: RetrievedContext[];
}

export interface BuiltPrompt {
  systemPrompt: string;
  userPrompt: string;
}