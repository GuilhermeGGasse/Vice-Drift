import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { env } from "../../src/config/env.js";
import { generateEmbedding } from "../../services/ingestion/embedding.js";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 2,
});

const RUN_ID = randomUUID();
const TEST_EMAIL = `embedding-threshold-${RUN_ID}@example.invalid`;
const THRESHOLD = 0.10;

let testUserId: string | undefined;

const prompts = [
  {
    key: "original",
    text: "Which regions of GTA 6 have been officially confirmed?",
  },
  {
    key: "equivalent_rewording",
    text: "What areas of the GTA VI map has Rockstar officially confirmed?",
  },
  {
    key: "different_certainty",
    text: "Which regions in GTA 6 are only rumored and have not been officially confirmed?",
  },
  {
    key: "different_topic",
    text: "What is the official release date of GTA 6?",
  },
] as const;

function cosineDistance(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) {
    throw new Error("Embeddings must have the same non-zero dimension.");
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i += 1) {
    dot += a[i]! * b[i]!;
    normA += a[i]! * a[i]!;
    normB += b[i]! * b[i]!;
  }

  if (normA === 0 || normB === 0) {
    throw new Error("Cannot compare a zero-vector embedding.");
  }

  return 1 - dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

describe("live semantic-cache threshold calibration (real OpenAI embeddings)", () => {
  beforeAll(async () => {
    const dbResult = await pool.query<{ database_name: string }>(
      "SELECT current_database() AS database_name",
    );
    const databaseName = dbResult.rows[0]?.database_name;

    if (databaseName !== "vicedrift") {
      throw new Error(
        `Expected database "vicedrift", got ${JSON.stringify(databaseName)}; refusing to create test user.`,
      );
    }

    const result = await pool.query<{ id: string }>(
      `
        INSERT INTO users (email, password_hash, name)
        VALUES ($1, $2, $3)
        RETURNING id::text AS id
      `,
      [
        TEST_EMAIL,
        "integration-test-placeholder-not-for-authentication",
        "Embedding threshold calibration test",
      ],
    );

    testUserId = result.rows[0]?.id;
    if (!testUserId) {
      throw new Error("Could not create temporary calibration user.");
    }
  }, 30_000);

  afterAll(async () => {
    try {
      if (testUserId) {
        await pool.query("DELETE FROM users WHERE id = $1::bigint", [
          testUserId,
        ]);
      }
    } finally {
      await pool.end();
    }
  }, 30_000);

  it("reports cosine distances for equivalent and non-equivalent questions", async () => {
    const embeddings = new Map<string, number[]>();

    for (const prompt of prompts) {
      const embedding = await generateEmbedding(prompt.text, {
        userId: testUserId!,
        operationType: "semantic_cache_threshold_calibration",
        metadata: {
          testRunId: RUN_ID,
          promptKey: prompt.key,
        },
      });

      embeddings.set(prompt.key, embedding);
      console.log(`PASS: generated real embedding for ${prompt.key}`);
    }

    const original = embeddings.get("original");
    expect(original).toBeDefined();

    for (const prompt of prompts.slice(1)) {
      const candidate = embeddings.get(prompt.key);
      expect(candidate).toBeDefined();

      const distance = cosineDistance(original!, candidate!);
      const withinThreshold = distance <= THRESHOLD;

      console.log(
        `DISTANCE ${prompt.key}: ${distance.toFixed(6)} | threshold=${THRESHOLD.toFixed(2)} | ${withinThreshold ? "MATCH WOULD BE ALLOWED" : "CACHE MISS EXPECTED"}`,
      );
    }

    console.log(
      "NOTE: this is a calibration test; distances are reported rather than asserting that semantic equivalence always matches.",
    );
  }, 180_000);
});
