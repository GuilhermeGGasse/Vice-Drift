// services/ingestion/semantic-cache.ts
import { Pool } from "pg";
import { env } from "../../src/config/env.js";
import { generateEmbedding } from "./embedding.js";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

export interface CachedResponse {
  prompt: string;
  response: string;
  distance: number;
}

/**
 * Busca uma resposta no cache usando similaridade semântica por cosseno.
 * Um threshold menor que 0.12 geralmente indica alta similaridade vetorial.
 */
export async function findSemanticCache(
  prompt: string,
  threshold = 0.10
): Promise<CachedResponse | null> {
  const embedding = await generateEmbedding(prompt);
  const embeddingStr = `[${embedding.join(",")}]`;

  const result = await pool.query(
    `
    SELECT
      prompt,
      response,
      embedding <=> $1::vector AS distance
    FROM semantic_cache
    WHERE embedding <=> $1::vector <= $2
    ORDER BY distance ASC
    LIMIT 1
    `,
    [embeddingStr, threshold]
  );

  if (!result.rows.length) {
    return null;
  }

  const row = result.rows[0];
  return {
    prompt: row.prompt,
    response: row.response,
    distance: Number(row.distance),
  };
}

/**
 * Salva uma nova consulta e sua respectiva resposta no cache semântico.
 */
export async function saveSemanticCache(
  prompt: string,
  response: string
): Promise<void> {
  const embedding = await generateEmbedding(prompt);
  const embeddingStr = `[${embedding.join(",")}]`;

  await pool.query(
    `
    INSERT INTO semantic_cache (prompt, embedding, response)
    VALUES ($1, $2::vector, $3)
    `,
    [prompt, embeddingStr, response]
  );
}