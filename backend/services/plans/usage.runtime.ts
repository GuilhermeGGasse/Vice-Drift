
import { createUsageService } from "./usage.service.js";

import type {
  SettledAiUsageDetails,
  UsageReservation,
} from "./usage.repository.js";

const MODEL_PRICING = {
  inputPerMillionTokens: 0.4,
  cachedInputPerMillionTokens: 0.1,
  outputPerMillionTokens: 1.6,
} as const;

const SIMULATED_NET_MONTHLY_REVENUE_USD = 12;

const isSimulationEnabled =
  process.env.NODE_ENV === "development" &&
  process.env.AI_USAGE_ACCOUNTING_MODE === "simulated";

const usageService = isSimulationEnabled
  ? createUsageService({
    getNetMonthlyRevenueUsd: async () =>
      SIMULATED_NET_MONTHLY_REVENUE_USD,
  })
  : null;

export class AiUsageBudgetExceededError extends Error {
  readonly code = "AI_USAGE_BUDGET_EXCEEDED";

  constructor() {
    super("Monthly AI usage budget exceeded.");
    this.name = "AiUsageBudgetExceededError";
  }
}
export class AiUsageWindowLimitExceededError extends Error {
  readonly code = "AI_USAGE_WINDOW_LIMIT_EXCEEDED";

  constructor() {
    super("AI usage limit for the rolling six-hour window exceeded.");
    this.name = "AiUsageWindowLimitExceededError";
  }
}

interface ReserveOpenAiUsageInput {
  userId: string;
  inputText: string;
  maxOutputTokens: number;
  operationType: string;
  metadata?: Record<string, unknown>;
}

interface OpenAiTokenUsage {
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens?: number;
}

function estimateCostUsd(
  inputText: string,
  maxOutputTokens: number,
): number {
  if (
    !Number.isSafeInteger(maxOutputTokens) ||
    maxOutputTokens <= 0
  ) {
    throw new Error(
      "maxOutputTokens must be a positive integer.",
    );
  }

  // Conservative approximation; the API response supplies actual token usage.
  const estimatedInputTokens = Math.max(
    1,
    Math.ceil(inputText.length / 3),
  );

  const estimatedCost =
    (
      estimatedInputTokens *
      MODEL_PRICING.inputPerMillionTokens +
      maxOutputTokens *
      MODEL_PRICING.outputPerMillionTokens
    ) / 1_000_000;

  // Additional margin for uncertainty in the input-token estimate.
  return estimatedCost * 1.25;
}

export function calculateOpenAiActualCostUsd(
  usage: OpenAiTokenUsage,
): number {
  const { inputTokens, outputTokens } = usage;

  if (
    !Number.isSafeInteger(inputTokens) ||
    inputTokens < 0 ||
    !Number.isSafeInteger(outputTokens) ||
    outputTokens < 0
  ) {
    throw new Error("Invalid OpenAI token usage.");
  }

  const cachedInputTokens = Math.min(
    inputTokens,
    usage.cachedInputTokens ?? 0,
  );

  if (
    !Number.isSafeInteger(cachedInputTokens) ||
    cachedInputTokens < 0
  ) {
    throw new Error("Invalid cached input token count.");
  }

  const uncachedInputTokens =
    inputTokens - cachedInputTokens;

  return (
    uncachedInputTokens *
    MODEL_PRICING.inputPerMillionTokens +
    cachedInputTokens *
    MODEL_PRICING.cachedInputPerMillionTokens +
    outputTokens *
    MODEL_PRICING.outputPerMillionTokens
  ) / 1_000_000;
}

