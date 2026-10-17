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
  timeout: 60_000,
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

  /*Reserva o orçamento antes de chamar a OpenAI; retorna null apenas 
  se a contabilização estiver desligada explicitamente 
  (apenas desenvolvimento)*/
  const reservation = await reserveOpenAiUsage({
    userId: request.userId,
    inputText,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    operationType: "text_generation",
    model: MODEL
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

  if (reservation) {
    if (!response.usage) {
      // A resposta já foi paga e o usuário deve recebê-la. A reserva fica
      // pendente e o reaper a liquida pela estimativa.
      console.error(
        "OpenAI response did not include usage data; reservation left pending for the reaper.",
        { reservationId: reservation.reservationId },
      );
    } else {
      try {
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
          },
        );
      } catch (settleError) {
        // A falha de contabilização não pode derrubar uma resposta já paga.
        console.error(
          "Failed to settle AI usage; reservation left pending for the reaper:",
          { reservationId: reservation.reservationId, settleError },
        );
      }
    }
  }

  return {
    text: response.output_text.trim(),
    model: response.model,
  };
}