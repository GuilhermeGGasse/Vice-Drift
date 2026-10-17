import {
  calculateMonthlyAiBudgetUsd,
  calculateRollingWindowLimitUsd,
} from "./plan-limits.js";
import {
  getUserMonthlyUsage,
  releaseAiUsageReservation,
  reserveAiUsageBudget,
  settleAiUsageReservation,
  type SettledAiUsageDetails,
  type UsageReservation,
  type UserMonthlyUsageSnapshot,
  reapStaleAiUsageReservations
} from "./usage.repository.js";

export interface CreateUsageServiceOptions {
  /** Injectable clock for deterministic tests. Defaults to the system clock. */
  now?: () => Date;
}

export interface UserAiUsageSummary extends UserMonthlyUsageSnapshot {
  /** Monthly budget defined by the user's subscription plan. */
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
 * The monthly AI budget is determined by the user's plan configuration.
 * Revenue data is not required to calculate the budget.
 */
export function createUsageService(options: CreateUsageServiceOptions = {}) {
  const getNow = options.now ?? (() => new Date());

  function calculateBudget(snapshot: UserMonthlyUsageSnapshot): number {
    return calculateMonthlyAiBudgetUsd(snapshot.planType);
  }

  return {
    /**
     * Returns the user's usage and budget for the current UTC month.
     * Returns null if the user does not exist.
     */
    async getSummary(userId: string): Promise<UserAiUsageSummary | null> {
      const snapshot = await getUserMonthlyUsage(userId, getNow());
      if (!snapshot) return null;

      const monthlyBudgetUsd = calculateBudget(snapshot);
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
     * Calculates the plan's budget and atomically reserves the estimated cost
     * before the caller starts the AI operation.
     */
    async reserve(input: ReserveAiUsageInput): Promise<ReserveAiUsageResult> {
      const now = getNow();
      const snapshot = await getUserMonthlyUsage(input.userId, now);
      if (!snapshot) return { status: "user_not_found" };

      const monthlyBudgetUsd = calculateBudget(snapshot);
      const windowLimitUsd = calculateRollingWindowLimitUsd(snapshot.planType);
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
        rollingWindowLimitUsd: windowLimitUsd,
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
          //windowLimitUsd: 0.02,
          windowLimitUsd,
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

    /** Liquida pela estimativa reservas pendentes além do prazo. */
    async reapStale(olderThanMinutes: number): Promise<number> {
      return reapStaleAiUsageReservations(olderThanMinutes);
    },
  };
}