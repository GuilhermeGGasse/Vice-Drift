// orchestrate/types/generation.ts

export interface GenerationRequest {
  systemPrompt?: string;
  userPrompt: string;
}

export interface GenerationResult {
  text: string;
  model: string;
}