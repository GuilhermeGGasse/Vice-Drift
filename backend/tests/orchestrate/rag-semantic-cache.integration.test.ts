import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { env } from "../../src/config/env.js";

const mocks = vi.hoisted(() => ({
  validateInput: vi.fn(),
  validateDomain: vi.fn(),
  validateOutput: vi.fn(),
  retrieveContext: vi.fn(),
  generateText: vi.fn(),
}));

// Keep guardrails deterministic and avoid text-generation charges.
// The prompt builder, semantic-cache module, OpenAI embedding service,
// PostgreSQL, and pgvector remain real.
vi.mock("../../orchestrate/guardrails/input/input.guardrail.js", () => ({
  validateInput: mocks.validateInput,
}));
vi.mock("../../orchestrate/guardrails/domain/domain.guardrail.js", () => ({
  validateDomain: mocks.validateDomain,
}));
vi.mock("../../orchestrate/guardrails/output/output.guardrail.js", () => ({
  validateOutput: mocks.validateOutput,
}));
vi.mock("../../orchestrate/rag/rag.service.js", () => ({
  retrieveContext: mocks.retrieveContext,
}));
vi.mock("../../orchestrate/generation/generation.service.js", () => ({
  generateText: mocks.generateText,
}));

import { runOrchestrator } from "../../orchestrate/orchestrator/orchestrator.service.js";

const adminPool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 2,
});

const RUN_ID = randomUUID();
const TEST_EMAIL = `rag-cache-live-${RUN_ID}@example.invalid`;
const TEST_INPUT =
  "What does the available evidence say about the map in GTA 6?";

let testUserId: string | undefined;

const evidenceA = {
  id: `rag-cache-evidence-a-${RUN_ID}`,
  sourceType: "global-rag",
  content:
    "Test evidence A: a fictional test source says the map contains coastal roads.",
  metadata: {
    source: "integration-test",
    title: "Controlled evidence A",
    knowledgeType: "reported",
  },
  relevance: 0.95,
};

const evidenceB = {
  id: `rag-cache-evidence-b-${RUN_ID}`,
  sourceType: "global-rag",
  content:
    "Test evidence B: a different fictional test source says the map contains inland mountain roads.",
  metadata: {
    source: "integration-test",
    title: "Controlled evidence B",
    knowledgeType: "reported",
  },
  relevance: 0.95,
};

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`RAG/cache integration setup failed: ${message}`);
  }
}

async function createTemporaryUser(): Promise<string> {
  const result = await adminPool.query<{ id: string }>(
    `
      INSERT INTO users (email, password_hash, name)
      VALUES ($1, $2, $3)
      RETURNING id::text AS id
    `,
    [
      TEST_EMAIL,
      "integration-test-placeholder-not-for-authentication",
      "RAG/cache integration test",
    ],
  );

  const id = result.rows[0]?.id;
  assert(id, "temporary test user should be created");
  return id;
}

describe("RAG and semantic cache integration (real prompt builder, embeddings, PostgreSQL)", () => {
  beforeAll(async () => {
    const dbResult = await adminPool.query<{ database_name: string }>(
      "SELECT current_database() AS database_name",
    );
    const databaseName = dbResult.rows[0]?.database_name;

    assert(
      databaseName === "vicedrift",
      `expected database "vicedrift", got ${JSON.stringify(databaseName)}; refusing to write test data`,
    );

    const schemaResult = await adminPool.query<{
      users_table_exists: boolean;
      cache_table_exists: boolean;
      vector_extension_exists: boolean;
    }>(`
      SELECT
        to_regclass('public.users') IS NOT NULL AS users_table_exists,
        to_regclass('public.semantic_cache') IS NOT NULL AS cache_table_exists,
        EXISTS (
          SELECT 1 FROM pg_extension WHERE extname = 'vector'
        ) AS vector_extension_exists
    `);

    assert(schemaResult.rows[0]?.users_table_exists, "public.users must exist");
    assert(schemaResult.rows[0]?.cache_table_exists, "public.semantic_cache must exist");
    assert(schemaResult.rows[0]?.vector_extension_exists, "pgvector must be installed");

    testUserId = await createTemporaryUser();
  }, 30_000);

  beforeEach(() => {
    vi.clearAllMocks();

    mocks.validateInput.mockReturnValue({
      valid: true,
      normalizedUserInput: TEST_INPUT,
      errors: [],
    });
    mocks.validateDomain.mockResolvedValue({ decision: "in_domain" });
    mocks.validateOutput.mockImplementation(({ text }: { text: string }) => ({
      valid: true,
      normalizedText: text.trim(),
      errors: [],
    }));
    mocks.generateText
      .mockResolvedValueOnce({
        text: "Answer generated with evidence A.",
        model: "integration-test-text-model",
      })
      .mockResolvedValueOnce({
        text: "Answer generated with evidence B.",
        model: "integration-test-text-model",
      });
  });

  afterAll(async () => {
    try {
      if (testUserId) {
        // Cascades remove only this test user's semantic-cache entries.
        await adminPool.query("DELETE FROM users WHERE id = $1::bigint", [
          testUserId,
        ]);
      }
    } finally {
      await adminPool.end();
    }
  }, 30_000);

  it("reuses a response for unchanged evidence but misses the cache when RAG evidence changes", async () => {
    // Deterministic RAG outputs isolate the handoff from retrieved evidence
    // to the real prompt builder and real semantic-cache implementation.
    mocks.retrieveContext
      .mockResolvedValueOnce([evidenceA])
      .mockResolvedValueOnce([evidenceA])
      .mockResolvedValueOnce([evidenceB]);

    const input = {
      userId: testUserId!,
      type: "factual_qa" as const,
      input: TEST_INPUT,
      useRag: true,
    };

    const first = await runOrchestrator(input);
    expect(first.output).toBe("Answer generated with evidence A.");
    expect(mocks.generateText).toHaveBeenCalledTimes(1);
    console.log("PASS: first RAG-backed run generated a response");

    const second = await runOrchestrator(input);
    expect(second.output).toBe(first.output);
    expect(mocks.generateText).toHaveBeenCalledTimes(1);
    console.log("PASS: unchanged RAG evidence reused the cached response");

    const third = await runOrchestrator(input);
    expect(third.output).toBe("Answer generated with evidence B.");
    expect(mocks.generateText).toHaveBeenCalledTimes(2);
    console.log("PASS: changed RAG evidence produced a cache miss and new generation");

    expect(mocks.retrieveContext).toHaveBeenCalledTimes(3);

    const entries = await adminPool.query<{
      prompt: string;
      response: string;
      context_hash: string;
    }>(
      `
        SELECT prompt, response, context_hash
        FROM semantic_cache
        WHERE user_id = $1::bigint
          AND task_type = 'factual_qa'
        ORDER BY created_at ASC, id ASC
      `,
      [testUserId],
    );

    expect(entries.rows).toHaveLength(2);
    expect(entries.rows.map((row) => row.response)).toEqual([
      "Answer generated with evidence A.",
      "Answer generated with evidence B.",
    ]);
    expect(entries.rows[0]?.context_hash).not.toBe(
      entries.rows[1]?.context_hash,
    );
    console.log("PASS: both evidence contexts were stored separately");
  }, 180_000);
});
