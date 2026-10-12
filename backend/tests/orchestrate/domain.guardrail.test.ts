
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const mocks = vi.hoisted(() => ({
  responsesCreate: vi.fn(),
  reserveOpenAiUsage: vi.fn(),
  settleOpenAiUsage: vi.fn(),
  releaseOpenAiUsage: vi.fn(),
}));

vi.mock("openai", () => ({
  default: class OpenAI {
    responses = {
      create: mocks.responsesCreate,
    };

    constructor(..._args: unknown[]) {}
  },
}));

vi.mock("../../src/config/env.js", () => ({
  env: {
    OPENAI_API_KEY: "test-key",
  },
}));

vi.mock("../../services/plans/usage.runtime.js", () => ({
  reserveOpenAiUsage: mocks.reserveOpenAiUsage,
  settleOpenAiUsage: mocks.settleOpenAiUsage,
  releaseOpenAiUsage: mocks.releaseOpenAiUsage,
}));

import {
  validateDomain,
} from "../../orchestrate/guardrails/domain/domain.guardrail.js";

describe("domain.guardrail usage accounting", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.reserveOpenAiUsage.mockResolvedValue(
      "test-reservation",
    );

    mocks.responsesCreate.mockResolvedValue({
      output_text:
        "DECISION:\nin_domain\n\nREASON:\nRelated to GTA 6 content creation.",
      model: "gpt-4.1-mini",
      usage: {
        input_tokens: 40,
        output_tokens: 8,
        input_tokens_details: {
          cached_tokens: 5,
        },
      },
    });

    mocks.settleOpenAiUsage.mockResolvedValue(undefined);
    mocks.releaseOpenAiUsage.mockResolvedValue(undefined);
  });

  it("counts the request by default and records token usage", async () => {
    const result = await validateDomain({
      userId: "test-user",
      taskType: "idea_generation",
      userInput: "Give me GTA 6 video ideas.",
    });

    expect(result.decision).toBe("in_domain");

    expect(mocks.settleOpenAiUsage).toHaveBeenCalledWith(
      "test-reservation",
      {
        inputTokens: 40,
        outputTokens: 8,
        cachedInputTokens: 5,
      },
      {
        modelName: "gpt-4.1-mini",
        countAsUserRequest: true,
        metadata: {
          taskType: "idea_generation",
        },
      },
    );
  });

  it("does not count diagnostic requests but still records token usage", async () => {
    const result = await validateDomain({
      userId: "test-user",
      taskType: "idea_generation",
      userInput: "Give me GTA 6 video ideas.",
      countAsUserRequest: false,
    });

    expect(result.decision).toBe("in_domain");

    expect(mocks.settleOpenAiUsage).toHaveBeenCalledWith(
      "test-reservation",
      {
        inputTokens: 40,
        outputTokens: 8,
        cachedInputTokens: 5,
      },
      {
        modelName: "gpt-4.1-mini",
        countAsUserRequest: false,
        metadata: {
          taskType: "idea_generation",
        },
      },
    );
  });
});
