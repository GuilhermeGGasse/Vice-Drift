import "dotenv/config";

import { Pool } from "pg";

import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const { runOrchestratorMock } = vi.hoisted(() => ({
  runOrchestratorMock: vi.fn(),
}));

vi.mock(
  "../../orchestrate/orchestrator/orchestrator.service.js",
  () => ({
    runOrchestrator: runOrchestratorMock,
  })
);

import { env } from "../../src/config/env.js";

import {
  createUser,
  deleteUser,
} from "../../services/auth/user.repository.js";

import {
  createMediaAsset,
  findMediaAssetsByUserId,
  orchestrateMediaAssembly,
} from "../../domains/media/media.service.js";

const cleanupPool = new Pool({
  connectionString: env.DATABASE_URL,
});

let userAId: string;
let userBId: string;

beforeAll(async () => {
  const uniqueSuffix = Date.now();

  const userA = await createUser({
    email: `media-service-a-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Media Service Test A",
  });

  const userB = await createUser({
    email: `media-service-b-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Media Service Test B",
  });

  userAId = userA.id;
  userBId = userB.id;
});

beforeEach(() => {
  runOrchestratorMock.mockReset();

  runOrchestratorMock.mockResolvedValue({
    output: "action, night, neon",
    contextUsed: [],
    metadata: {
      model: "test-model",
      ragUsed: false,
      retrievedContexts: 0,
    },
  });
});

afterAll(async () => {
  await cleanupPool.query(
    `
      DELETE FROM video_chunks
      WHERE user_id = $1
         OR user_id = $2
    `,
    [userAId, userBId]
  );

  await cleanupPool.query(
    `
      DELETE FROM user_assets
      WHERE user_id = $1
         OR user_id = $2
    `,
    [userAId, userBId]
  );

  if (userAId) {
    await deleteUser(userAId);
  }

  if (userBId) {
    await deleteUser(userBId);
  }

  await cleanupPool.end();
});

describe("media.service", () => {
  it("creates a media asset successfully", async () => {
    const asset = await createMediaAsset(
      userAId,
      "service-test.mp4",
      "/uploads/service-test.mp4",
      "video/mp4",
      45
    );

    expect(asset.userId).toBe(userAId);
    expect(asset.fileName).toBe("service-test.mp4");
    expect(asset.storagePath).toBe("/uploads/service-test.mp4");
    expect(asset.fileType).toBe("video/mp4");
    expect(asset.durationSeconds).toBe(45);
    expect(asset.id).toBeDefined();
  });

  it("retrieves media assets belonging to the user", async () => {
    await createMediaAsset(
      userAId,
      "clip-list.mp4",
      "/uploads/clip-list.mp4",
      "video/mp4",
      20
    );

    const assets = await findMediaAssetsByUserId(userAId);

    expect(assets.length).toBeGreaterThanOrEqual(1);
    expect(assets.every((a) => a.userId === userAId)).toBe(true);
  });

  it("rejects media orchestration when prompt is empty", async () => {
    await expect(
      orchestrateMediaAssembly({
        userId: userAId,
        prompt: "   ",
      })
    ).rejects.toThrow("Prompt for media orchestration is required.");

    expect(runOrchestratorMock).not.toHaveBeenCalled();
  });

  it("orchestrates media assembly and extracts timeline chunks successfully", async () => {
    // Inserindo um asset e um chunk correspondente diretamente para o teste de orquestração por tags
    const asset = await createMediaAsset(
      userAId,
      "orchestrate-src.mp4",
      "/uploads/orchestrate-src.mp4",
      "video/mp4",
      60
    );

    await cleanupPool.query(
      `
        INSERT INTO video_chunks (
          asset_id,
          user_id,
          chunk_index,
          start_time,
          end_time,
          duration_seconds,
          theme_tags
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `,
      [
        asset.id,
        userAId,
        0,
        0.0,
        15.0,
        15,
        ["action", "night"],
      ]
    );

    runOrchestratorMock.mockResolvedValueOnce({
      output: "action, night",
      contextUsed: [],
      metadata: {
        model: "test-model",
        ragUsed: false,
        retrievedContexts: 0,
      },
    });

    const result = await orchestrateMediaAssembly({
      userId: userAId,
      prompt: "Create an action scene at night",
    });

    expect(runOrchestratorMock).toHaveBeenCalledTimes(1);
    expect(result.timeline.length).toBeGreaterThanOrEqual(1);
    expect(result.timeline[0].themeTags).toContain("action");
    expect(result.orchestrationSummary).toContain("Orchestration completed successfully");
  });
});