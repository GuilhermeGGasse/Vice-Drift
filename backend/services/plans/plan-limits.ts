
/**
 * Internal financial policy for AI usage by subscription plan.
 *
 * The AI budget is calculated from the user's actual net monthly revenue,
 * not from the reference plan price below. Reference prices are informational
 * and must not be used as a substitute for billing data.
 */

export interface PlanLimitConfig {
  /** Reference list price in USD; informational only. */
  readonly referenceMonthlyPriceUsd: number;
  /** Share of actual net monthly revenue allocated to AI usage (0 to 1). */
  readonly aiBudgetPercentage: number;
}

export const PLAN_LIMITS = {
  free: {
    referenceMonthlyPriceUsd: 0,
    aiBudgetPercentage: 0.2,
  },
  starter: {
    referenceMonthlyPriceUsd: 12,
    aiBudgetPercentage: 0.2,
  },
  pro: {
    referenceMonthlyPriceUsd: 29,
    aiBudgetPercentage: 0.2,
  },
} as const satisfies Record<string, PlanLimitConfig>;

export type PlanType = keyof typeof PLAN_LIMITS;

/**
 * Returns the internal limits for a plan.
 * Unknown plan names throw instead of silently receiving another plan's limits.
 */
export function getPlanLimits(planType: string): PlanLimitConfig {
  if (!Object.prototype.hasOwnProperty.call(PLAN_LIMITS, planType)) {
    throw new Error(`Unsupported plan type: ${planType}`);
  }

  return PLAN_LIMITS[planType as PlanType];
}

/**
 * Calculates the monthly AI budget in USD using actual net revenue received
 * for this user during the billing period.
 *
 * Keep costs and budgets in USD consistently. The result is rounded to four
 * decimal places so small token costs are not rounded away to whole cents.
 * A free user with zero net revenue receives a zero budget under this policy.
 */
export function calculateMonthlyAiBudgetUsd(
  planType: string,
  netMonthlyRevenueUsd: number,
): number {
  if (!Number.isFinite(netMonthlyRevenueUsd) || netMonthlyRevenueUsd < 0) {
    throw new Error("Net monthly revenue must be a finite, non-negative number.");
  }

  const planLimits = getPlanLimits(planType);
  const budget = netMonthlyRevenueUsd * planLimits.aiBudgetPercentage;

  return Math.round((budget + Number.EPSILON) * 10_000) / 10_000;
}
