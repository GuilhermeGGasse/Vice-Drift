import OpenAI from "openai";

import { env } from "../../src/config/env.js";

import {
  GenerationRequest,
  GenerationResult,
} from "../types/generation.js";

const openai = new OpenAI({
  apiKey: env.OPENAI_API_KEY,
});

export async function generateText(
  request: GenerationRequest
): Promise<GenerationResult> {
  const response = await openai.responses.create({
    model: "gpt-4.1-mini",
    instructions: request.systemPrompt,
    input: request.userPrompt,
  });

  return {
    text: response.output_text.trim(),
    model: "gpt-4.1-mini",
  };
}