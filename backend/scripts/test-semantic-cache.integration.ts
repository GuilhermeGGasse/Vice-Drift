import { createHash, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { env } from "../src/config/env.js";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 1,
});

const DIMENSIONS = 1536;
const DISTANCE_THRESHOLD = 0.1;

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function makeContextHash(label: string): string {
  return createHash("sha256")
    .update(`${label}:${randomUUID()}`)
    .digest("hex");
}

function vectorWithAxis(axis: number): number[] {
  const vector = Array<number>(DIMENSIONS).fill(0);
  vector[axis] = 1;
  return vector;
}

function toVectorString(vector: number[]): string {
  assert(vector.length === DIMENSIONS, "embedding must have 1536 dimensions");
  return `[${vector.join(",")}]`;
}

async function insertTemporaryUser(
  client: import("pg").PoolClient,
  label: string,
): Promise<string> {
  const email = `semantic-cache-integration-${label}-${randomUUID()}@example.invalid`;
  const result = await client.query<{ id: string }>(
    `
      INSERT INTO users (email, password_hash, name)
      VALUES ($1, $2, $3)
      RETURNING id::text AS id
    `,
    [email, "integration-test-placeholder-not-for-authentication", label],
  );

  const id = result.rows[0]?.id;
  assert(id, `temporary user ${label} should be created`);
  return id;
}

async function insertCacheEntry(
  client: import("pg").PoolClient,
  input: {
    userId: string;
    projectId?: string | null;
    taskType: string;
    contextHash: string;
    prompt: string;
    response: string;
    embedding: number[];
  },
): Promise<void> {
  await client.query(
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
      VALUES ($1::bigint, $2::bigint, $3, $4, $5, $6, $7::vector, $8)
    `,
    [
      input.userId,
      input.projectId ?? null,
      input.taskType,
      input.contextHash,
      "integration-test-model",
      input.prompt,
      toVectorString(input.embedding),
      input.response,
    ],
  );
}

async function lookupCache(
  client: import("pg").PoolClient,
  input: {
    userId: string;
    projectId?: string | null;
    taskType: string;
    contextHash: string;
    embedding: number[];
    threshold?: number;
  },
): Promise<{ response: string; distance: number } | null> {
  const result = await client.query<{
    response: string;
    distance: number | string;
  }>(
    `
      SELECT response, embedding <=> $1::vector AS distance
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
      toVectorString(input.embedding),
      input.userId,
      input.projectId ?? null,
      input.taskType,
      input.contextHash,
      input.threshold ?? DISTANCE_THRESHOLD,
    ],
  );

  const row = result.rows[0];
  return row ? { response: row.response, distance: Number(row.distance) } : null;
}

