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

import { buildServer } from "../../src/server.js";
import { env } from "../../src/config/env.js";

import {
  createUser,
  deleteUser,
} from "../../services/auth/user.repository.js";

const server = buildServer();

const cleanupPool = new Pool({
  connectionString: env.DATABASE_URL,
});

let userAId: string;
let userBId: string;

let tokenA: string;
let tokenB: string;

beforeAll(async () => {
  await server.ready();

  const uniqueSuffix = Date.now();

  const userA = await createUser({
    email: `media-routes-a-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Media Routes Test A",
  });

  const userB = await createUser({
    email: `media-routes-b-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Media Routes Test B",
  });

  userAId = userA.id;
  userBId = userB.id;

  tokenA = server.jwt.sign({
    userId: userA.id,
    email: userA.email,
  });

  tokenB = server.jwt.sign({
    userId: userB.id,
    email: userB.email,
  });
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
    [
      userAId,
      userBId,
    ]
  );

  await cleanupPool.query(
    `
      DELETE FROM user_assets
      WHERE user_id = $1
         OR user_id = $2
    `,
    [
      userAId,
      userBId,
    ]
  );

  if (userAId) {
    await deleteUser(userAId);
  }

  if (userBId) {
    await deleteUser(userBId);
  }

  await cleanupPool.end();

  await server.close();
});

describe("media.routes", () => {
  it("requires authentication to create a media asset", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/media/assets",
      payload: {
        fileName: "unauthorized.mp4",
        storagePath: "/uploads/unauthorized.mp4",
        fileType: "video/mp4",
        durationSeconds: 30,
      },
    });

    expect(response.statusCode).toBe(401);
  });

  it("creates a media asset successfully", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/media/assets",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        fileName: "  test-video.mp4  ",
        storagePath: "  /uploads/test-video.mp4  ",
        fileType: "video/mp4",
        durationSeconds: 45,
      },
    });

    expect(response.statusCode).toBe(201);

    expect(response.json()).toMatchObject({
      message: "Media asset created successfully",
      asset: {
        userId: userAId,
        fileName: "test-video.mp4",
        storagePath: "/uploads/test-video.mp4",
        fileType: "video/mp4",
        durationSeconds: 45,
      },
    });
  });

  it("returns 400 when required media asset fields are missing or invalid", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/media/assets",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        fileName: "",
        storagePath: "",
        durationSeconds: "invalid-number",
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error:
        "fileName, storagePath, and durationSeconds are required.",
    });
  });

  it("retrieves media assets belonging to the authenticated user", async () => {
    const response = await server.inject({
      method: "GET",
      url: "/media/assets",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(response.statusCode).toBe(200);

    const body = response.json();
    expect(body).toHaveProperty("assets");
    expect(Array.isArray(body.assets)).toBe(true);
    expect(
      body.assets.every(
        (asset: { userId: string }) => asset.userId === userAId
      )
    ).toBe(true);
  });

  it("requires authentication to retrieve media assets", async () => {
    const response = await server.inject({
      method: "GET",
      url: "/media/assets",
    });

    expect(response.statusCode).toBe(401);
  });

  it("orchestrates media assembly successfully", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/media/orchestrate",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        prompt: "  Create an action sequence at night  ",
        targetDurationSeconds: 60,
      },
    });

    expect(response.statusCode).toBe(200);

    const body = response.json();
    expect(body).toHaveProperty("message", "Media orchestration completed successfully");
    expect(body).toHaveProperty("timeline");
    expect(body).toHaveProperty("orchestrationSummary");

    expect(runOrchestratorMock).toHaveBeenCalledWith({
      type: "chat",
      input: `Analyze the following video montage request and extract theme tags (such as persecution, mission, dialogue, night, city, neon) separated by commas: "Create an action sequence at night"`,
      useRag: false,
    });
  });

  it("returns 400 when orchestration prompt is missing or empty", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/media/orchestrate",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        prompt: "   ",
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error: "Prompt is required.",
    });

    expect(runOrchestratorMock).not.toHaveBeenCalled();
  });

  it("requires authentication to orchestrate media", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/media/orchestrate",
      payload: {
        prompt: "Action sequence",
      },
    });

    expect(response.statusCode).toBe(401);
  });
});