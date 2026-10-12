//services/ingestion/embedding.ts

// services/ingestion/embedding.ts
import OpenAI from "openai";

import { env } from "../../src/config/env.js";
import {
  releaseOpenAiUsage,
  reserveOpenAiEmbeddingUsage,
  settleOpenAiEmbeddingUsage,
} from "../plans/usage.runtime.js";

const MODEL = "text-embedding-3-small";
const openai = new OpenAI({
  apiKey: env.OPENAI_API_KEY,
});

export interface GenerateEmbeddingOptions {
  /** Omit for ingestion and other system-level embeddings not charged to a user. */
  userId?: string;
  operationType?: string;
  metadata?: Record<string, unknown>;
}

export async function generateEmbedding(
  text: string,
  options: GenerateEmbeddingOptions = {},
): Promise<number[]> {
  if (options.userId !== undefined && !options.userId.trim()) {
    throw new Error("userId must not be empty when supplied for embedding usage.");
  }

  const operationType = options.operationType ?? "rag_query_embedding";
  const reservation = options.userId
    ? await reserveOpenAiEmbeddingUsage({
        userId: options.userId,
        inputText: text,
        operationType,
        metadata: options.metadata,
      })
    : null;

  let response;
  try {
    response = await openai.embeddings.create({
      model: MODEL,
      input: text,
    });
  } catch (error) {
    if (reservation) {
      try {
        await releaseOpenAiUsage(reservation);
      } catch (releaseError) {
        console.error(
          "Failed to release embedding usage reservation after provider error:",
          releaseError,
        );
      }
    }

    throw error;
  }

  if (reservation) {
    if (!response.usage) {
      // The provider call may have been billable; keep the reservation pending.
      throw new Error(
        "OpenAI embedding response did not include usage data; the reservation remains pending.",
      );
    }

    await settleOpenAiEmbeddingUsage(
      reservation,
      { inputTokens: response.usage.prompt_tokens },
      {
        modelName: response.model,
        metadata: {
          operationType,
          ...options.metadata,
        },
      },
    );
  }

  const embedding = response.data[0]?.embedding;
  if (!embedding) {
    throw new Error("OpenAI embedding response did not contain an embedding vector.");
  }

  return embedding;
}

/*import OpenAI from 'openai';
import { env } from "../../src/config/env.js";

const openai = new OpenAI({
  apiKey: env.OPENAI_API_KEY,
});

export async function generateEmbedding(text: string): Promise<number[]> {
  const response = await openai.embeddings.create({
    model: 'text-embedding-3-small',
    input: text,
  });

  return response.data[0].embedding;
}*/