async function main(): Promise<void> {
  const client = await pool.connect();
  let transactionStarted = false;

  try {
    const databaseResult = await client.query<{ database_name: string }>(
      "SELECT current_database() AS database_name",
    );
    const databaseName = databaseResult.rows[0]?.database_name;

    // Safety guard: this first version is intentionally limited to the
    // project's local/development database name discussed during setup.
    assert(
      databaseName === "vicedrift",
      `expected database "vicedrift", got ${JSON.stringify(databaseName)}; refusing to write test data`,
    );

    const schemaResult = await client.query<{
      table_exists: boolean;
      vector_extension_exists: boolean;
    }>(`
      SELECT
        to_regclass('public.semantic_cache') IS NOT NULL AS table_exists,
        EXISTS (
          SELECT 1 FROM pg_extension WHERE extname = 'vector'
        ) AS vector_extension_exists
    `);

    assert(schemaResult.rows[0]?.table_exists, "public.semantic_cache table must exist");
    assert(schemaResult.rows[0]?.vector_extension_exists, "pgvector extension must be installed");

    await client.query("BEGIN");
    transactionStarted = true;

    const userA = await insertTemporaryUser(client, "user-a");
    const userB = await insertTemporaryUser(client, "user-b");
    const queryEmbedding = vectorWithAxis(0);
    const orthogonalEmbedding = vectorWithAxis(1);
    const baseContextHash = makeContextHash("base-scope");

    await insertCacheEntry(client, {
      userId: userA,
      taskType: "factual_qa",
      contextHash: baseContextHash,
      prompt: "What regions are confirmed in GTA 6?",
      response: "Temporary integration-test response.",
      embedding: queryEmbedding,
    });

    // 1. Same user/task/context and identical vector should be a cache hit.
    const exactMatch = await lookupCache(client, {
      userId: userA,
      taskType: "factual_qa",
      contextHash: baseContextHash,
      embedding: queryEmbedding,
    });
    assert(exactMatch !== null, "same scope and same vector should match");
    assert(
      exactMatch.response === "Temporary integration-test response.",
      "lookup should return the stored response",
    );
    assert(exactMatch.distance === 0, "identical unit vectors should have cosine distance 0");
    console.log("PASS: exact vector match in the same scope");

    // 2. A different user must not see the first user's cache entry.
    const otherUserMatch = await lookupCache(client, {
      userId: userB,
      taskType: "factual_qa",
      contextHash: baseContextHash,
      embedding: queryEmbedding,
    });
    assert(otherUserMatch === null, "a different user must not see the cache entry");
    console.log("PASS: user isolation");

    // 3. A different task type must not see the entry.
    const otherTaskMatch = await lookupCache(client, {
      userId: userA,
      taskType: "research",
      contextHash: baseContextHash,
      embedding: queryEmbedding,
    });
    assert(otherTaskMatch === null, "a different task type must not see the cache entry");
    console.log("PASS: task-type isolation");

    // 4. A different context hash must not see the entry.
    const otherContextMatch = await lookupCache(client, {
      userId: userA,
      taskType: "factual_qa",
      contextHash: makeContextHash("different-context"),
      embedding: queryEmbedding,
    });
    assert(otherContextMatch === null, "a different context hash must not see the cache entry");
    console.log("PASS: context-hash isolation");

    // 5. Orthogonal unit vectors have cosine distance 1 and should miss at 0.1.
    const distanceContextHash = makeContextHash("distance-threshold");
    await insertCacheEntry(client, {
      userId: userA,
      taskType: "factual_qa",
      contextHash: distanceContextHash,
      prompt: "A separate distance-threshold test prompt",
      response: "This should not be returned for an orthogonal vector.",
      embedding: queryEmbedding,
    });

    const distantMatch = await lookupCache(client, {
      userId: userA,
      taskType: "factual_qa",
      contextHash: distanceContextHash,
      embedding: orthogonalEmbedding,
      threshold: DISTANCE_THRESHOLD,
    });
    assert(distantMatch === null, "a vector at cosine distance 1 must miss at threshold 0.1");
    console.log("PASS: distance threshold rejects a dissimilar vector");

    // 6. If a project exists, check that NULL project scope and a concrete
    // project scope do not match each other. No project rows are created/changed.
    const projectResult = await client.query<{
      project_id: string;
      user_id: string;
    }>(`
      SELECT id::text AS project_id, user_id::text AS user_id
      FROM projects
      WHERE user_id IS NOT NULL
      ORDER BY id
      LIMIT 1
    `);

    const existingProject = projectResult.rows[0];
    if (existingProject) {
      const projectContextHash = makeContextHash("project-scope");
      await insertCacheEntry(client, {
        userId: existingProject.user_id,
        projectId: existingProject.project_id,
        taskType: "factual_qa",
        contextHash: projectContextHash,
        prompt: "Project-scoped test prompt",
        response: "Temporary project-scoped response.",
        embedding: queryEmbedding,
      });

      const projectHit = await lookupCache(client, {
        userId: existingProject.user_id,
        projectId: existingProject.project_id,
        taskType: "factual_qa",
        contextHash: projectContextHash,
        embedding: queryEmbedding,
      });
      assert(projectHit !== null, "the matching project scope should return its entry");

      const nullProjectMiss = await lookupCache(client, {
        userId: existingProject.user_id,
        projectId: null,
        taskType: "factual_qa",
        contextHash: projectContextHash,
        embedding: queryEmbedding,
      });
      assert(nullProjectMiss === null, "a NULL project scope must not match a concrete project");
      console.log("PASS: project scope is distinct from NULL project scope");
    } else {
      console.log("SKIP: project-scope check (no project with an owner exists in this database)");
    }

    await client.query("ROLLBACK");
    transactionStarted = false;
    console.log("\nSemantic-cache integration checks completed successfully.");
    console.log("All temporary database changes were rolled back.");
  } finally {
    if (transactionStarted) {
      try {
        await client.query("ROLLBACK");
        console.log("Rolled back the integration-test transaction.");
      } catch (rollbackError) {
        console.error("Failed to roll back integration-test transaction:", rollbackError);
      }
    }

    client.release();
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error("Semantic-cache integration test failed:", error);
  process.exitCode = 1;
});
