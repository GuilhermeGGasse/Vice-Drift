import type {
  OrchestrateTaskType,
} from "../../types/task.js";

export type DomainDecision =
  | "in_domain"
  | "out_of_domain"
  | "ambiguous";

export interface DomainGuardrailRequest {
  taskType: OrchestrateTaskType;
  userInput: string;
  contextualInput?: string;
}

export interface DomainGuardrailResult {
  decision: DomainDecision;
  reason: string;
}