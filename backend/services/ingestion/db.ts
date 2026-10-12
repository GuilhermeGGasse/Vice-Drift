//services/ingestion/db.ts
import { Pool } from "pg";

import { env } from "../../src/config/env.js";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

export interface InsertEmbeddingInput {
  sourceType: string;
  content: string;
  embedding: number[];
  metadata: Record<string, unknown>;
}

/** No partial article is visible if an insert fails. API calls happen beforehand. */
export async function insertArticleEmbeddings(
  url: string,
  inputs: InsertEmbeddingInput[]
): Promise<void> {
  if (
    !inputs.length ||
    inputs.some(
      (input, index) =>
        input.sourceType !== "global-rag" ||
        input.metadata.url !== url ||
        input.metadata.chunkIndex !== index ||
        input.metadata.chunkCount !== inputs.length
    )
  ) {
    throw new Error("Lote de embeddings de artigo inválido.");
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Serializes writes for the same URL among callers of this function.
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext($1))",
      [url]
    );

    const existing = await client.query(
      "SELECT 1 FROM embeddings WHERE source_type = 'global-rag' AND metadata->>'url' = $1 LIMIT 1",
      [url]
    );

    if ((existing.rowCount ?? 0) > 0) {
      throw new Error(
        `Embeddings já existentes; não sobrescrever automaticamente: ${url}`
      );
    }

    for (const input of inputs) {
      await client.query(
        `INSERT INTO embeddings (source_type, content, embedding, metadata)
         VALUES ($1, $2, $3::vector, $4::jsonb)`,
        [
          input.sourceType,
          input.content,
          `[${input.embedding.join(",")}]`,
          JSON.stringify(input.metadata),
        ]
      );
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/** Legacy chunks have no completion marker: existence alone is not success. */
export async function getArticleEmbeddingState(
  url: string
): Promise<"absent" | "complete" | "legacy-or-partial"> {
  const result = await pool.query(
    "SELECT metadata FROM embeddings WHERE source_type = 'global-rag' AND metadata->>'url' = $1",
    [url]
  );

  if (!result.rows.length) return "absent";

  const count = result.rows.length;
  const indices = new Set<number>();

  for (const { metadata } of result.rows) {
    if (
      metadata?.chunkCount !== count ||
      !Number.isInteger(metadata?.chunkIndex) ||
      metadata.chunkIndex < 0 ||
      metadata.chunkIndex >= count
    ) {
      return "legacy-or-partial";
    }

    indices.add(metadata.chunkIndex);
  }

  return indices.size === count ? "complete" : "legacy-or-partial";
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

export type CreativeTechniqueEmbeddingState =
  | "absent"
  | "complete"
  | "partial";

async function getCreativeTechniqueState(
  client: {
    query: (
      sql: string,
      values?: unknown[]
    ) => Promise<{
      rows: Array<{ metadata: Record<string, unknown> }>;
    }>;
  },
  technique: string,
  expectedChunkCount: number
): Promise<CreativeTechniqueEmbeddingState> {
  const result = await client.query(
    `
      SELECT metadata
      FROM embeddings
      WHERE source_type = $1
        AND metadata->>'knowledgeType' = 'creative_technique'
        AND metadata->>'technique' = $2
    `,
    ["creative-rag", technique]
  );

  if (result.rows.length === 0) {
    return "absent";
  }

  const indices = new Set<number>();

  for (const { metadata } of result.rows) {
    const index = metadata.chunkIndex;

    if (
      metadata.chunkCount !== expectedChunkCount ||
      !Number.isInteger(index) ||
      Number(index) < 0 ||
      Number(index) >= expectedChunkCount ||
      indices.has(Number(index))
    ) {
      return "partial";
    }

    indices.add(Number(index));
  }

  return result.rows.length === expectedChunkCount &&
    indices.size === expectedChunkCount
    ? "complete"
    : "partial";
}

export async function getCreativeTechniqueEmbeddingState(
  technique: string,
  expectedChunkCount: number
): Promise<CreativeTechniqueEmbeddingState> {
  return getCreativeTechniqueState(
    pool,
    technique,
    expectedChunkCount
  );
}

export async function insertCreativeTechniqueEmbeddings(
  technique: string,
  inputs: InsertEmbeddingInput[]
): Promise<"inserted" | "already-exists"> {
  if (
    inputs.length === 0 ||
    inputs.some(
      (input, index) =>
        input.sourceType !== "creative-rag" ||
        input.metadata.knowledgeType !== "creative_technique" ||
        input.metadata.technique !== technique ||
        input.metadata.chunkIndex !== index ||
        input.metadata.chunkCount !== inputs.length
    )
  ) {
    throw new Error(
      `Lote de embeddings inválido para a técnica "${technique}".`
    );
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext($1))",
      [`creative-rag:${technique}`]
    );

    const state = await getCreativeTechniqueState(
      client,
      technique,
      inputs.length
    );

    if (state === "complete") {
      await client.query("COMMIT");
      return "already-exists";
    }

    if (state === "partial") {
      throw new Error(
        `A técnica "${technique}" possui embeddings incompletos. ` +
          "Verifique os registros antes de tentar novamente."
      );
    }

    for (const input of inputs) {
      await client.query(
        `
          INSERT INTO embeddings
            (source_type, content, embedding, metadata)
          VALUES ($1, $2, $3::vector, $4::jsonb)
        `,
        [
          input.sourceType,
          input.content,
          `[${input.embedding.join(",")}]`,
          JSON.stringify(input.metadata),
        ]
      );
    }

    await client.query("COMMIT");
    return "inserted";
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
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
  limit = 5,
  sourceType?: string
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
      WHERE ($3::text IS NULL OR source_type = $3)
      ORDER BY embedding <=> $1::vector
      LIMIT $2
    `,
    [embeddingStr, limit, sourceType ?? null]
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