export async function reserveOpenAiUsage(
  input: ReserveOpenAiUsageInput,
): Promise<UsageReservation | null> {
  if (!usageService) {
    return null;
  }

  const result = await usageService.reserve({
    userId: input.userId,
    estimatedCostUsd: estimateCostUsd(
      input.inputText,
      input.maxOutputTokens,
    ),
    operationType: input.operationType,
    metadata: input.metadata,
  });

  if (result.status === "user_not_found") {
    throw new Error(
      "Cannot reserve AI usage for an unknown user.",
    );
  }

  if (result.status === "budget_exceeded") {
    throw new AiUsageBudgetExceededError();
  }

  if (result.status === "rolling_window_limit_exceeded") {
  throw new AiUsageWindowLimitExceededError();
}

  return result.reservation;
}

export async function settleOpenAiUsage(
  reservation: UsageReservation | null,
  usage: OpenAiTokenUsage,
  details: Omit<
    SettledAiUsageDetails,
    "inputTokens" | "outputTokens"
  > = {},
): Promise<void> {
  if (!reservation || !usageService) {
    return;
  }

  await usageService.settle(
    reservation,
    calculateOpenAiActualCostUsd(usage),
    {
      ...details,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      metadata: {
        ...details.metadata,
        cachedInputTokens: usage.cachedInputTokens ?? 0,
      },
    },
  );
}

export async function releaseOpenAiUsage(
  reservation: UsageReservation | null,
): Promise<void> {
  if (!reservation || !usageService) {
    return;
  }

  await usageService.release(reservation);
}

const EMBEDDING_MODEL = "text-embedding-3-small";
const EMBEDDING_INPUT_PER_MILLION_TOKENS = 0.02;

interface ReserveOpenAiEmbeddingUsageInput {
  userId: string;
  inputText: string;
  operationType: string;
  metadata?: Record<string, unknown>;
}

interface OpenAiEmbeddingTokenUsage {
  inputTokens: number;
}

function estimateEmbeddingCostUsd(inputText: string): number {
  // Conservative approximation; the API response supplies actual token usage.
  const estimatedInputTokens = Math.max(1, Math.ceil(inputText.length / 3));
  return (
    (estimatedInputTokens * EMBEDDING_INPUT_PER_MILLION_TOKENS) / 1_000_000
  ) * 1.25;
}

export function calculateOpenAiEmbeddingActualCostUsd(
  inputTokens: number,
): number {
  if (!Number.isSafeInteger(inputTokens) || inputTokens < 0) {
    throw new Error("Invalid OpenAI embedding token usage.");
  }

  return (inputTokens * EMBEDDING_INPUT_PER_MILLION_TOKENS) / 1_000_000;
}

export async function reserveOpenAiEmbeddingUsage(
  input: ReserveOpenAiEmbeddingUsageInput,
): Promise<UsageReservation | null> {
  if (!usageService) {
    return null;
  }

  const result = await usageService.reserve({
    userId: input.userId,
    estimatedCostUsd: estimateEmbeddingCostUsd(input.inputText),
    operationType: input.operationType,
    metadata: {
      ...input.metadata,
      model: EMBEDDING_MODEL,
    },
  });

  if (result.status === "user_not_found") {
    throw new Error("Cannot reserve AI usage for an unknown user.");
  }

  if (result.status === "budget_exceeded") {
    throw new AiUsageBudgetExceededError();
  }

  if (result.status === "rolling_window_limit_exceeded") {
    throw new AiUsageWindowLimitExceededError();
  }

  return result.reservation;
}

export async function settleOpenAiEmbeddingUsage(
  reservation: UsageReservation | null,
  usage: OpenAiEmbeddingTokenUsage,
  details: Omit<
    SettledAiUsageDetails,
    "inputTokens" | "outputTokens" | "countAsUserRequest"
  > = {},
): Promise<void> {
  if (!reservation || !usageService) {
    return;
  }

  await usageService.settle(
    reservation,
    calculateOpenAiEmbeddingActualCostUsd(usage.inputTokens),
    {
      ...details,
      inputTokens: usage.inputTokens,
      // An embedding is internal work, never a separate user request.
      countAsUserRequest: false,
      metadata: {
        ...details.metadata,
        model: EMBEDDING_MODEL,
      },
    },
  );
}