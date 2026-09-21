export interface InputGuardrailRequest {
  userInput: string;
}

export interface InputGuardrailResult {
  valid: boolean;
  normalizedUserInput: string;
  errors: string[];
}