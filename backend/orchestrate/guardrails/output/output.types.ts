export interface OutputGuardrailRequest {
  text: string;
}

export interface OutputGuardrailResult {
  valid: boolean;
  normalizedText: string;
  errors: string[];
}