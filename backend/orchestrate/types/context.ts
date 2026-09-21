// orchestrate/types/context.ts

export interface RetrievedContext {
  id: string;
  content: string;
  sourceType: string;
  metadata: Record<string, unknown>;
  relevance: number;
}