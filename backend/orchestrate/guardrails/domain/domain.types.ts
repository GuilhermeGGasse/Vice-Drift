import type {
  OrchestrateTaskType,
} from "../../types/task.js";

export type DomainDecision =
  | "in_domain"
  | "out_of_domain"
  | "ambiguous";

export interface DomainGuardrailRequest {
  userId: string;
  taskType: OrchestrateTaskType;
  userInput: string;
  contextualInput?: string;
  countAsUserRequest?: boolean;
}


export interface DomainGuardrailResult {
  decision: DomainDecision;
  reason: string;
}
