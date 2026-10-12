import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { env } from "../../src/config/env.js";
import {
  findSemanticCache,
  saveSemanticCache,
} from "../../services/ingestion/semantic-cache.js";

const adminPool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 2,
});

const RUN_ID = randomUUID();
const TEST_MODEL_NAME = "semantic-cache-live-integration-test";
const TEST_PROMPT =
  "What is the purpose of a semantic cache in an AI application?";
const TEST_RESPONSE =
  "A semantic cache reuses a prior response for a sufficiently similar query within the same scope.";
const TEST_CONTEXT_HASH = createHash("sha256")
  .update(`semantic-cache-live-integration:${RUN_ID}`)
  .digest("hex");

let testUserId: string | undefined;

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`Live integration setup failed: ${message}`);
  }
}

async function createTemporaryUser(): Promise<string> {
  const email = `semantic-cache-live-${RUN_ID}@example.invalid`;
  const result = await adminPool.query<{ id: string }>(
    `
      INSERT INTO users (email, password_hash, name)
      VALUES ($1, $2, $3)
      RETURNING id::text AS id
    `,
    [email, "integration-test-placeholder-not-for-authentication", "Semantic cache live test"],
  );

  const id = result.rows[0]?.id;
  assert(id, "temporary test user should be created");
  return id;
}

describe("semantic cache live integration (real OpenAI embeddings + PostgreSQL)", () => {
  beforeAll(async () => {
    const dbResult = await adminPool.query<{ database_name: string }>(
      "SELECT current_database() AS database_name",
    );
    const databaseName = dbResult.rows[0]?.database_name;
    assert(
      databaseName === "vicedrift",
      `expected database \"vicedrift\", got ${JSON.stringify(databaseName)}; refusing to write test data`,
    );

    const schemaResult = await adminPool.query<{
      table_exists: boolean;
      vector_extension_exists: boolean;
    }>(`
      SELECT
        to_regclass('public.semantic_cache') IS NOT NULL AS table_exists,
        EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector') AS vector_extension_exists
    `);
    assert(schemaResult.rows[0]?.table_exists, "public.semantic_cache must exist");
    assert(schemaResult.rows[0]?.vector_extension_exists, "pgvector must be installed");

    testUserId = await createTemporaryUser();
  }, 30_000);

  afterAll(async () => {
    try {
      if (testUserId) {
        // The users foreign-key cascade removes only this run's cache records.
        await adminPool.query("DELETE FROM users WHERE id = $1::bigint", [testUserId]);
      }
    } finally {
      await adminPool.end();
    }
  }, 30_000);

  it("generates real embeddings, saves a miss, and retrieves the stored response", async () => {
    const firstLookup = await findSemanticCache({
      userId: testUserId!,
      taskType: "factual_qa",
      contextHash: TEST_CONTEXT_HASH,
      prompt: TEST_PROMPT,
    });

    expect(firstLookup.embedding).toHaveLength(1536);
    expect(firstLookup.embedding.every(Number.isFinite)).toBe(true);
    expect(firstLookup.cachedResponse).toBeNull();
    console.log("PASS: real OpenAI embedding generated and initial lookup missed");

    await saveSemanticCache({
      userId: testUserId!,
      taskType: "factual_qa",
      contextHash: TEST_CONTEXT_HASH,
      prompt: TEST_PROMPT,
      response: TEST_RESPONSE,
      modelName: TEST_MODEL_NAME,
      embedding: firstLookup.embedding,
    });
    console.log("PASS: real module saved the entry to PostgreSQL/pgvector");

    const secondLookup = await findSemanticCache({
      userId: testUserId!,
      taskType: "factual_qa",
      contextHash: TEST_CONTEXT_HASH,
      prompt: TEST_PROMPT,
    });

    expect(secondLookup.cachedResponse).not.toBeNull();
    expect(secondLookup.cachedResponse?.response).toBe(TEST_RESPONSE);
    expect(secondLookup.cachedResponse?.prompt).toBe(TEST_PROMPT);
    expect(secondLookup.cachedResponse?.modelName).toBe(TEST_MODEL_NAME);
    expect(secondLookup.cachedResponse?.distance).toBeLessThanOrEqual(0.000001);
    expect(secondLookup.embedding).toHaveLength(1536);
    console.log("PASS: second real lookup retrieved the cached response");
  }, 90_000);
});
