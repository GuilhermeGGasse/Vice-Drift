import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { env } from "../../src/config/env.js";
import {
  getUserMonthlyUsage,
  releaseAiUsageReservation,
  reserveAiUsageBudget,
  settleAiUsageReservation,
  type UsageReservation,
} from "../../services/plans/usage.repository.js";

/**
 * PostgreSQL integration tests for usage.repository.ts.
 *
 * These tests are opt-in because they write to PostgreSQL. Enable them only
 * against a local development database and a dedicated disposable test user:
 *   USAGE_REPOSITORY_TESTS=1
 *   USAGE_REPOSITORY_TEST_USER_ID=<id of the dedicated test user>
 *
 * The tests use January 2099 as an isolated usage period, remove only that
 * user's rows for that period, and restore the user's legacy counters.
 */
const enabled = process.env.USAGE_REPOSITORY_TESTS === "1";
const testUserId = process.env.USAGE_REPOSITORY_TEST_USER_ID;
const testPeriodNow = new Date("2099-01-15T12:00:00.000Z");
const testPeriodStart = "2099-01-01";

const testPool = new Pool({ connectionString: env.DATABASE_URL });

type TestUserSnapshot = {
  monthly_requests_count: number;
  last_reset_date: Date;
  updated_at: Date;
};

let originalUserState: TestUserSnapshot | null = null;

const repositoryDescribe = enabled ? describe : describe.skip;

