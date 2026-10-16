import { randomUUID } from "node:crypto";
//import { Pool } from "pg";
import { Pool, type PoolClient } from "pg";

import { env } from "../../src/config/env.js";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

/**
 * Persistence layer for monthly AI usage and individual usage events.
 *
 * Run this SQL in PostgreSQL before using the repository. If the monthly table
 * was created from an earlier version of this file, the ALTER statement adds
 * the new budget_usd column without deleting existing usage data.
 *
 * CREATE TABLE IF NOT EXISTS user_ai_usage_monthly (
 *   user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 *   period_start DATE NOT NULL,
 *   budget_usd NUMERIC(14, 8) NOT NULL DEFAULT 0 CHECK (budget_usd >= 0),
 *   request_count INTEGER NOT NULL DEFAULT 0 CHECK (request_count >= 0),
 *   actual_cost_usd NUMERIC(14, 8) NOT NULL DEFAULT 0
 *     CHECK (actual_cost_usd >= 0),
 *   reserved_cost_usd NUMERIC(14, 8) NOT NULL DEFAULT 0
 *     CHECK (reserved_cost_usd >= 0),
 *   updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 *   PRIMARY KEY (user_id, period_start)
 * );
 *
 * ALTER TABLE user_ai_usage_monthly
 *   ADD COLUMN IF NOT EXISTS budget_usd NUMERIC(14, 8) NOT NULL DEFAULT 0;
 *
 * CREATE TABLE IF NOT EXISTS user_ai_usage_events (
 *   id UUID PRIMARY KEY,
 *   user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 *   period_start DATE NOT NULL,
 *   operation_type TEXT NOT NULL,
 *   status TEXT NOT NULL CHECK (status IN ('pending', 'settled', 'released')),
 *   reserved_cost_usd NUMERIC(14, 8) NOT NULL CHECK (reserved_cost_usd >= 0),
 *   actual_cost_usd NUMERIC(14, 8) NULL
 *     CHECK (actual_cost_usd IS NULL OR actual_cost_usd >= 0),
 *   model_name TEXT NULL,
 *   input_tokens INTEGER NULL CHECK (input_tokens IS NULL OR input_tokens >= 0),
 *   output_tokens INTEGER NULL CHECK (output_tokens IS NULL OR output_tokens >= 0),
 *   metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
 *   created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 *   settled_at TIMESTAMPTZ NULL,
 *   released_at TIMESTAMPTZ NULL
 * );
 *
 * CREATE INDEX IF NOT EXISTS idx_user_ai_usage_events_user_period
 *   ON user_ai_usage_events (user_id, period_start);
 * CREATE INDEX IF NOT EXISTS idx_user_ai_usage_events_pending
 *   ON user_ai_usage_events (user_id, period_start, status)
 *   WHERE status = 'pending';
 *
 * Periods use UTC calendar months. Billing/financial data is deliberately not
 * inferred here: usage.service.ts must obtain the actual net revenue for the
 * period and calculate the budget with plan-limits.ts.
 */

export interface UserMonthlyUsageSnapshot {
  userId: string;
  planType: string;
  periodStart: string;
  monthlyRequestsCount: number;
  monthlyBudgetUsd: number;
  actualCostUsd: number;
  reservedCostUsd: number;
  lastResetDate: Date;
}

export interface UsageReservation {
  reservationId: string;
  userId: string;
  periodStart: string;
  reservedCostUsd: number;
}
//alteração para controle por bloco de 6 horas
export type ReserveAiUsageBudgetResult =
  | { status: "reserved"; reservation: UsageReservation }
  | { status: "monthly_budget_exceeded" }
  | { status: "rolling_window_limit_exceeded" }
  | { status: "user_not_found" };

export interface ReserveAiUsageBudgetInput {
  userId: string;
  estimatedCostUsd: number;
  monthlyBudgetUsd: number;
  operationType: string;
  metadata?: Record<string, unknown>;
  now?: Date;
}

export interface SettledAiUsageDetails {
  modelName?: string;
  inputTokens?: number;
  outputTokens?: number;
  /** True only when this operation represents the user's request itself. */
  countAsUserRequest?: boolean;
  metadata?: Record<string, unknown>;
}

interface UsageRow {
  id: string | number;
  plan_type: string;
  monthly_requests_count: number | string;
  last_reset_date: Date | string;
  request_count: number | string | null;
  budget_usd: number | string | null;
  actual_cost_usd: number | string | null;
  reserved_cost_usd: number | string | null;
}

interface ReservationEventRow {
  id: string;
  user_id: string | number;
  period_start: Date | string;
  status: "pending" | "settled" | "released";
  reserved_cost_usd: number | string;
  actual_cost_usd: number | string | null;
}

