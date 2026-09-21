import type {
  InputGuardrailRequest,
  InputGuardrailResult,
} from "./input.types.js";

const MAX_USER_INPUT_LENGTH = 20_000;

function normalizeText(text: string): string {
  return text
    .trim()
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ");
}

export function validateInput(
  input: InputGuardrailRequest
): InputGuardrailResult {
  const normalizedUserInput =
    normalizeText(input.userInput);

  const errors: string[] = [];

  if (!normalizedUserInput) {
    errors.push("User input is required.");
  }

  if (
    normalizedUserInput.length >
    MAX_USER_INPUT_LENGTH
  ) {
    errors.push(
      `User input exceeds the maximum length of ${MAX_USER_INPUT_LENGTH} characters.`
    );
  }

  return {
    valid: errors.length === 0,
    normalizedUserInput,
    errors,
  };
}