repositoryDescribe("usage.repository (PostgreSQL integration)", () => {
  beforeAll(async () => {
    if (!testUserId || !/^\d+$/.test(testUserId) || /^0+$/.test(testUserId)) {
      throw new Error(
        "Set USAGE_REPOSITORY_TEST_USER_ID to a positive ID for a dedicated test user.",
      );
    }

    const databaseUrl = new URL(env.DATABASE_URL);
    const localHosts = new Set(["localhost", "127.0.0.1", "::1"]);
    if (!localHosts.has(databaseUrl.hostname)) {
      throw new Error(
        "Repository integration tests are allowed only against a local PostgreSQL host.",
      );
    }

    const userResult = await testPool.query<TestUserSnapshot>(
      `
        SELECT monthly_requests_count, last_reset_date, updated_at
        FROM users
        WHERE id = $1::bigint
        LIMIT 1
      `,
      [testUserId],
    );

    const user = userResult.rows[0];
    if (!user) {
      throw new Error(
        `Test user ${testUserId} was not found. Create a dedicated local test user first.`,
      );
    }

    originalUserState = {
      monthly_requests_count: Number(user.monthly_requests_count),
      last_reset_date: new Date(user.last_reset_date),
      updated_at: new Date(user.updated_at),
    };

    await cleanTestPeriod();
  });

  beforeEach(async () => {
    await cleanTestPeriod();
  });

  afterAll(async () => {
    try {
      if (testUserId && originalUserState) {
        await cleanTestPeriod();
        await testPool.query(
          `
            UPDATE users
            SET monthly_requests_count = $2,
                last_reset_date = $3,
                updated_at = $4
            WHERE id = $1::bigint
          `,
          [
            testUserId,
            originalUserState.monthly_requests_count,
            originalUserState.last_reset_date,
            originalUserState.updated_at,
          ],
        );
      }
    } finally {
      await testPool.end();
    }
  });

  async function cleanTestPeriod(): Promise<void> {
    if (!testUserId) return;

    await testPool.query(
      `DELETE FROM user_ai_usage_events WHERE user_id = $1::bigint AND period_start = $2::date`,
      [testUserId, testPeriodStart],
    );
    await testPool.query(
      `DELETE FROM user_ai_usage_monthly WHERE user_id = $1::bigint AND period_start = $2::date`,
      [testUserId, testPeriodStart],
    );

    if (originalUserState) {
      await testPool.query(
        `
          UPDATE users
          SET monthly_requests_count = $2,
              last_reset_date = $3,
              updated_at = $4
          WHERE id = $1::bigint
        `,
        [
          testUserId,
          originalUserState.monthly_requests_count,
          originalUserState.last_reset_date,
          originalUserState.updated_at,
        ],
      );
    }
  }

  async function reserve(
    estimatedCostUsd: number,
    monthlyBudgetUsd = 1,
    operationType = "repository_test",
  ) {
    const result = await reserveAiUsageBudget({
      userId: testUserId!,
      estimatedCostUsd,
      monthlyBudgetUsd,
      operationType,
      metadata: { source: "usage.repository.test.ts" },
      now: testPeriodNow,
    });

    return result.status === "reserved" ? result.reservation : null;
  }

  it("returns the user's current-period snapshot with zero usage before the first reservation", async () => {
    const snapshot = await getUserMonthlyUsage(testUserId!, testPeriodNow);

    expect(snapshot).not.toBeNull();
    expect(snapshot).toMatchObject({
      userId: testUserId,
      periodStart: testPeriodStart,
      monthlyRequestsCount: 0,
      monthlyBudgetUsd: 0,
      actualCostUsd: 0,
      reservedCostUsd: 0,
    });
  });

  it("creates a pending reservation and increases reserved cost atomically", async () => {
    const reservation = await reserve(0.01, 1, "chat");

    expect(reservation).not.toBeNull();
    expect(reservation).toMatchObject({
      userId: testUserId,
      periodStart: testPeriodStart,
      reservedCostUsd: 0.01,
    });

    const snapshot = await getUserMonthlyUsage(testUserId!, testPeriodNow);
    expect(snapshot?.monthlyBudgetUsd).toBe(1);
    expect(snapshot?.reservedCostUsd).toBeCloseTo(0.01, 8);

    const event = await testPool.query(
      `SELECT status, operation_type FROM user_ai_usage_events WHERE id = $1::uuid`,
      [reservation!.reservationId],
    );
    expect(event.rows[0]).toEqual({ status: "pending", operation_type: "chat" });
  });

  it("rejects a reservation that would exceed the monthly budget", async () => {
    const first = await reserve(0.012, 0.015);
    expect(first).not.toBeNull();

    const second = await reserve(0.005, 0.015);
    expect(second).toBeNull();

    const snapshot = await getUserMonthlyUsage(testUserId!, testPeriodNow);
    expect(snapshot?.reservedCostUsd).toBeCloseTo(0.012, 8);
  });

  it("settles a reservation and records actual cost, model, and token counts", async () => {
    const reservation = await reserve(0.01, 1, "idea_generation");
    expect(reservation).not.toBeNull();

    await settleAiUsageReservation(reservation!, 0.008, {
      modelName: "test-model",
      inputTokens: 120,
      outputTokens: 45,
      countAsUserRequest: true,
      metadata: { testSettled: true },
    });

    const snapshot = await getUserMonthlyUsage(testUserId!, testPeriodNow);
    expect(snapshot?.actualCostUsd).toBeCloseTo(0.008, 8);
    expect(snapshot?.reservedCostUsd).toBe(0);
    expect(snapshot?.monthlyRequestsCount).toBe(1);

    const event = await testPool.query(
      `
        SELECT status, actual_cost_usd, model_name, input_tokens, output_tokens, metadata
        FROM user_ai_usage_events
        WHERE id = $1::uuid
      `,
      [reservation!.reservationId],
    );
    expect(event.rows[0]).toMatchObject({
      status: "settled",
      actual_cost_usd: "0.00800000",
      model_name: "test-model",
      input_tokens: 120,
      output_tokens: 45,
      metadata: { source: "usage.repository.test.ts", testSettled: true },
    });
  });

  it("counts a user request only once when multiple internal AI operations are settled", async () => {
    const domainReservation = await reserve(0.002, 1, "domain_validation");
    const generationReservation = await reserve(0.002, 1, "text_generation");
    const firstEmbeddingReservation = await reserve(0.001, 1, "rag_embedding");
    const secondEmbeddingReservation = await reserve(0.001, 1, "rag_embedding");

    expect(domainReservation).not.toBeNull();
    expect(generationReservation).not.toBeNull();
    expect(firstEmbeddingReservation).not.toBeNull();
    expect(secondEmbeddingReservation).not.toBeNull();

    // Domain validation represents the user request. The other operations
    // are internal work performed to fulfill that same request.
    await settleAiUsageReservation(domainReservation!, 0.002, {
      modelName: "test-model",
      countAsUserRequest: true,
    });
    await settleAiUsageReservation(generationReservation!, 0.002, {
      modelName: "test-model",
      countAsUserRequest: false,
    });
    await settleAiUsageReservation(firstEmbeddingReservation!, 0.001, {
      modelName: "text-embedding-3-small",
      inputTokens: 25,
      countAsUserRequest: false,
    });
    await settleAiUsageReservation(secondEmbeddingReservation!, 0.001, {
      modelName: "text-embedding-3-small",
      inputTokens: 30,
      countAsUserRequest: false,
    });

    const snapshot = await getUserMonthlyUsage(testUserId!, testPeriodNow);
    expect(snapshot?.actualCostUsd).toBeCloseTo(0.006, 8);
    expect(snapshot?.reservedCostUsd).toBe(0);
    expect(snapshot?.monthlyRequestsCount).toBe(1);

    const legacyUserResult = await testPool.query<{
      monthly_requests_count: number | string;
      last_reset_date: Date | string;
    }>(
      `SELECT monthly_requests_count, last_reset_date FROM users WHERE id = $1::bigint`,
      [testUserId],
    );

    const legacyUser = legacyUserResult.rows[0];
    expect(legacyUser).toBeDefined();

    const originalResetDate = originalUserState!.last_reset_date
      .toISOString()
      .slice(0, 10);
    const expectedLegacyRequestCount =
      originalResetDate < testPeriodStart
        ? 1
        : originalUserState!.monthly_requests_count + 1;

    expect(Number(legacyUser.monthly_requests_count)).toBe(
      expectedLegacyRequestCount,
    );

    const settledEvents = await testPool.query<{ operation_type: string }>(
      `
        SELECT operation_type
        FROM user_ai_usage_events
        WHERE user_id = $1::bigint
          AND period_start = $2::date
          AND status = 'settled'
        ORDER BY operation_type
      `,
      [testUserId, testPeriodStart],
    );

    expect(settledEvents.rows.map((row) => row.operation_type).sort()).toEqual([
      "domain_validation",
      "rag_embedding",
      "rag_embedding",
      "text_generation",
    ]);
  });

  it("makes an identical settlement idempotent and rejects a different second cost", async () => {
    const reservation = await reserve(0.005, 1);
    expect(reservation).not.toBeNull();

    await settleAiUsageReservation(reservation!, 0.004, {
      countAsUserRequest: true,
    });
    await settleAiUsageReservation(reservation!, 0.004, {
      countAsUserRequest: true,
    });
    await expect(settleAiUsageReservation(reservation!, 0.0045)).rejects.toThrow(
      "AI usage reservation was already settled with a different cost.",
    );

    const snapshot = await getUserMonthlyUsage(testUserId!, testPeriodNow);
    expect(snapshot?.actualCostUsd).toBeCloseTo(0.004, 8);
    expect(snapshot?.monthlyRequestsCount).toBe(1);
  });

  it("releases a pending reservation and treats repeated release as a no-op", async () => {
    const reservation = await reserve(0.005, 1);
    expect(reservation).not.toBeNull();

    await releaseAiUsageReservation(reservation!);
    await releaseAiUsageReservation(reservation!);

    const snapshot = await getUserMonthlyUsage(testUserId!, testPeriodNow);
    expect(snapshot?.reservedCostUsd).toBe(0);
    expect(snapshot?.actualCostUsd).toBe(0);

    const event = await testPool.query(
      `SELECT status FROM user_ai_usage_events WHERE id = $1::uuid`,
      [reservation!.reservationId],
    );
    expect(event.rows[0]?.status).toBe("released");
  });

  it("does not allow a released reservation to be settled", async () => {
    const reservation = await reserve(0.005, 1);
    expect(reservation).not.toBeNull();

    await releaseAiUsageReservation(reservation!);
    await expect(settleAiUsageReservation(reservation!, 0.004)).rejects.toThrow(
      "A released AI usage reservation cannot be settled.",
    );
  });

  it("does not allow a settled reservation to be released", async () => {
    const reservation = await reserve(0.005, 1);
    expect(reservation).not.toBeNull();

    await settleAiUsageReservation(reservation!, 0.004);
    await expect(releaseAiUsageReservation(reservation!)).rejects.toThrow(
      "A settled AI usage reservation cannot be released.",
    );
  });

  it("serializes concurrent reservations so they cannot jointly exceed the budget", async () => {
    const results = await Promise.all([reserve(0.006, 0.01), reserve(0.006, 0.01)]);

    expect(results.filter(Boolean)).toHaveLength(1);
    expect(results.filter((result) => result === null)).toHaveLength(1);

    const snapshot = await getUserMonthlyUsage(testUserId!, testPeriodNow);
    expect(snapshot?.reservedCostUsd).toBeCloseTo(0.006, 8);
  });

  it("records actual cost above the estimate and blocks later reservations when the budget is exhausted", async () => {
    const reservation = await reserve(0.005, 0.01);
    expect(reservation).not.toBeNull();

    // The provider call has already happened by settlement time, so this layer
    // records the actual cost and prevents additional reservations afterward.
    await settleAiUsageReservation(reservation!, 0.012);

    const snapshot = await getUserMonthlyUsage(testUserId!, testPeriodNow);
    expect(snapshot?.actualCostUsd).toBeCloseTo(0.012, 8);
    expect(await reserve(0.001, 0.01)).toBeNull();
  });

  it("returns null for a user ID that does not exist", async () => {
    const missingUserId = "9223372036854770000";

    await expect(getUserMonthlyUsage(missingUserId, testPeriodNow)).resolves.toBeNull();
    await expect(
      reserveAiUsageBudget({
        userId: missingUserId,
        estimatedCostUsd: 0.001,
        monthlyBudgetUsd: 1,
        operationType: "repository_test",
        now: testPeriodNow,
      }),
    ).resolves.toMatchObject({ status: "user_not_found" });
  });
});
