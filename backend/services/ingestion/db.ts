//services/ingestion/db.ts
import { Pool } from "pg";

import { env } from "../../src/config/env.js";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

interface InsertEmbeddingInput {
  sourceType: string;
  content: string;
  embedding: number[];
  metadata: Record<string, unknown>;
}

export async function insertEmbedding(
  input: InsertEmbeddingInput
): Promise<void> {
  const embeddingStr = `[${input.embedding.join(",")}]`;

  await pool.query(
    `INSERT INTO embeddings (source_type, content, embedding, metadata)
     VALUES ($1, $2, $3::vector, $4::jsonb)`,
    [
      input.sourceType,
      input.content,
      embeddingStr,
      JSON.stringify(input.metadata),
    ]
  );
}

export interface SearchResult {
  id: string;
  sourceType: string;
  content: string;
  metadata: Record<string, unknown>;
  distance: number;
}

export async function searchSimilarEmbeddings(
  embedding: number[],
  limit = 5
): Promise<SearchResult[]> {
  const embeddingStr = `[${embedding.join(",")}]`;

  const result = await pool.query(
    `
    SELECT
      id,
      source_type,
      content,
      metadata,
      embedding <=> $1::vector AS distance
    FROM embeddings
    ORDER BY embedding <=> $1::vector
    LIMIT $2
    `,
    [embeddingStr, limit]
  );

  return result.rows.map((row) => ({
    id: row.id,
    sourceType: row.source_type,
    content: row.content,
    metadata: row.metadata,
    distance: Number(row.distance),
  }));
}

export async function embeddingUrlExists(
  url: string
): Promise<boolean> {
  const result = await pool.query(
    `
      SELECT 1
      FROM embeddings
      WHERE metadata->>'url' = $1
      LIMIT 1
    `,
    [url]
  );

  return (result.rowCount ?? 0) > 0;
}