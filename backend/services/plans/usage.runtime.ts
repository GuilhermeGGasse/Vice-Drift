import { createUsageService } from "./usage.service.js";

import type {
  SettledAiUsageDetails,
  UsageReservation,
} from "./usage.repository.js";

// A contabilização é obrigatória por padrão (fail-closed).
// Só pode ser desligada explicitamente, e nunca em produção.
const accountingDisabled =
  process.env.AI_USAGE_ACCOUNTING_MODE === "disabled";

if (accountingDisabled && process.env.NODE_ENV === "production") {
  throw new Error(
    "AI usage accounting cannot be disabled in production.",
  );
}

const usageService = accountingDisabled
  ? null
  : createUsageService();

// ---------------------------------------------------------------------------
// Preços por modelo (USD por milhão de tokens)
// ---------------------------------------------------------------------------

const MODEL_PRICING = {
  "gpt-4.1-mini": {
    inputPerMillionTokens: 0.4,
    cachedInputPerMillionTokens: 0.1,
    outputPerMillionTokens: 1.6,
  },
} as const;

type PricedModel = keyof typeof MODEL_PRICING;

function getModelPricing(modelName: string) {
  // A OpenAI costuma devolver snapshots (ex.: "gpt-4.1-mini-2025-04-14").
  // Prefixos mais longos primeiro, para "gpt-4.1-mini" não cair em "gpt-4.1".
  const key = (Object.keys(MODEL_PRICING) as PricedModel[])
    .sort((a, b) => b.length - a.length)
    .find(
      (candidate) =>
        modelName === candidate || modelName.startsWith(`${candidate}-`),
    );

  if (!key) {
    throw new Error(`No pricing configured for model: ${modelName}`);
  }

  return MODEL_PRICING[key];
}

// ---------------------------------------------------------------------------
// Erros
// ---------------------------------------------------------------------------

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

export class AiUsagePlanRequiredError extends Error {
  readonly code = "AI_USAGE_PLAN_REQUIRED";

  constructor() {
    super("An active subscription is required to use AI features.");
    this.name = "AiUsagePlanRequiredError";
  }
}

// ---------------------------------------------------------------------------
// Geração de texto
// ---------------------------------------------------------------------------

interface ReserveOpenAiUsageInput {
  userId: string;
  inputText: string;
  maxOutputTokens: number;
  /** Modelo que será chamado; precisa ter preço cadastrado em MODEL_PRICING. */
  model: string;
  operationType: string;
  metadata?: Record<string, unknown>;
}

interface OpenAiTokenUsage {
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens?: number;
}

type SettleOpenAiUsageDetails = Omit<
  SettledAiUsageDetails,
  "inputTokens" | "outputTokens" | "modelName"
> & {
  /** Modelo informado pela resposta da OpenAI; usado para precificar. */
  modelName: string;
};

function estimateCostUsd(
  inputText: string,
  maxOutputTokens: number,
  model: string,
): number {
  if (
    !Number.isSafeInteger(maxOutputTokens) ||
    maxOutputTokens <= 0
  ) {
    throw new Error(
      "maxOutputTokens must be a positive integer.",
    );
  }

  const pricing = getModelPricing(model);

  // Conservative approximation; the API response supplies actual token usage.
  const estimatedInputTokens = Math.max(
    1,
    Math.ceil(inputText.length / 3),
  );

  const estimatedCost =
    (
      estimatedInputTokens * pricing.inputPerMillionTokens +
      maxOutputTokens * pricing.outputPerMillionTokens
    ) / 1_000_000;

  // Additional margin for uncertainty in the input-token estimate.
  return estimatedCost * 1.25;
}

export function calculateOpenAiActualCostUsd(
  usage: OpenAiTokenUsage,
  modelName: string,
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

  const pricing = getModelPricing(modelName);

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

  const uncachedInputTokens = inputTokens - cachedInputTokens;

  return (
    uncachedInputTokens * pricing.inputPerMillionTokens +
    cachedInputTokens * pricing.cachedInputPerMillionTokens +
    outputTokens * pricing.outputPerMillionTokens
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
      input.model,
    ),
    operationType: input.operationType,
    metadata: {
      ...input.metadata,
      model: input.model,
    },
  });

  if (result.status === "user_not_found") {
    throw new Error(
      "Cannot reserve AI usage for an unknown user.",
    );
  }

  if (result.status === "budget_exceeded") {
    if (result.monthlyBudgetUsd <= 0) {
      throw new AiUsagePlanRequiredError();
    }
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
  details: SettleOpenAiUsageDetails,
): Promise<void> {
  if (!reservation || !usageService) {
    return;
  }

  await usageService.settle(
    reservation,
    calculateOpenAiActualCostUsd(usage, details.modelName),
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

/**
 * Liquida pela estimativa as reservas pendentes além do prazo (órfãs).
 * O prazo precisa ser maior que o timeout das chamadas à OpenAI.
 * Retorna quantas reservas foram tratadas.
 */
export async function reapStaleOpenAiUsage(
  olderThanMinutes = 20,
): Promise<number> {
  if (!usageService) {
    return 0;
  }

  return usageService.reapStale(olderThanMinutes);
}

// ---------------------------------------------------------------------------
// Embeddings
// ---------------------------------------------------------------------------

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
    if (result.monthlyBudgetUsd <= 0) {
      throw new AiUsagePlanRequiredError();
    }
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