function assertUserId(userId: string): void {
  if (!/^\d+$/.test(userId) || /^0+$/.test(userId)) {
    throw new Error("userId must be a positive integer string.");
  }
}

function getUtcMonthStart(date = new Date()): string {
  if (Number.isNaN(date.getTime())) {
    throw new Error("Invalid date supplied for AI usage period.");
  }

  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}-01`;
}

function assertNonNegativeFinite(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${name} must be a finite, non-negative number.`);
  }
}

function assertOptionalTokenCount(value: number | undefined, name: string): void {
  if (
    value !== undefined &&
    (!Number.isSafeInteger(value) || value < 0)
  ) {
    throw new Error(`${name} must be a non-negative integer when provided.`);
  }
}

function toDateOnly(value: Date | string): string {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new Error("Database returned an invalid date for AI usage.");
    }
    return value.toISOString().slice(0, 10);
  }

  const dateOnly = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOnly)) {
    throw new Error("Database returned an invalid date for AI usage.");
  }
  return dateOnly;
}

function toDate(value: Date | string): Date {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error("Database returned an invalid date for AI usage.");
  }
  return date;
}

/**
 * Reads the user's plan and usage for the current UTC calendar month.
 * Returns null when the user does not exist.
 */
export async function getUserMonthlyUsage(
  userId: string,
  now = new Date(),
): Promise<UserMonthlyUsageSnapshot | null> {
  assertUserId(userId);
  const periodStart = getUtcMonthStart(now);

  const result = await pool.query<UsageRow>(
    `
      SELECT
        u.id,
        u.plan_type,
        u.monthly_requests_count,
        u.last_reset_date,
        usage.request_count,
        usage.budget_usd,
        usage.actual_cost_usd,
        usage.reserved_cost_usd
      FROM users AS u
      LEFT JOIN user_ai_usage_monthly AS usage
        ON usage.user_id = u.id
       AND usage.period_start = $2::date
      WHERE u.id = $1::bigint
      LIMIT 1
    `,
    [userId, periodStart],
  );

  const row = result.rows[0];
  if (!row) return null;

  return {
    userId: String(row.id),
    planType: row.plan_type,
    periodStart,
    monthlyRequestsCount: Number(row.request_count ?? 0),
    monthlyBudgetUsd: Number(row.budget_usd ?? 0),
    actualCostUsd: Number(row.actual_cost_usd ?? 0),
    reservedCostUsd: Number(row.reserved_cost_usd ?? 0),
    lastResetDate: toDate(row.last_reset_date),
  };
}

/**
 * Reserves an estimated cost and creates a pending event in one transaction.
 * Returns null if the user is missing or the budget would be exceeded.
 * The reservation ID makes settlement/release idempotent and auditable.
 */
//alterações para o controle de 6 horas de uso
const ROLLING_AI_USAGE_WINDOW_LIMIT_USD = 0.02;
const ROLLING_AI_USAGE_WINDOW_HOURS = 6;

async function getRollingWindowUsageUsd(
  client: PoolClient,
  userId: string,
  now: Date,
): Promise<number> {
  const result = await client.query<{ used_cost_usd: string }>(
    `
      SELECT COALESCE(
        SUM(
          CASE
            WHEN status = 'settled' THEN actual_cost_usd
            WHEN status = 'pending' THEN reserved_cost_usd
            ELSE 0
          END
        ),
        0
      )::text AS used_cost_usd
      FROM user_ai_usage_events
      WHERE user_id = $1::bigint
        AND created_at > $2::timestamptz
        AND created_at <= $3::timestamptz
        AND status IN ('pending', 'settled')
    `,
    [
      userId,
      new Date(now.getTime() - ROLLING_AI_USAGE_WINDOW_HOURS * 60 * 60 * 1000),
      now,
    ],
  );

  return Number(result.rows[0]?.used_cost_usd ?? "0");
}

