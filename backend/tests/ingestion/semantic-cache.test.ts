
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const mocks = vi.hoisted(() => ({
  poolQuery: vi.fn(),
  generateEmbedding: vi.fn(),
}));

vi.mock("pg", () => ({
  Pool: class {
    query = mocks.poolQuery;

    constructor(..._args: unknown[]) {}
  },
}));

vi.mock("../../src/config/env.js", () => ({
  env: {
    DATABASE_URL: "postgres://test:test@localhost:5432/test",
  },
}));

vi.mock("../../services/ingestion/embedding.js", () => ({
  generateEmbedding: mocks.generateEmbedding,
}));

import {
  findSemanticCache,
  saveSemanticCache,
} from "../../services/ingestion/semantic-cache.js";

const EMBEDDING = Array(1536).fill(0.1);
const CONTEXT_HASH = "a".repeat(64);

describe("semantic cache persistence", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.generateEmbedding.mockResolvedValue(EMBEDDING);
    mocks.poolQuery.mockResolvedValue({ rows: [] });
  });

  it("searches within the exact user, project, task, and context scope", async () => {
    const result = await findSemanticCache({
      userId: "123",
      taskType: "factual_qa",
      contextHash: CONTEXT_HASH,
      prompt: "  What regions are confirmed in GTA 6?  ",
    });

    expect(result.cachedResponse).toBeNull();
    expect(result.embedding).toEqual(EMBEDDING);

    expect(mocks.generateEmbedding).toHaveBeenCalledWith(
      "What regions are confirmed in GTA 6?",
      {
        userId: "123",
        operationType: "semantic_cache_query_embedding",
        metadata: {
          taskType: "factual_qa",
          projectId: null,
        },
      },
    );

    const [sql, params] = mocks.poolQuery.mock.calls[0] as [
      string,
      unknown[],
    ];

    expect(sql).toContain("user_id = $2::bigint");
    expect(sql).toContain(
      "project_id IS NOT DISTINCT FROM $3::bigint",
    );
    expect(sql).toContain("task_type = $4");
    expect(sql).toContain("context_hash = $5");

    expect(params[1]).toBe("123");
    expect(params[2]).toBeNull();
    expect(params[3]).toBe("factual_qa");
    expect(params[4]).toBe(CONTEXT_HASH);
    expect(params[5]).toBe(0.1);
  });

  it("returns the cached response and preserves the project scope", async () => {
    mocks.poolQuery.mockResolvedValueOnce({
      rows: [
        {
          prompt: "What regions are confirmed in GTA 6?",
          response: "Cached response.",
          model_name: "gpt-4.1-mini",
          distance: "0.04",
        },
      ],
    });

    const result = await findSemanticCache({
      userId: "123",
      projectId: "456",
      taskType: "factual_qa",
      contextHash: CONTEXT_HASH,
      prompt: "Which regions are confirmed in GTA 6?",
      threshold: 0.05,
    });

    expect(result.cachedResponse).toEqual({
      prompt: "What regions are confirmed in GTA 6?",
      response: "Cached response.",
      distance: 0.04,
      modelName: "gpt-4.1-mini",
    });

    const [, params] = mocks.poolQuery.mock.calls[0] as [
      string,
      unknown[],
    ];

    expect(params[1]).toBe("123");
    expect(params[2]).toBe("456");
    expect(params[5]).toBe(0.05);
  });

  it("saves the response using the existing embedding", async () => {
    await saveSemanticCache({
      userId: "123",
      projectId: "456",
      taskType: "factual_qa",
      contextHash: CONTEXT_HASH,
      prompt: "What regions are confirmed in GTA 6?",
      response: "A validated response.",
      modelName: "gpt-4.1-mini",
      embedding: EMBEDDING,
    });

    expect(mocks.generateEmbedding).not.toHaveBeenCalled();

    const [sql, params] = mocks.poolQuery.mock.calls[0] as [
      string,
      unknown[],
    ];

    expect(sql).toContain("INSERT INTO semantic_cache");
    expect(sql).toContain("user_id");
    expect(sql).toContain("project_id");
    expect(sql).toContain("task_type");
    expect(sql).toContain("context_hash");
    expect(sql).toContain("model_name");

    expect(params[0]).toBe("123");
    expect(params[1]).toBe("456");
    expect(params[2]).toBe("factual_qa");
    expect(params[3]).toBe(CONTEXT_HASH);
    expect(params[4]).toBe("gpt-4.1-mini");
    expect(params[5]).toBe("What regions are confirmed in GTA 6?");
    expect(params[6]).toBe(`[${EMBEDDING.join(",")}]`);
    expect(params[7]).toBe("A validated response.");
  });

  it("rejects an invalid user ID before embedding or database access", async () => {
    await expect(
      findSemanticCache({
        userId: "invalid",
        taskType: "factual_qa",
        contextHash: CONTEXT_HASH,
        prompt: "Test query",
      }),
    ).rejects.toThrow("Invalid semantic cache userId.");

    expect(mocks.generateEmbedding).not.toHaveBeenCalled();
    expect(mocks.poolQuery).not.toHaveBeenCalled();
  });

});
