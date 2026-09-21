import type {
  OutputGuardrailRequest,
  OutputGuardrailResult,
} from "./output.types.js";

const MAX_OUTPUT_LENGTH = 30_000;

function normalizeOutput(text: string): string {
  return text
    .trim()
    .replace(/\r\n/g, "\n");
}

export function validateOutput(
  input: OutputGuardrailRequest
): OutputGuardrailResult {
  const normalizedText = normalizeOutput(input.text);

  const errors: string[] = [];

  if (!normalizedText) {
    errors.push("Generated output is empty.");
  }

  if (normalizedText.length > MAX_OUTPUT_LENGTH) {
    errors.push(
      `Generated output exceeds the maximum length of ${MAX_OUTPUT_LENGTH} characters.`
    );
  }

  return {
    valid: errors.length === 0,
    normalizedText,
    errors,
  };
}