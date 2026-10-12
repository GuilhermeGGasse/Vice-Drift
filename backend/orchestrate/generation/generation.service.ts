import OpenAI from "openai";

import { env } from "../../src/config/env.js";

import {
  GenerationRequest,
  GenerationResult,
} from "../types/generation.js";

import {
  reserveOpenAiUsage,
  settleOpenAiUsage,
  releaseOpenAiUsage,
} from "../../services/plans/usage.runtime.js";

const MODEL = "gpt-4.1-mini";
const MAX_OUTPUT_TOKENS = 4000;

const openai = new OpenAI({
  apiKey: env.OPENAI_API_KEY,
});

export async function generateText(
  request: GenerationRequest
): Promise<GenerationResult> {
  const inputText = [
    request.systemPrompt?.trim(),
    request.userPrompt,
  ]
    .filter(Boolean)
    .join("\n\n");

  // In development simulation mode, reserve budget before calling OpenAI.
  // Outside that mode, the runtime returns null and accounting stays inactive.
  const reservation = await reserveOpenAiUsage({
    userId: request.userId,
    inputText,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    operationType: "text_generation",
  });

  let response;

  try {
    response = await openai.responses.create({
      model: MODEL,
      instructions: request.systemPrompt,
      input: request.userPrompt,
      max_output_tokens: MAX_OUTPUT_TOKENS,
    });
  } catch (error) {
    // The provider call failed, so release any reservation made beforehand.
    if (reservation) {
      try {
        await releaseOpenAiUsage(reservation);
      } catch (releaseError) {
        console.error(
          "Failed to release AI usage reservation after generation error:",
          releaseError
        );
      }
    }

    throw error;
  }

  // If usage is missing, do not release the reservation: the provider may
  // have incurred a cost, so leave it pending for reconciliation.
  if (!response.usage) {
    throw new Error(
      "OpenAI response did not include usage data; the AI usage reservation remains pending."
    );
  }

  if (reservation) {
    await settleOpenAiUsage(
      reservation,
      {
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
        cachedInputTokens:
          response.usage.input_tokens_details?.cached_tokens ?? 0,
      },
      {
        modelName: response.model,
        metadata: {
          operationType: "text_generation",
        },
      }
    );
  }

  return {
    text: response.output_text.trim(),
    model: response.model,
  };
}
