// orchestrate/types/generation.ts

export interface GenerationRequest {
  userId: string;
  systemPrompt?: string;
  userPrompt: string;
}

export interface GenerationResult {
  text: string;
  model: string;
}
