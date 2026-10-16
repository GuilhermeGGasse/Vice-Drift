
import { Pool } from "pg";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { env } from "../../src/config/env.js";
import {
  getUserMonthlyUsage,
  releaseAiUsageReservation,
  reserveAiUsageBudget,
  settleAiUsageReservation,
} from "../../services/plans/usage.repository.js";

const enabled = process.env.USAGE_REPOSITORY_TESTS === "1";
const testUserId = process.env.USAGE_REPOSITORY_TEST_USER_ID;

const testPeriodStart = "2099-01-01";
const testPeriodNow = new Date("2099-01-15T12:00:00.000Z");

const WINDOW_LIMIT_USD = 0.02;
const WINDOW_HOURS = 6;

const testPool = new Pool({
  connectionString: env.DATABASE_URL,
});

const rollingWindowDescribe = enabled ? describe : describe.skip;

rollingWindowDescribe("usage.repository (rolling six-hour limit)", () => {
  beforeAll(async () => {
    if (
      !testUserId ||
      !/^\d+$/.test(testUserId) ||
      /^0+$/.test(testUserId)
    ) {
      throw new Error(
        "Set USAGE_REPOSITORY_TEST_USER_ID to a positive ID for a dedicated test user.",
      );
    }

    const databaseUrl = new URL(env.DATABASE_URL);
    const localHosts = new Set(["localhost", "127.0.0.1", "::1"]);

    if (!localHosts.has(databaseUrl.hostname)) {
      throw new Error(
        "Rolling-window integration tests are allowed only against local PostgreSQL.",
      );
    }

    const userResult = await testPool.query(
      "SELECT id FROM users WHERE id = $1::bigint LIMIT 1",
      [testUserId],
    );

    if (!userResult.rows[0]) {
      throw new Error(
        `Test user ${testUserId} was not found. Create a dedicated local test user first.`,
      );
    }

    await cleanTestPeriod();
  });

  beforeEach(async () => {
    await cleanTestPeriod();
  });

  afterAll(async () => {
    try {
      if (testUserId) {
        await cleanTestPeriod();
      }
    } finally {
      await testPool.end();
    }
  });

  async function cleanTestPeriod(): Promise<void> {
    if (!testUserId) return;

    await testPool.query(
      `DELETE FROM user_ai_usage_events
       WHERE user_id = $1::bigint AND period_start = $2::date`,
      [testUserId, testPeriodStart],
    );

    await testPool.query(
      `DELETE FROM user_ai_usage_monthly
       WHERE user_id = $1::bigint AND period_start = $2::date`,
      [testUserId, testPeriodStart],
    );
  }

  async function reserve(
    estimatedCostUsd: number,
    now = testPeriodNow,
  ) {
    return reserveAiUsageBudget({
      userId: testUserId!,
      estimatedCostUsd,
      monthlyBudgetUsd: 10,
      operationType: "rolling_window_test",
      metadata: { source: "usage.rolling-window.test.ts" },
      now,
    });
  }

  it("accepts a reservation within the six-hour limit", async () => {
    const result = await reserve(0.01);

    expect(result.status).toBe("reserved");

    const snapshot = await getUserMonthlyUsage(
      testUserId!,
      testPeriodNow,
    );

    expect(snapshot?.reservedCostUsd).toBeCloseTo(0.01, 8);
  });

  it("rejects a reservation that would exceed the six-hour limit", async () => {
    const first = await reserve(0.015);

    expect(first.status).toBe("reserved");

    const second = await reserve(0.01);

    expect(second.status).toBe("rolling_window_limit_exceeded");

    const snapshot = await getUserMonthlyUsage(
      testUserId!,
      testPeriodNow,
    );

    expect(snapshot?.reservedCostUsd).toBeCloseTo(0.015, 8);
  });

  it("includes pending reservations in the rolling limit", async () => {
    const first = await reserve(0.012);

    expect(first.status).toBe("reserved");

    const second = await reserve(0.009);

    expect(second.status).toBe("rolling_window_limit_exceeded");
  });

  it("stops counting a reservation after it is released", async () => {
    const first = await reserve(0.015);

    expect(first.status).toBe("reserved");

    if (first.status !== "reserved") return;

    await releaseAiUsageReservation(first.reservation);

    const second = await reserve(0.015);

    expect(second.status).toBe("reserved");
  });

  it("counts actual settled cost instead of the original estimate", async () => {
    const first = await reserve(0.01);

    expect(first.status).toBe("reserved");

    if (first.status !== "reserved") return;

    await settleAiUsageReservation(first.reservation, 0.018);

    const second = await reserve(0.003);

    expect(second.status).toBe("rolling_window_limit_exceeded");
  });

  it("stops counting costs once they fall outside the six-hour window", async () => {
    const first = await reserve(0.015, testPeriodNow);

    expect(first.status).toBe("reserved");

    const afterWindow = new Date(
      testPeriodNow.getTime() + (WINDOW_HOURS + 1) * 60 * 60 * 1000,
    );

    const second = await reserve(0.015, afterWindow);

    expect(second.status).toBe("reserved");
  });

  it("serializes concurrent reservations at the rolling limit", async () => {
    const results = await Promise.all([
      reserve(0.015),
      reserve(0.015),
    ]);

    expect(
      results.filter((result) => result.status === "reserved"),
    ).toHaveLength(1);

    expect(
      results.filter(
        (result) => result.status === "rolling_window_limit_exceeded",
      ),
    ).toHaveLength(1);

    const snapshot = await getUserMonthlyUsage(
      testUserId!,
      testPeriodNow,
    );

    expect(snapshot?.reservedCostUsd).toBeCloseTo(0.015, 8);
  });
});
