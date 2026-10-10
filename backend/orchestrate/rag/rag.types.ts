import type { RetrievedContext } from "../types/context.js";

export interface RetrieveContextInput {
  query: string;
  topK?: number;
  sourceType?: string
}

export type RetrieveContextResult = RetrievedContext[];