import { describe, expect, it } from "vitest";

import {
  calculateOpenAiEmbeddingActualCostUsd,
} from "../../services/plans/usage.runtime.js";

describe("usage.runtime embedding pricing", () => {
  it("calculates text-embedding-3-small cost at $0.02 per million input tokens", () => {
    expect(calculateOpenAiEmbeddingActualCostUsd(1_000_000)).toBeCloseTo(0.02, 12);
    expect(calculateOpenAiEmbeddingActualCostUsd(500)).toBeCloseTo(0.00001, 12);
    expect(calculateOpenAiEmbeddingActualCostUsd(0)).toBe(0);
  });

  it("rejects invalid embedding token counts", () => {
    expect(() => calculateOpenAiEmbeddingActualCostUsd(-1)).toThrow(
      "Invalid OpenAI embedding token usage.",
    );
    expect(() => calculateOpenAiEmbeddingActualCostUsd(1.5)).toThrow(
      "Invalid OpenAI embedding token usage.",
    );
  });
});
