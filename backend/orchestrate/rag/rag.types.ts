import type { RetrievedContext } from "../types/context.js";

export interface RetrieveContextInput {
  query: string;
  /* Pass for user-facing retrieval so its embedding cost is assigned to the user. */
  userId?: string;
  topK?: number;
  sourceType?: string;
}

export type RetrieveContextResult = RetrievedContext[];

/*
import type { RetrievedContext } from "../types/context.js";

export interface RetrieveContextInput {
  query: string;
  topK?: number;
  sourceType?: string
}

export type RetrieveContextResult = RetrievedContext[];*/