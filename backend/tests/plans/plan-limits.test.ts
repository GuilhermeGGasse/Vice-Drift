import { describe, expect, it } from "vitest";
import {
  calculateMonthlyAiBudgetUsd,
  calculateRollingWindowLimitUsd,
  getPlanLimits,
  PLAN_LIMITS,
} from "../../services/plans/plan-limits";

describe("plan-limits", () => {
  it("allocates 20% of the gross reference price to the Starter AI budget", () => {
    expect(calculateMonthlyAiBudgetUsd("starter")).toBe(2.4);
  });

  it("allocates 20% of the gross reference price to the Pro AI budget", () => {
    expect(calculateMonthlyAiBudgetUsd("pro")).toBe(5.8);
  });

  it("assigns a zero AI budget to the Free plan", () => {
    expect(calculateMonthlyAiBudgetUsd("free")).toBe(0);
  });

    it("usa o orçamento mensal, não o limite da janela", () => {
    //expect(calculateMonthlyAiBudgetUsd("starter")).toBe(2.4);
    //expect(calculateMonthlyAiBudgetUsd("pro")).toBe(5.8);
    expect(calculateRollingWindowLimitUsd("pro")).toBe(0.05);
  });

  it("keeps plan prices and budget percentages consistent with the policy", () => {
    for (const plan of Object.values(PLAN_LIMITS)) {
      expect(plan.monthlyAiBudgetUsd).toBe(
        Number(
          (plan.referenceMonthlyPriceUsd * plan.aiBudgetPercentage).toFixed(4),
        ),
      );
    }
  });

  it("exposes the expected reference prices and budget percentages", () => {
    expect(getPlanLimits("starter")).toEqual({
      referenceMonthlyPriceUsd: 12,
      aiBudgetPercentage: 0.2,
      monthlyAiBudgetUsd: 2.4,
    });

    expect(getPlanLimits("pro")).toEqual({
      referenceMonthlyPriceUsd: 29,
      aiBudgetPercentage: 0.2,
      monthlyAiBudgetUsd: 5.8,
    });
  });

  it("rejects an unknown plan instead of silently applying another plan's policy", () => {
    expect(() => calculateMonthlyAiBudgetUsd("unknown")).toThrow(
      "Unsupported plan type: unknown",
    );
  });
});
