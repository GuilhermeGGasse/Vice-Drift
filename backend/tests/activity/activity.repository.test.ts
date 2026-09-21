import "dotenv/config";

import { Pool } from "pg";

import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from "vitest";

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
  updateResearchResult,
} from "../../domains/researchs/research.repository.js";

import {
  createIdea,
  updateIdea,
} from "../../domains/ideas/idea.repository.js";

import {
  createScreenplay,
  updateScreenplay,
} from "../../domains/screenplays/screenplay.repository.js";

import {
  findRecentIdea,
  findRecentResearch,
  findRecentScreenplay,
} from "../../domains/activity/activity.repository.js";

const cleanupPool = new Pool({
  connectionString: env.DATABASE_URL,
});

let userAId: string;
let userBId: string;

let projectAId: string;
let projectBId: string;

beforeAll(async () => {
  const uniqueSuffix = Date.now();

  const userA = await createUser({
    email: `activity-repository-a-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Activity Repository Test A",
  });

  const userB = await createUser({
    email: `activity-repository-b-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Activity Repository Test B",
  });

  userAId = userA.id;
  userBId = userB.id;

  const projectA = await createProject({
    userId: userAId,
    name: "Activity Project A",
  });

  const projectB = await createProject({
    userId: userBId,
    name: "Activity Project B",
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
});

describe("activity.repository", () => {
  it("returns null when the user has no recent activity", async () => {
    expect(
      await findRecentResearch(userAId)
    ).toBeNull();

    expect(
      await findRecentIdea(userAId)
    ).toBeNull();

    expect(
      await findRecentScreenplay(userAId)
    ).toBeNull();
  });

  it("returns the most recently updated research for the user", async () => {
    const first = await createResearch({
      userId: userAId,
      projectId: projectAId,
      query: "First research",
    });

    const second = await createResearch({
      userId: userAId,
      projectId: projectAId,
      query: "Second research",
    });

    await updateResearchResult({
      id: first.id,
      userId: userAId,
      result: "Updated later",
      status: "completed",
    });

    const recent =
      await findRecentResearch(userAId);

    expect(recent?.id).toBe(first.id);
    expect(recent?.query).toBe(
      "First research"
    );

    expect(recent?.id).not.toBe(
      second.id
    );
  });

  it("returns the most recently updated idea for the user", async () => {
    const first = await createIdea({
      userId: userAId,
      projectId: projectAId,
      researchId: null,
      title: "First Idea",
      description: "First description",
      type: "other",
    });

    const second = await createIdea({
      userId: userAId,
      projectId: projectAId,
      researchId: null,
      title: "Second Idea",
      description: "Second description",
      type: "other",
    });

    await updateIdea({
      id: first.id,
      userId: userAId,
      title: "First Idea Updated",
    });

    const recent =
      await findRecentIdea(userAId);

    expect(recent?.id).toBe(first.id);
    expect(recent?.title).toBe(
      "First Idea Updated"
    );

    expect(recent?.id).not.toBe(
      second.id
    );
  });

  it("returns the most recently updated screenplay for the user", async () => {
    const first = await createScreenplay({
      userId: userAId,
      projectId: projectAId,
      ideaId: null,
      title: "First Screenplay",
      content: "First content",
    });

    const second = await createScreenplay({
      userId: userAId,
      projectId: projectAId,
      ideaId: null,
      title: "Second Screenplay",
      content: "Second content",
    });

    await updateScreenplay({
      id: first.id,
      userId: userAId,
      title: "First Screenplay Updated",
    });

    const recent =
      await findRecentScreenplay(userAId);

    expect(recent?.id).toBe(first.id);
    expect(recent?.title).toBe(
      "First Screenplay Updated"
    );

    expect(recent?.id).not.toBe(
      second.id
    );
  });

  it("does not expose another user's activity", async () => {
    await createResearch({
      userId: userBId,
      projectId: projectBId,
      query: "User B research",
    });

    await createIdea({
      userId: userBId,
      projectId: projectBId,
      researchId: null,
      title: "User B Idea",
      description: "Private",
      type: "other",
    });

    await createScreenplay({
      userId: userBId,
      projectId: projectBId,
      ideaId: null,
      title: "User B Screenplay",
      content: "Private content",
    });

    const recentResearch =
      await findRecentResearch(userAId);

    const recentIdea =
      await findRecentIdea(userAId);

    const recentScreenplay =
      await findRecentScreenplay(userAId);

    expect(
      recentResearch?.query
    ).not.toBe("User B research");

    expect(
      recentIdea?.title
    ).not.toBe("User B Idea");

    expect(
      recentScreenplay?.title
    ).not.toBe(
      "User B Screenplay"
    );
  });
});