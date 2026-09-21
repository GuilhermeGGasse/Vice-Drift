// orchestrate/types/result.ts

import { RetrievedContext } from "./context.js";

export interface OrchestrateMetadata {
  model: string;
  ragUsed: boolean;
  retrievedContexts: number;
}

export interface OrchestrateResult {
  output: string;
  contextUsed: RetrievedContext[];
  metadata?: OrchestrateMetadata;
}