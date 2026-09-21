//services/ingestion/embedding.ts
import OpenAI from 'openai';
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
}