export async function reserveAiUsageBudget(
  input: ReserveAiUsageBudgetInput,
): Promise<ReserveAiUsageBudgetResult> {
  assertUserId(input.userId);
  assertNonNegativeFinite(input.estimatedCostUsd, "estimatedCostUsd");
  assertNonNegativeFinite(input.monthlyBudgetUsd, "monthlyBudgetUsd");

  const operationType = input.operationType.trim();
  if (!operationType || operationType.length > 100) {
    throw new Error("operationType must contain between 1 and 100 characters.");
  }

  // All billable AI operations must provide a positive, conservative estimate.
  if (
    input.estimatedCostUsd <= 0 ||
    input.monthlyBudgetUsd <= 0 ||
    input.estimatedCostUsd > input.monthlyBudgetUsd
  ) {
    //return null;
    return { status: "monthly_budget_exceeded" };
  }

  const periodStart = getUtcMonthStart(input.now ?? new Date());
  const reservationId = randomUUID();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Serialize reservations per user, including across monthly boundaries.

    //alterações para o controle de 6 horas de uso
    await client.query(
      `
    SELECT id
    FROM users
    WHERE id = $1::bigint
    FOR UPDATE
  `,
      [input.userId],
    );
    //

    // Upsert first to lock/create the monthly row and persist the latest budget.
    // The row lock serializes concurrent reservations for the same user/month.
    const monthlyRow = await client.query<{ user_id: string | number }>(
      `
        INSERT INTO user_ai_usage_monthly (
          user_id,
          period_start,
          budget_usd
        )
        SELECT u.id, $2::date, $3::numeric
        FROM users AS u
        WHERE u.id = $1::bigint
        ON CONFLICT (user_id, period_start)
        DO UPDATE SET
          budget_usd = EXCLUDED.budget_usd,
          updated_at = NOW()
        RETURNING user_id
      `,
      [input.userId, periodStart, input.monthlyBudgetUsd],
    );

    if (!monthlyRow.rows.length) {
      await client.query("ROLLBACK");
      return { status: "user_not_found" };
    }

    //alterações para o controle de 6 horas de uso
    const windowNow = input.now ?? new Date();

    const rollingWindowUsageUsd = await getRollingWindowUsageUsd(
      client,
      input.userId,
      windowNow,
    );

    if (
      rollingWindowUsageUsd + input.estimatedCostUsd >
      ROLLING_AI_USAGE_WINDOW_LIMIT_USD
    ) {
      await client.query("COMMIT");
      return { status: "rolling_window_limit_exceeded" };
    }
    //

    // This conditional update is the authoritative budget check.
    const reservationResult = await client.query<{ user_id: string | number }>(
      `
        UPDATE user_ai_usage_monthly
        SET
          reserved_cost_usd = reserved_cost_usd + $3::numeric,
          updated_at = NOW()
        WHERE user_id = $1::bigint
          AND period_start = $2::date
          AND actual_cost_usd + reserved_cost_usd + $3::numeric <= budget_usd
        RETURNING user_id
      `,
      [input.userId, periodStart, input.estimatedCostUsd],
    );

    if (!reservationResult.rows.length) {
      await client.query("COMMIT");
      return { status: "monthly_budget_exceeded" };
    }

    await client.query(
      `
        INSERT INTO user_ai_usage_events (
  id,
  user_id,
  period_start,
  operation_type,
  status,
  reserved_cost_usd,
  metadata,
  created_at
)
VALUES (
  $1::uuid,
  $2::bigint,
  $3::date,
  $4,
  'pending',
  $5::numeric,
  $6::jsonb,
  $7::timestamptz
)
      `,
      [
        reservationId,
        input.userId,
        periodStart,
        operationType,
        input.estimatedCostUsd,
        JSON.stringify(input.metadata ?? {}),

        windowNow,
      ],
    );

    await client.query("COMMIT");

    return {
      status: "reserved",
      reservation: {
        reservationId,
        userId: input.userId,
        periodStart,
        reservedCostUsd: input.estimatedCostUsd,
      },
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Settles a pending reservation using the actual provider-reported cost.
 * Repeating an identical settlement is a no-op; a different second settlement
 * or settlement after release is rejected to prevent duplicate accounting.
 */
export async function settleAiUsageReservation(
  reservation: UsageReservation,
  actualCostUsd: number,
  details: SettledAiUsageDetails = {},
): Promise<void> {
  assertUserId(reservation.userId);
  assertNonNegativeFinite(actualCostUsd, "actualCostUsd");
  assertOptionalTokenCount(details.inputTokens, "inputTokens");
  assertOptionalTokenCount(details.outputTokens, "outputTokens");

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const eventResult = await client.query<ReservationEventRow>(
      `
        SELECT id, user_id, period_start, status, reserved_cost_usd, actual_cost_usd
        FROM user_ai_usage_events
        WHERE id = $1::uuid
        FOR UPDATE
      `,
      [reservation.reservationId],
    );

    const event = eventResult.rows[0];
    if (!event) {
      throw new Error("AI usage reservation was not found during settlement.");
    }

    if (
      String(event.user_id) !== reservation.userId ||
      toDateOnly(event.period_start) !== reservation.periodStart
    ) {
      throw new Error("AI usage reservation does not match the supplied user and period.");
    }

    if (event.status === "settled") {
      const previousCost = Number(event.actual_cost_usd);
      if (Math.abs(previousCost - actualCostUsd) > 0.00000001) {
        throw new Error("AI usage reservation was already settled with a different cost.");
      }
      await client.query("COMMIT");
      return;
    }

    if (event.status !== "pending") {
      throw new Error("A released AI usage reservation cannot be settled.");
    }

    const reservedCostUsd = Number(event.reserved_cost_usd);
    const countAsUserRequest = details.countAsUserRequest === true;
    const usageResult = await client.query(
      `
        UPDATE user_ai_usage_monthly
        SET
          reserved_cost_usd = GREATEST(reserved_cost_usd - $3::numeric, 0),
          actual_cost_usd = actual_cost_usd + $4::numeric,
          request_count = request_count + CASE WHEN $5::boolean THEN 1 ELSE 0 END,
          updated_at = NOW()
        WHERE user_id = $1::bigint AND period_start = $2::date
        RETURNING user_id
      `,
      [
        reservation.userId,
        reservation.periodStart,
        reservedCostUsd,
        actualCostUsd,
        countAsUserRequest,
      ],
    );

    if ((usageResult.rowCount ?? 0) !== 1) {
      throw new Error("Monthly AI usage row was not found during settlement.");
    }

    await client.query(
      `
        UPDATE user_ai_usage_events
        SET
          status = 'settled',
          actual_cost_usd = $2::numeric,
          model_name = COALESCE($3, model_name),
          input_tokens = COALESCE($4, input_tokens),
          output_tokens = COALESCE($5, output_tokens),
          metadata = metadata || $6::jsonb,
          settled_at = NOW()
        WHERE id = $1::uuid
      `,
      [
        reservation.reservationId,
        actualCostUsd,
        details.modelName ?? null,
        details.inputTokens ?? null,
        details.outputTokens ?? null,
        JSON.stringify(details.metadata ?? {}),
      ],
    );

    // Legacy request counters advance only for the operation designated as the
    // user's request, not for internal model calls used to fulfill that request.
    if (countAsUserRequest) {
      const userResult = await client.query(
        `
          UPDATE users
          SET
            monthly_requests_count = CASE
              WHEN last_reset_date < $2::date THEN 1
              ELSE monthly_requests_count + 1
            END,
            last_reset_date = CASE
              WHEN last_reset_date < $2::date THEN $2::date
              ELSE last_reset_date
            END,
            updated_at = NOW()
          WHERE id = $1::bigint
          RETURNING id
        `,
        [reservation.userId, reservation.periodStart],
      );

      if ((userResult.rowCount ?? 0) !== 1) {
        throw new Error("User was not found during AI usage settlement.");
      }
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Releases a reservation if the operation failed before billable usage was
 * produced. Repeated releases are harmless; settled reservations cannot release.
 */
export async function releaseAiUsageReservation(
  reservation: UsageReservation,
): Promise<void> {
  assertUserId(reservation.userId);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const eventResult = await client.query<ReservationEventRow>(
      `
        SELECT id, user_id, period_start, status, reserved_cost_usd, actual_cost_usd
        FROM user_ai_usage_events
        WHERE id = $1::uuid
        FOR UPDATE
      `,
      [reservation.reservationId],
    );

    const event = eventResult.rows[0];
    if (!event) {
      throw new Error("AI usage reservation was not found during release.");
    }

    if (
      String(event.user_id) !== reservation.userId ||
      toDateOnly(event.period_start) !== reservation.periodStart
    ) {
      throw new Error("AI usage reservation does not match the supplied user and period.");
    }

    if (event.status === "released") {
      await client.query("COMMIT");
      return;
    }

    if (event.status !== "pending") {
      throw new Error("A settled AI usage reservation cannot be released.");
    }

    const reservedCostUsd = Number(event.reserved_cost_usd);
    const usageResult = await client.query(
      `
        UPDATE user_ai_usage_monthly
        SET
          reserved_cost_usd = GREATEST(reserved_cost_usd - $3::numeric, 0),
          updated_at = NOW()
        WHERE user_id = $1::bigint AND period_start = $2::date
        RETURNING user_id
      `,
      [reservation.userId, reservation.periodStart, reservedCostUsd],
    );

    if ((usageResult.rowCount ?? 0) !== 1) {
      throw new Error("Monthly AI usage row was not found during release.");
    }

    await client.query(
      `
        UPDATE user_ai_usage_events
        SET status = 'released', released_at = NOW()
        WHERE id = $1::uuid
      `,
      [reservation.reservationId],
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
