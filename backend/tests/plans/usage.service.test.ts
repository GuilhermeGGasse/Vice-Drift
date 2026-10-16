import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getUserMonthlyUsage,
  releaseAiUsageReservation,
  reserveAiUsageBudget,
  settleAiUsageReservation,
  type UsageReservation,
  type UserMonthlyUsageSnapshot,
} from "../../services/plans/usage.repository.js";
import { createUsageService } from "../../services/plans/usage.service.js";

vi.mock("../../services/plans/usage.repository.js", () => ({
  getUserMonthlyUsage: vi.fn(),
  releaseAiUsageReservation: vi.fn(),
  reserveAiUsageBudget: vi.fn(),
  settleAiUsageReservation: vi.fn(),
}));

const fixedNow = new Date("2026-10-11T12:00:00.000Z");

const snapshot: UserMonthlyUsageSnapshot = {
  userId: "42",
  planType: "starter",
  periodStart: "2026-10-01",
  monthlyRequestsCount: 3,
  monthlyBudgetUsd: 0,
  actualCostUsd: 0.25,
  reservedCostUsd: 0.15,
  lastResetDate: fixedNow,
};

const reservation: UsageReservation = {
  reservationId: "00000000-0000-4000-8000-000000000001",
  userId: "42",
  periodStart: "2026-10-01",
  reservedCostUsd: 0.5,
};

function createService(netRevenueUsd = 12) {
  const getNetMonthlyRevenueUsd = vi.fn(async () => netRevenueUsd);
  const service = createUsageService({
    getNetMonthlyRevenueUsd,
    now: () => fixedNow,
  });

  return { service, getNetMonthlyRevenueUsd };
}

describe("usage.service", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("calculates the summary from simulated net revenue and existing usage", async () => {
    vi.mocked(getUserMonthlyUsage).mockResolvedValue(snapshot);
    const { service, getNetMonthlyRevenueUsd } = createService(12);

    const result = await service.getSummary("42");

    expect(result).toMatchObject({
      userId: "42",
      monthlyBudgetUsd: 2.4,
      actualCostUsd: 0.25,
      reservedCostUsd: 0.15,
      remainingBudgetUsd: 2,
    });
    expect(getNetMonthlyRevenueUsd).toHaveBeenCalledWith({
      userId: "42",
      planType: "starter",
      periodStart: "2026-10-01",
    });
    expect(getUserMonthlyUsage).toHaveBeenCalledWith("42", fixedNow);
  });

  it("returns null and does not query revenue when the user does not exist", async () => {
    vi.mocked(getUserMonthlyUsage).mockResolvedValue(null);
    const { service, getNetMonthlyRevenueUsd } = createService();

    await expect(service.getSummary("999")).resolves.toBeNull();
    expect(getNetMonthlyRevenueUsd).not.toHaveBeenCalled();
  });

  it("reserves budget using the simulated revenue-derived monthly budget", async () => {
    vi.mocked(getUserMonthlyUsage).mockResolvedValue(snapshot);
    vi.mocked(reserveAiUsageBudget).mockResolvedValue({
      status: "reserved",
      reservation,
    });
    const { service } = createService(12);

    const result = await service.reserve({
      userId: "42",
      estimatedCostUsd: 0.5,
      operationType: "chat",
      metadata: { testRun: true },
    });

    expect(result).toEqual({
      status: "reserved",
      reservation,
      monthlyBudgetUsd: 2.4,
    });
    expect(reserveAiUsageBudget).toHaveBeenCalledWith({
      userId: "42",
      estimatedCostUsd: 0.5,
      monthlyBudgetUsd: 2.4,
      operationType: "chat",
      metadata: { testRun: true },
      now: fixedNow,
    });
  });

  it("does not reserve when the estimated cost exceeds the remaining budget", async () => {
    vi.mocked(getUserMonthlyUsage).mockResolvedValue({
      ...snapshot,
      actualCostUsd: 2.1,
      reservedCostUsd: 0.2,
    });
    const { service } = createService(12);

    const result = await service.reserve({
      userId: "42",
      estimatedCostUsd: 0.3,
      operationType: "chat",
    });

    expect(result).toEqual({
      status: "budget_exceeded",
      monthlyBudgetUsd: 2.4,
      estimatedCostUsd: 0.3,
    });
    expect(reserveAiUsageBudget).not.toHaveBeenCalled();
  });

  it("reports budget exceeded if the repository rejects a reservation after a concurrent change", async () => {
    vi.mocked(getUserMonthlyUsage).mockResolvedValue(snapshot);
    vi.mocked(reserveAiUsageBudget).mockResolvedValue({
      status: "monthly_budget_exceeded",
    });
    const { service } = createService(12);

    const result = await service.reserve({
      userId: "42",
      estimatedCostUsd: 0.5,
      operationType: "idea_generation",
    });

    expect(result).toEqual({
      status: "budget_exceeded",
      monthlyBudgetUsd: 2.4,
      estimatedCostUsd: 0.5,
    });
  });

  it("reports user not found without querying revenue", async () => {
    vi.mocked(getUserMonthlyUsage).mockResolvedValue(null);
    const { service, getNetMonthlyRevenueUsd } = createService();

    await expect(
      service.reserve({
        userId: "999",
        estimatedCostUsd: 0.1,
        operationType: "chat",
      }),
    ).resolves.toEqual({ status: "user_not_found" });
    expect(getNetMonthlyRevenueUsd).not.toHaveBeenCalled();
  });

  it.each([0, -0.1, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects invalid estimated costs (%s)",
    async (estimatedCostUsd) => {
      vi.mocked(getUserMonthlyUsage).mockResolvedValue(snapshot);
      const { service } = createService(12);

      await expect(
        service.reserve({
          userId: "42",
          estimatedCostUsd,
          operationType: "chat",
        }),
      ).rejects.toThrow("estimatedCostUsd must be a finite, positive number.");
      expect(reserveAiUsageBudget).not.toHaveBeenCalled();
    },
  );

  it("delegates settlement to the repository", async () => {
    const { service } = createService();
    vi.mocked(settleAiUsageReservation).mockResolvedValue(undefined);

    await service.settle(reservation, 0.37, {
      modelName: "test-model",
      inputTokens: 120,
      outputTokens: 45,
    });

    expect(settleAiUsageReservation).toHaveBeenCalledWith(reservation, 0.37, {
      modelName: "test-model",
      inputTokens: 120,
      outputTokens: 45,
    });
  });

  it("delegates reservation release to the repository", async () => {
    const { service } = createService();
    vi.mocked(releaseAiUsageReservation).mockResolvedValue(undefined);

    await service.release(reservation);

    expect(releaseAiUsageReservation).toHaveBeenCalledWith(reservation);
  });

  it("requires a revenue provider instead of guessing revenue from the plan price", () => {
    expect(
      () =>
        createUsageService({
          getNetMonthlyRevenueUsd: undefined as never,
        }),
    ).toThrow("A trusted net monthly revenue provider is required.");
  });
});
