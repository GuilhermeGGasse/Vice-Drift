import type { OrchestrateTask } from "../types/task.js";
import type { OrchestrateResult } from "../types/result.js";

export interface RunOrchestratorInput extends OrchestrateTask {
  useRag?: boolean;
  topK?: number;
  format?: "short" | "long";
}

export type RunOrchestratorResult = OrchestrateResult;