import type { RetrievedContext } from "../types/context.js";

export interface RetrieveContextInput {
  query: string;
  topK?: number;
}

export type RetrieveContextResult = RetrievedContext[];