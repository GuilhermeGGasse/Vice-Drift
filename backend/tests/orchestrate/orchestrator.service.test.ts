
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import * as compatibilityModule from "../../services/ingestion/semantic-cache-compatibility.js";

const mocks = vi.hoisted(() => ({
  validateInput: vi.fn(),
  validateDomain: vi.fn(),
  validateOutput: vi.fn(),
  retrieveContext: vi.fn(),
  buildPrompt: vi.fn(),
  generateText: vi.fn(),
  findSemanticCache: vi.fn(),
  saveSemanticCache: vi.fn(),
}));

vi.mock("../../orchestrate/guardrails/input/input.guardrail.js", () => ({
  validateInput: mocks.validateInput,
}));

vi.mock("../../orchestrate/guardrails/domain/domain.guardrail.js", () => ({
  validateDomain: mocks.validateDomain,
}));

vi.mock("../../orchestrate/guardrails/output/output.guardrail.js", () => ({
  validateOutput: mocks.validateOutput,
}));

vi.mock("../../orchestrate/rag/rag.service.js", () => ({
  retrieveContext: mocks.retrieveContext,
}));

vi.mock("../../orchestrate/prompts/prompt.builder.js", () => ({
  buildPrompt: mocks.buildPrompt,
}));

vi.mock("../../orchestrate/generation/generation.service.js", () => ({
  generateText: mocks.generateText,
}));

vi.mock("../../services/ingestion/semantic-cache.js", () => ({
  findSemanticCache: mocks.findSemanticCache,
  saveSemanticCache: mocks.saveSemanticCache,
}));

import { runOrchestrator } from "../../orchestrate/orchestrator/orchestrator.service.js";

const USER_INPUT = "What regions are confirmed in GTA 6?";

const TEST_EMBEDDING = Array(1536).fill(0.1);

function createInput(
  type: "factual_qa" | "idea_generation" = "factual_qa",
) {
  return {
    userId: "123",
    type,
    input: USER_INPUT,
    useRag: false,
  } as const;
}

