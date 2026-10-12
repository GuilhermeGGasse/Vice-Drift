
import { Pool } from "pg";
import { env } from "../../src/config/env.js";
import { generateEmbedding } from "./embedding.js";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

const DEFAULT_THRESHOLD = 0.10;

export interface SemanticCacheLookupInput {
  userId: string;
  projectId?: string;
  taskType: string;
  contextHash: string;
  prompt: string;
  threshold?: number;
}

export interface CachedResponse {
  prompt: string;
  response: string;
  distance: number;
  modelName: string;
}

export interface SemanticCacheLookupResult {
  cachedResponse: CachedResponse | null;
  embedding: number[];
}

export interface SaveSemanticCacheInput {
  userId: string;
  projectId?: string;
  taskType: string;
  contextHash: string;
  prompt: string;
  response: string;
  modelName: string;
  embedding: number[];
}

function validateScope(input: {
  userId: string;
  projectId?: string;
  taskType: string;
  contextHash: string;
}): void {
  if (!/^[1-9]\d*$/.test(input.userId)) {
    throw new Error("Invalid semantic cache userId.");
  }

  if (
    input.projectId !== undefined &&
    !/^[1-9]\d*$/.test(input.projectId)
  ) {
    throw new Error("Invalid semantic cache projectId.");
  }

  if (!input.taskType.trim()) {
    throw new Error("Semantic cache taskType is required.");
  }

  if (!/^[a-f0-9]{64}$/i.test(input.contextHash)) {
    throw new Error("Invalid semantic cache contextHash.");
  }
}

function toVectorString(embedding: number[]): string {
  if (
    embedding.length !== 1536 ||
    embedding.some((value) => !Number.isFinite(value))
  ) {
    throw new Error("Invalid semantic cache embedding.");
  }

  return `[${embedding.join(",")}]`;
}

/**
 * Generates one query embedding and searches only within the exact
 * user, project, task type, and context scope.
 *
 * The returned embedding can be reused if the lookup misses.
 */
export async function findSemanticCache(
  input: SemanticCacheLookupInput,
): Promise<SemanticCacheLookupResult> {
  validateScope(input);

  const prompt = input.prompt.trim();

  if (!prompt) {
    throw new Error("Semantic cache prompt is required.");
  }

  const threshold = input.threshold ?? DEFAULT_THRESHOLD;

  if (
    !Number.isFinite(threshold) ||
    threshold < 0 ||
    threshold > 2
  ) {
    throw new Error("Invalid semantic cache threshold.");
  }

  const embedding = await generateEmbedding(prompt, {
    userId: input.userId,
    operationType: "semantic_cache_query_embedding",
    metadata: {
      taskType: input.taskType,
      projectId: input.projectId ?? null,
    },
  });

  const embeddingStr = toVectorString(embedding);

  const result = await pool.query(
    `
    SELECT
      prompt,
      response,
      model_name,
      embedding <=> $1::vector AS distance
    FROM semantic_cache
    WHERE user_id = $2::bigint
      AND project_id IS NOT DISTINCT FROM $3::bigint
      AND task_type = $4
      AND context_hash = $5
      AND model_name IS NOT NULL
      AND embedding <=> $1::vector <= $6
    ORDER BY distance ASC
    LIMIT 1
    `,
    [
      embeddingStr,
      input.userId,
      input.projectId ?? null,
      input.taskType,
      input.contextHash,
      threshold,
    ],
  );

  if (result.rows.length === 0) {
    return {
      cachedResponse: null,
      embedding,
    };
  }

  const row = result.rows[0];

  return {
    cachedResponse: {
      prompt: row.prompt,
      response: row.response,
      distance: Number(row.distance),
      modelName: row.model_name,
    },
    embedding,
  };
}

/**
 * Stores a validated response using the embedding already generated
 * during the lookup. No additional embedding API call is needed.
 */
export async function saveSemanticCache(
  input: SaveSemanticCacheInput,
): Promise<void> {
  validateScope(input);

  const prompt = input.prompt.trim();
  const response = input.response.trim();
  const modelName = input.modelName.trim();

  if (!prompt || !response || !modelName) {
    throw new Error(
      "Semantic cache prompt, response, and modelName are required.",
    );
  }

  const embeddingStr = toVectorString(input.embedding);

  await pool.query(
    `
    INSERT INTO semantic_cache (
      user_id,
      project_id,
      task_type,
      context_hash,
      model_name,
      prompt,
      embedding,
      response
    )
    VALUES (
      $1::bigint,
      $2::bigint,
      $3,
      $4,
      $5,
      $6,
      $7::vector,
      $8
    )
    `,
    [
      input.userId,
      input.projectId ?? null,
      input.taskType,
      input.contextHash,
      modelName,
      prompt,
      embeddingStr,
      response,
    ],
  );
}
