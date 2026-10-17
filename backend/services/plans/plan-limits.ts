/**
 * Internal financial policy for AI usage by subscription plan.
 *
 * The monthly AI budget is 20% of the plan's gross reference price.
 * Stripe fees, taxes, and other expenses are not deducted before
 * calculating this budget.
 */

export interface PlanLimitConfig {
  /** Gross monthly reference price in USD. */
  readonly referenceMonthlyPriceUsd: number;
  /** Share of gross reference price allocated to AI usage (0 to 1). */
  readonly aiBudgetPercentage: number;
  /** Monthly AI budget in USD. */
  readonly monthlyAiBudgetUsd: number;

  readonly rollingWindowLimitUsd: number;
}

export const PLAN_LIMITS = {
  free: {
    referenceMonthlyPriceUsd: 0,
    aiBudgetPercentage: 0.2,
    monthlyAiBudgetUsd: 0,
    rollingWindowLimitUsd: 0
  },
  starter: {
    referenceMonthlyPriceUsd: 12,
    aiBudgetPercentage: 0.2,
    monthlyAiBudgetUsd: 2.4,
    rollingWindowLimitUsd: 0.02
  },
  pro: {
    referenceMonthlyPriceUsd: 29,
    aiBudgetPercentage: 0.2,
    monthlyAiBudgetUsd: 5.8,
    rollingWindowLimitUsd: 0.05
  },
} as const satisfies Record<string, PlanLimitConfig>;

export function calculateRollingWindowLimitUsd(planType: string): number {
  return getPlanLimits(planType).rollingWindowLimitUsd;
}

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
 * Returns the monthly AI budget in USD based on the plan's gross reference price.
 */
export function calculateMonthlyAiBudgetUsd(planType: string): number {
  return getPlanLimits(planType).rollingWindowLimitUsd;
}