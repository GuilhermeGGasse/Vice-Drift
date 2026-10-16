import { describe, expect, it } from "vitest";
import {
  calculateMonthlyAiBudgetUsd,
  getPlanLimits,
} from "../../services/plans/plan-limits.js";

describe("plan-limits", () => {
  it("allocates 20% of the actual net revenue to the Basic AI budget", () => {
    expect(calculateMonthlyAiBudgetUsd("starter", 12)).toBe(2.4);
    expect(calculateMonthlyAiBudgetUsd("starter", 20)).toBe(4);
  });

  it("uses actual net revenue rather than the reference list price", () => {
    expect(getPlanLimits("starter").referenceMonthlyPriceUsd).toBe(12);
    expect(calculateMonthlyAiBudgetUsd("starter", 10)).toBe(2);
  });

  it("returns a zero budget when net revenue is zero", () => {
    expect(calculateMonthlyAiBudgetUsd("starter", 0)).toBe(0);
    expect(calculateMonthlyAiBudgetUsd("free", 0)).toBe(0);
  });

  it("rounds the budget to four decimal places", () => {
    expect(calculateMonthlyAiBudgetUsd("starter", 1.234567)).toBe(0.2469);
  });

  it.each([-1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    "rejects invalid net revenue: %s",
    (revenue) => {
      expect(() => calculateMonthlyAiBudgetUsd("starter", revenue)).toThrow(
        "Net monthly revenue must be a finite, non-negative number.",
      );
    },
  );

  it("rejects an unknown plan instead of silently applying another plan's policy", () => {
    expect(() => calculateMonthlyAiBudgetUsd("enterprise", 100)).toThrow(
      "Unsupported plan type: enterprise",
    );
  });
});
