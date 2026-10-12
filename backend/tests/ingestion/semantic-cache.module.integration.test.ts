import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { env } from "../../src/config/env.js";

const mocks = vi.hoisted(() => ({
  generateEmbedding: vi.fn(),
}));

// Mock only the embedding provider. The semantic-cache module and its SQL
// execute normally against the real PostgreSQL/pgvector database.
vi.mock("../../services/ingestion/embedding.js", () => ({
  generateEmbedding: mocks.generateEmbedding,
}));

import {
  findSemanticCache,
  saveSemanticCache,
} from "../../services/ingestion/semantic-cache.js";

const DIMENSIONS = 1536;
const TEST_MODEL = "semantic-cache-integration-test-model";

const adminPool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 2,
});

let userAId: string | undefined;
let userBId: string | undefined;

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`Integration setup failed: ${message}`);
  }
}

function vectorWithAxis(axis: number): number[] {
  const vector = Array<number>(DIMENSIONS).fill(0);
  vector[axis] = 1;
  return vector;
}

function contextHash(label: string): string {
  return createHash("sha256")
    .update(`${label}:${randomUUID()}`)
    .digest("hex");
}

async function createTemporaryUser(label: string): Promise<string> {
  const email = `semantic-cache-module-test-${label}-${randomUUID()}@example.invalid`;
  const result = await adminPool.query<{ id: string }>(
    `
      INSERT INTO users (email, password_hash, name)
      VALUES ($1, $2, $3)
      RETURNING id::text AS id
    `,
    [email, "integration-test-placeholder-not-for-authentication", label],
  );

  const id = result.rows[0]?.id;
  assert(id, `temporary ${label} user should be created`);
  return id;
}

async function saveEntry(input: {
  userId: string;
  taskType?: string;
  contextHashValue?: string;
  prompt?: string;
  embedding?: number[];
}): Promise<void> {
  await saveSemanticCache({
    userId: input.userId,
    taskType: input.taskType ?? "factual_qa",
    contextHash: input.contextHashValue ?? contextHash("default"),
    prompt: input.prompt ?? "Stored test prompt",
    response: "Stored integration-test response",
    modelName: TEST_MODEL,
    embedding: input.embedding ?? vectorWithAxis(0),
  });
}

describe("semantic cache module integration (real PostgreSQL)", () => {
  beforeAll(async () => {
    const databaseResult = await adminPool.query<{ database_name: string }>(
      "SELECT current_database() AS database_name",
    );
    const databaseName = databaseResult.rows[0]?.database_name;

    assert(
      databaseName === "vicedrift",
      `expected database "vicedrift", got ${JSON.stringify(databaseName)}; refusing to write test data`,
    );

    const schemaResult = await adminPool.query<{
      table_exists: boolean;
      vector_extension_exists: boolean;
    }>(`
      SELECT
        to_regclass('public.semantic_cache') IS NOT NULL AS table_exists,
        EXISTS (
          SELECT 1 FROM pg_extension WHERE extname = 'vector'
        ) AS vector_extension_exists
    `);

    assert(schemaResult.rows[0]?.table_exists, "public.semantic_cache must exist");
    assert(schemaResult.rows[0]?.vector_extension_exists, "pgvector must be installed");

    userAId = await createTemporaryUser("user-a");
    userBId = await createTemporaryUser("user-b");
  });

  beforeEach(() => {
    mocks.generateEmbedding.mockReset();
    mocks.generateEmbedding.mockImplementation(async (text: string) =>
      vectorWithAxis(text.toLowerCase().includes("orthogonal") ? 1 : 0),
    );
  });

  afterAll(async () => {
    try {
      // The production module owns its own Pool, so these tests use unique
      // temporary users and cascade-delete their cache entries during cleanup.
      for (const userId of [userAId, userBId]) {
        if (userId) {
          await adminPool.query("DELETE FROM users WHERE id = $1::bigint", [userId]);
        }
      }
    } finally {
      await adminPool.end();
    }
  });

  it("saves through the real module and retrieves a matching entry", async () => {
    const hash = contextHash("save-and-find");
    const prompt = "  What regions are confirmed in GTA 6?  ";

    await saveEntry({
      userId: userAId!,
      contextHashValue: hash,
      prompt: "What regions are confirmed in GTA 6?",
    });

    const result = await findSemanticCache({
      userId: userAId!,
      taskType: "factual_qa",
      contextHash: hash,
      prompt,
    });

    expect(result.cachedResponse).not.toBeNull();
    expect(result.cachedResponse?.response).toBe("Stored integration-test response");
    expect(result.cachedResponse?.distance).toBe(0);
    expect(result.cachedResponse?.modelName).toBe(TEST_MODEL);
    expect(result.embedding).toEqual(vectorWithAxis(0));
    expect(mocks.generateEmbedding).toHaveBeenCalledWith(
      "What regions are confirmed in GTA 6?",
      {
        userId: userAId,
        operationType: "semantic_cache_query_embedding",
        metadata: {
          taskType: "factual_qa",
          projectId: null,
        },
      },
    );
    console.log("PASS: real saveSemanticCache/findSemanticCache round trip");
  });

  it("does not return one user's entry to another user", async () => {
    const hash = contextHash("user-isolation");
    await saveEntry({ userId: userAId!, contextHashValue: hash });

    const result = await findSemanticCache({
      userId: userBId!,
      taskType: "factual_qa",
      contextHash: hash,
      prompt: "Same semantic query",
    });

    expect(result.cachedResponse).toBeNull();
    console.log("PASS: module-level user isolation");
  });

  it("keeps task type and context hash isolated", async () => {
    const hash = contextHash("task-and-context-isolation");
    await saveEntry({ userId: userAId!, contextHashValue: hash });

    const otherTask = await findSemanticCache({
      userId: userAId!,
      taskType: "research",
      contextHash: hash,
      prompt: "Same semantic query",
    });
    const otherContext = await findSemanticCache({
      userId: userAId!,
      taskType: "factual_qa",
      contextHash: contextHash("different-context"),
      prompt: "Same semantic query",
    });

    expect(otherTask.cachedResponse).toBeNull();
    expect(otherContext.cachedResponse).toBeNull();
    console.log("PASS: module-level task and context isolation");
  });

  it("honors the cosine-distance threshold", async () => {
    const hash = contextHash("distance-threshold");
    await saveEntry({ userId: userAId!, contextHashValue: hash });

    const result = await findSemanticCache({
      userId: userAId!,
      taskType: "factual_qa",
      contextHash: hash,
      prompt: "orthogonal query vector",
      threshold: 0.1,
    });

    expect(result.cachedResponse).toBeNull();
    expect(result.embedding).toEqual(vectorWithAxis(1));
    console.log("PASS: module-level cosine-distance threshold");
  });

  it("rejects invalid scope before embedding or database lookup", async () => {
    await expect(
      findSemanticCache({
        userId: "invalid",
        taskType: "factual_qa",
        contextHash: contextHash("invalid-user"),
        prompt: "A query",
      }),
    ).rejects.toThrow("Invalid semantic cache userId.");

    expect(mocks.generateEmbedding).not.toHaveBeenCalled();
    console.log("PASS: module input validation before embedding");
  });
});