describe("orchestrator semantic cache", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.validateInput.mockReturnValue({
      valid: true,
      normalizedUserInput: USER_INPUT,
      errors: [],
    });

    mocks.validateDomain.mockResolvedValue({
      decision: "in_domain",
    });

    mocks.validateOutput.mockImplementation(({ text }) => ({
      valid: true,
      normalizedText: text.trim(),
      errors: [],
    }));

    mocks.retrieveContext.mockResolvedValue([]);

    mocks.buildPrompt.mockReturnValue({
      systemPrompt: "Answer using the supplied evidence.",
      userPrompt: [
        "TASK CONTEXT:",
        "NO ADDITIONAL TASK CONTEXT.",
        "RETRIEVED EVIDENCE:",
        "NO RETRIEVED EVIDENCE.",
        "USER INPUT:",
        USER_INPUT,
      ].join("\n"),
    });

    mocks.generateText.mockResolvedValue({
      text: "New generated answer.",
      model: "gpt-4.1-mini",
    });

    mocks.findSemanticCache.mockResolvedValue({
      cachedResponse: null,
      embedding: TEST_EMBEDDING,
    });

    mocks.saveSemanticCache.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns a valid cached response without generating new text", async () => {
    mocks.findSemanticCache.mockResolvedValue({
      cachedResponse: {
        prompt: USER_INPUT,
        response: "Cached answer.",
        distance: 0.04,
        modelName: "gpt-4.1-mini",
      },
      embedding: TEST_EMBEDDING,
    });

    const result = await runOrchestrator(createInput());

    expect(result.output).toBe("Cached answer.");
    expect(result.metadata?.model).toBe("gpt-4.1-mini");

    expect(mocks.validateOutput).toHaveBeenCalledWith({
      text: "Cached answer.",
    });

    expect(mocks.generateText).not.toHaveBeenCalled();
    expect(mocks.saveSemanticCache).not.toHaveBeenCalled();
  });


  it("generates a new response when cache compatibility requires review", async () => {
    mocks.findSemanticCache.mockResolvedValue({
      cachedResponse: {
        prompt: "How large is the GTA 6 map?",
        response: "Cached answer about map size.",
        distance: 0.04,
        modelName: "gpt-4.1-mini",
      },
      embedding: TEST_EMBEDDING,
    });

    const result = await runOrchestrator(createInput());

    expect(result.output).toBe("New generated answer.");
    expect(mocks.generateText).toHaveBeenCalledOnce();
    expect(mocks.saveSemanticCache).toHaveBeenCalledOnce();
  });

  it("generates a new response when cache compatibility detects a conflict", async () => {
    mocks.findSemanticCache.mockResolvedValue({
      cachedResponse: {
        prompt: "What regions are rumored in GTA 6?",
        response: "Cached answer based on rumors.",
        distance: 0.04,
        modelName: "gpt-4.1-mini",
      },
      embedding: TEST_EMBEDDING,
    });

    const result = await runOrchestrator(createInput());

    expect(result.output).toBe("New generated answer.");
    expect(mocks.generateText).toHaveBeenCalledOnce();
    expect(mocks.saveSemanticCache).toHaveBeenCalledOnce();
  });

  it("generates and caches a response when no cached result exists", async () => {
    const result = await runOrchestrator(createInput());

    expect(result.output).toBe("New generated answer.");
    expect(mocks.generateText).toHaveBeenCalledOnce();

    expect(mocks.findSemanticCache).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "123",
        taskType: "factual_qa",
        prompt: USER_INPUT,
      }),
    );

    expect(mocks.saveSemanticCache).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "123",
        taskType: "factual_qa",
        prompt: USER_INPUT,
        response: "New generated answer.",
        modelName: "gpt-4.1-mini",
        embedding: TEST_EMBEDDING,
      }),
    );
  });

  it("continues with generation when the cache lookup fails", async () => {
    mocks.findSemanticCache.mockRejectedValue(
      new Error("Cache database unavailable"),
    );

    vi.spyOn(console, "error").mockImplementation(() => { });

    const result = await runOrchestrator(createInput());

    expect(result.output).toBe("New generated answer.");
    expect(mocks.generateText).toHaveBeenCalledOnce();

    // Without a query embedding, the response cannot be cached.
    expect(mocks.saveSemanticCache).not.toHaveBeenCalled();
  });

  it("does not use the semantic cache for idea generation", async () => {
    const result = await runOrchestrator(
      createInput("idea_generation"),
    );

    expect(result.output).toBe("New generated answer.");
    expect(mocks.findSemanticCache).not.toHaveBeenCalled();
    expect(mocks.saveSemanticCache).not.toHaveBeenCalled();
    expect(mocks.generateText).toHaveBeenCalledOnce();
  });

  it("returns the generated response when saving to cache fails", async () => {
    mocks.saveSemanticCache.mockRejectedValue(
      new Error("Cache database unavailable"),
    );

    vi.spyOn(console, "error").mockImplementation(() => { });

    const result = await runOrchestrator(createInput());

    expect(result.output).toBe("New generated answer.");
    expect(mocks.generateText).toHaveBeenCalledOnce();
    expect(mocks.saveSemanticCache).toHaveBeenCalledOnce();
  });

  it("generates a new response when the cached response is invalid", async () => {
    mocks.findSemanticCache.mockResolvedValue({
      cachedResponse: {
        prompt: USER_INPUT,
        response: "Invalid cached answer.",
        distance: 0.04,
        modelName: "gpt-4.1-mini",
      },
      embedding: TEST_EMBEDDING,
    });

    mocks.validateOutput
      .mockReturnValueOnce({
        valid: false,
        normalizedText: "",
        errors: ["Invalid cached response."],
      })
      .mockReturnValueOnce({
        valid: true,
        normalizedText: "New generated answer.",
        errors: [],
      });

    vi.spyOn(console, "warn").mockImplementation(() => { });

    const result = await runOrchestrator(createInput());

    expect(result.output).toBe("New generated answer.");
    expect(mocks.generateText).toHaveBeenCalledOnce();
    expect(mocks.saveSemanticCache).toHaveBeenCalledOnce();
  });

  it("does not consult the cache for an out-of-domain request", async () => {
    mocks.validateDomain.mockResolvedValue({
      decision: "out_of_domain",
    });

    await expect(
      runOrchestrator(createInput()),
    ).rejects.toThrow();

    expect(mocks.findSemanticCache).not.toHaveBeenCalled();
    expect(mocks.generateText).not.toHaveBeenCalled();
    expect(mocks.saveSemanticCache).not.toHaveBeenCalled();
  });


  it("generates a new response when compatibility checking throws", async () => {
    mocks.findSemanticCache.mockResolvedValue({
      cachedResponse: {
        prompt: USER_INPUT,
        response: "Cached answer that must not be reused.",
        distance: 0.04,
        modelName: "gpt-4.1-mini",
      },
      embedding: TEST_EMBEDDING,
    });

    vi.spyOn(
      compatibilityModule,
      "checkSemanticCacheCompatibility",
    ).mockImplementationOnce(() => {
      throw new Error("Compatibility check failed");
    });

    vi.spyOn(console, "error").mockImplementation(() => { });

    const result = await runOrchestrator(createInput());

    expect(result.output).toBe("New generated answer.");
    expect(mocks.generateText).toHaveBeenCalledOnce();
    expect(mocks.saveSemanticCache).toHaveBeenCalledOnce();
  });
});
