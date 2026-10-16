import { calculateMonthlyAiBudgetUsd } from "./plan-limits.js";
import {
  getUserMonthlyUsage,
  releaseAiUsageReservation,
  reserveAiUsageBudget,
  settleAiUsageReservation,
  type SettledAiUsageDetails,
  type UsageReservation,
  type UserMonthlyUsageSnapshot,
} from "./usage.repository.js";

export interface NetMonthlyRevenueContext {
  userId: string;
  planType: string;
  periodStart: string;
}

/**
 * Supplies trusted billing data for the user's current usage month.
 * Implement this with the billing/subscription source; never accept revenue
 * supplied by the frontend or by an untrusted request body.
 */
export type NetMonthlyRevenueProvider = (
  context: NetMonthlyRevenueContext,
) => Promise<number>;

export interface CreateUsageServiceOptions {
  getNetMonthlyRevenueUsd: NetMonthlyRevenueProvider;
  /** Injectable clock for deterministic tests. Defaults to the system clock. */
  now?: () => Date;
}

export interface UserAiUsageSummary extends UserMonthlyUsageSnapshot {
  /** Budget derived from trusted net revenue and the user's current plan. */
  monthlyBudgetUsd: number;
  /** Budget remaining after completed usage and in-flight reservations. */
  remainingBudgetUsd: number;
}

export type ReserveAiUsageResult =
  | {
    status: "reserved";
    reservation: UsageReservation;
    monthlyBudgetUsd: number;
  }
  | {
    status: "budget_exceeded";
    monthlyBudgetUsd: number;
    estimatedCostUsd: number;
  }
  | {
    status: "rolling_window_limit_exceeded";
    windowLimitUsd: number;
    estimatedCostUsd: number;
  }
  | { status: "user_not_found" };

export interface ReserveAiUsageInput {
  userId: string;
  estimatedCostUsd: number;
  operationType: string;
  metadata?: Record<string, unknown>;
}

/**
 * Creates the application-level service for AI budget accounting.
 *
 * The revenue provider is required deliberately: until billing integration is
 * connected, the service must not guess that a plan's list price equals the
 * net revenue actually received.
 */
export function createUsageService(options: CreateUsageServiceOptions) {
  if (typeof options.getNetMonthlyRevenueUsd !== "function") {
    throw new Error("A trusted net monthly revenue provider is required.");
  }

  const getNow = options.now ?? (() => new Date());

  async function calculateBudget(
    snapshot: UserMonthlyUsageSnapshot,
  ): Promise<number> {
    const netMonthlyRevenueUsd = await options.getNetMonthlyRevenueUsd({
      userId: snapshot.userId,
      planType: snapshot.planType,
      periodStart: snapshot.periodStart,
    });

    return calculateMonthlyAiBudgetUsd(
      snapshot.planType,
      netMonthlyRevenueUsd,
    );
  }

  return {
    /**
     * Returns the user's usage and calculated budget for the current UTC month.
     * Returns null if the user does not exist.
     */
    async getSummary(userId: string): Promise<UserAiUsageSummary | null> {
      const snapshot = await getUserMonthlyUsage(userId, getNow());
      if (!snapshot) return null;

      const monthlyBudgetUsd = await calculateBudget(snapshot);
      const remainingBudgetUsd = Math.max(
        0,
        monthlyBudgetUsd - snapshot.actualCostUsd - snapshot.reservedCostUsd,
      );

      return {
        ...snapshot,
        monthlyBudgetUsd,
        remainingBudgetUsd,
      };
    },

    /**
     * Calculates the budget from trusted billing data and atomically reserves
     * the estimated cost before the caller starts the AI operation.
     */
    async reserve(input: ReserveAiUsageInput): Promise<ReserveAiUsageResult> {
      const now = getNow();
      const snapshot = await getUserMonthlyUsage(input.userId, now);
      if (!snapshot) return { status: "user_not_found" };

      const monthlyBudgetUsd = await calculateBudget(snapshot);
      const remainingBudgetUsd = Math.max(
        0,
        monthlyBudgetUsd - snapshot.actualCostUsd - snapshot.reservedCostUsd,
      );

      if (
        !Number.isFinite(input.estimatedCostUsd) ||
        input.estimatedCostUsd <= 0
      ) {
        throw new Error("estimatedCostUsd must be a finite, positive number.");
      }

      if (input.estimatedCostUsd > remainingBudgetUsd) {
        return {
          status: "budget_exceeded",
          monthlyBudgetUsd,
          estimatedCostUsd: input.estimatedCostUsd,
        };
      }

      const reservation = await reserveAiUsageBudget({
        userId: input.userId,
        estimatedCostUsd: input.estimatedCostUsd,
        monthlyBudgetUsd,
        operationType: input.operationType,
        metadata: input.metadata,
        now,
      });

      if (reservation.status === "user_not_found") {
        return { status: "user_not_found" };
      }

      if (reservation.status === "monthly_budget_exceeded") {
        return {
          status: "budget_exceeded",
          monthlyBudgetUsd,
          estimatedCostUsd: input.estimatedCostUsd,
        };
      }

      if (reservation.status === "rolling_window_limit_exceeded") {
        return {
          status: "rolling_window_limit_exceeded",
          windowLimitUsd: 0.02,
          estimatedCostUsd: input.estimatedCostUsd,
        };
      }

      return {
        status: "reserved",
        reservation: reservation.reservation,
        monthlyBudgetUsd,
      };
    },

    /** Record provider-reported cost after the AI operation completes. */
    async settle(
      reservation: UsageReservation,
      actualCostUsd: number,
      details: SettledAiUsageDetails = {},
    ): Promise<void> {
      await settleAiUsageReservation(reservation, actualCostUsd, details);
    },

    /** Release a reservation if the AI operation fails before billable usage. */
    async release(reservation: UsageReservation): Promise<void> {
      await releaseAiUsageReservation(reservation);
    },
  };
}
