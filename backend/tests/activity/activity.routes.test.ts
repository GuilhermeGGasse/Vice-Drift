import "dotenv/config";

import { Pool } from "pg";

import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from "vitest";

import { buildServer } from "../../src/server.js";
import { env } from "../../src/config/env.js";

import {
  createUser,
  deleteUser,
} from "../../services/auth/user.repository.js";

import {
  createProject,
  deleteProject,
} from "../../domains/projects/project.repository.js";

import {
  createResearch,
} from "../../domains/researchs/research.repository.js";

import {
  createIdea,
} from "../../domains/ideas/idea.repository.js";

import {
  createScreenplay,
} from "../../domains/screenplays/screenplay.repository.js";

const server = buildServer();

const cleanupPool = new Pool({
  connectionString: env.DATABASE_URL,
});

let userAId: string;
let userBId: string;

let tokenA: string;

let projectAId: string;
let projectBId: string;

beforeAll(async () => {
  await server.ready();

  const uniqueSuffix = Date.now();

  const userA = await createUser({
    email: `activity-routes-a-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Activity Routes Test A",
  });

  const userB = await createUser({
    email: `activity-routes-b-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Activity Routes Test B",
  });

  userAId = userA.id;
  userBId = userB.id;

  tokenA = server.jwt.sign({
    userId: userA.id,
    email: userA.email,
  });

  const projectA = await createProject({
    userId: userAId,
    name: "Activity Route Project A",
  });

  const projectB = await createProject({
    userId: userBId,
    name: "Activity Route Project B",
  });

  projectAId = projectA.id;
  projectBId = projectB.id;
});

afterAll(async () => {
  await cleanupPool.query(
    `DELETE FROM screenplays WHERE user_id = $1 OR user_id = $2`,
    [userAId, userBId]
  );

  await cleanupPool.query(
    `DELETE FROM ideas WHERE user_id = $1 OR user_id = $2`,
    [userAId, userBId]
  );

  await cleanupPool.query(
    `DELETE FROM research WHERE user_id = $1 OR user_id = $2`,
    [userAId, userBId]
  );

  if (projectAId) {
    await deleteProject(projectAId, userAId);
  }

  if (projectBId) {
    await deleteProject(projectBId, userBId);
  }

  if (userAId) {
    await deleteUser(userAId);
  }

  if (userBId) {
    await deleteUser(userBId);
  }

  await cleanupPool.end();

  await server.close();
});

describe("activity.routes", () => {
  it("requires authentication", async () => {
    const response = await server.inject({
      method: "GET",
      url: "/activity/recent",
    });

    expect(response.statusCode).toBe(401);
  });

  it("returns null activity when the user has no data", async () => {
    const response = await server.inject({
      method: "GET",
      url: "/activity/recent",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(response.statusCode).toBe(200);

    expect(response.json()).toEqual({
      research: null,
      idea: null,
      screenplay: null,
    });
  });

  it("returns the authenticated user's recent activity", async () => {
    const research =
      await createResearch({
        userId: userAId,
        projectId: projectAId,
        query: "Recent route research",
      });

    const idea = await createIdea({
      userId: userAId,
      projectId: projectAId,
      researchId: null,
      title: "Recent Route Idea",
      description:
        "Recent idea description",
      type: "other",
    });

    const screenplay =
      await createScreenplay({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title:
          "Recent Route Screenplay",
        content:
          "Recent screenplay content",
      });

    await createResearch({
      userId: userBId,
      projectId: projectBId,
      query: "User B route research",
    });

    const response = await server.inject({
      method: "GET",
      url: "/activity/recent",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(response.statusCode).toBe(200);

    expect(response.json()).toMatchObject({
      research: {
        id: research.id,
        projectId: projectAId,
        query: "Recent route research",
      },
      idea: {
        id: idea.id,
        projectId: projectAId,
        title: "Recent Route Idea",
      },
      screenplay: {
        id: screenplay.id,
        projectId: projectAId,
        title:
          "Recent Route Screenplay",
      },
    });
  });
});