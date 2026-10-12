import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { env } from "../../src/config/env.js";
import * as generationService from "../../orchestrate/generation/generation.service.js";
import { runOrchestrator } from "../../orchestrate/orchestrator/orchestrator.service.js";

const adminPool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 2,
});

const RUN_ID = randomUUID();
const TEST_EMAIL = `orchestrator-live-${RUN_ID}@example.invalid`;
const TEST_INPUT =
  "What regions are officially confirmed in GTA 6? Distinguish confirmed information from speculation, and say when something is not confirmed.";

let testUserId: string | undefined;

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`Orchestrator live integration setup failed: ${message}`);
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
      "Orchestrator live integration test",
    ],
  );

  const id = result.rows[0]?.id;
  assert(id, "temporary test user should be created");
  return id;
}

describe("orchestrator live integration (real OpenAI + PostgreSQL/pgvector)", () => {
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

  afterAll(async () => {
    try {
      if (testUserId) {
        // Foreign-key cascades clean up only this uniquely created test user's records.
        await adminPool.query("DELETE FROM users WHERE id = $1::bigint", [
          testUserId,
        ]);
      }
    } finally {
      await adminPool.end();
    }
  }, 30_000);

  it("generates once, persists the response, then reuses it without another text generation", async () => {
    // Spy without mocking: the original generation service still calls the real provider.
    const generationSpy = vi.spyOn(generationService, "generateText");

    const input = {
      userId: testUserId!,
      type: "factual_qa" as const,
      input: TEST_INPUT,
      useRag: false,
    };

    const firstResult = await runOrchestrator(input);

    expect(firstResult.output.trim().length).toBeGreaterThan(0);
    expect(generationSpy).toHaveBeenCalled();
    const generationCallsAfterFirstRun = generationSpy.mock.calls.length;
    expect(generationCallsAfterFirstRun).toBeGreaterThan(0);
    console.log("PASS: first orchestrator run generated a real response");

    const cacheCount = await adminPool.query<{ count: string }>(
      `
        SELECT COUNT(*)::text AS count
        FROM semantic_cache
        WHERE user_id = $1::bigint
          AND task_type = 'factual_qa'
      `,
      [testUserId],
    );
    expect(Number(cacheCount.rows[0]?.count ?? "0")).toBeGreaterThan(0);
    console.log("PASS: first response was persisted in PostgreSQL/pgvector");

    const secondResult = await runOrchestrator(input);

    expect(secondResult.output).toBe(firstResult.output);
    expect(secondResult.metadata?.model).toBe(firstResult.metadata?.model);
    expect(generationSpy).toHaveBeenCalledTimes(generationCallsAfterFirstRun);
    console.log("PASS: second orchestrator run reused the cached response without another text generation");
  }, 180_000);
});
