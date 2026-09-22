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
  deleteResearch,
  findResearchById,
  findResearchByProjectId,
  hasIdeasLinkedToResearch,
  updateResearchResult,
} from "../../domains/researchs/research.repository.js";

import {
  createIdea,
  deleteIdea,
} from "../../domains/ideas/idea.repository.js";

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
    email: `research-repository-a-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Research Repository Test A",
  });

  const userB = await createUser({
    email: `research-repository-b-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Research Repository Test B",
  });

  userAId = userA.id;
  userBId = userB.id;

  const projectA = await createProject({
    userId: userAId,
    name: "Research Project A",
  });

  const projectB = await createProject({
    userId: userBId,
    name: "Research Project B",
  });

  projectAId = projectA.id;
  projectBId = projectB.id;
});

afterAll(async () => {
  await cleanupPool.query(
    `
      DELETE FROM research
      WHERE user_id = $1
         OR user_id = $2
    `,
    [
      userAId,
      userBId,
    ]
  );

  if (projectAId) {
    await deleteProject(
      projectAId,
      userAId
    );
  }

  if (projectBId) {
    await deleteProject(
      projectBId,
      userBId
    );
  }

  if (userAId) {
    await deleteUser(userAId);
  }

  if (userBId) {
    await deleteUser(userBId);
  }

  await cleanupPool.end();
});

describe("research.repository", () => {
  it("creates a pending research for an owned project", async () => {
    const research =
      await createResearch({
        userId: userAId,
        projectId: projectAId,
        query: "What vehicles are confirmed in GTA 6?",
      });

    expect(research.projectId).toBe(
      projectAId
    );

    expect(research.query).toBe(
      "What vehicles are confirmed in GTA 6?"
    );

    expect(research.result).toBeNull();

    expect(research.status).toBe(
      "pending"
    );
  });

  it("does not allow research creation for another user's project", async () => {
    await expect(
      createResearch({
        userId: userAId,
        projectId: projectBId,
        query: "Unauthorized research",
      })
    ).rejects.toThrow(
      `Project not found or not owned by user: ${projectBId}`
    );
  });

  it("retrieves research owned by the user", async () => {
    const research =
      await createResearch({
        userId: userAId,
        projectId: projectAId,
        query: "Research lookup test",
      });

    const found =
      await findResearchById(
        research.id,
        userAId
      );

    expect(found).not.toBeNull();

    expect(found?.id).toBe(
      research.id
    );

    expect(found?.projectId).toBe(
      projectAId
    );
  });

  it("does not expose research to another user", async () => {
    const research =
      await createResearch({
        userId: userAId,
        projectId: projectAId,
        query: "Private research",
      });

    const found =
      await findResearchById(
        research.id,
        userBId
      );

    expect(found).toBeNull();
  });

  it("lists only research belonging to the project and user", async () => {
    const researchA =
      await createResearch({
        userId: userAId,
        projectId: projectAId,
        query: "User A research",
      });

    await createResearch({
      userId: userBId,
      projectId: projectBId,
      query: "User B research",
    });

    const results =
      await findResearchByProjectId(
        projectAId,
        userAId
      );

    expect(
      results.some(
        (research) =>
          research.id === researchA.id
      )
    ).toBe(true);

    expect(
      results.every(
        (research) =>
          research.projectId ===
          projectAId
      )
    ).toBe(true);

    const unauthorized =
      await findResearchByProjectId(
        projectAId,
        userBId
      );

    expect(unauthorized).toEqual([]);
  });

  it("updates research result and status", async () => {
    const research =
      await createResearch({
        userId: userAId,
        projectId: projectAId,
        query: "Update result test",
      });

    const updated =
      await updateResearchResult({
        id: research.id,
        userId: userAId,
        result: "Research completed.",
        status: "completed",
      });

    expect(updated.id).toBe(
      research.id
    );

    expect(updated.result).toBe(
      "Research completed."
    );

    expect(updated.status).toBe(
      "completed"
    );

    expect(
      updated.updatedAt.getTime()
    ).toBeGreaterThanOrEqual(
      research.updatedAt.getTime()
    );
  });

  it("does not allow another user to update research", async () => {
    const research =
      await createResearch({
        userId: userAId,
        projectId: projectAId,
        query: "Protected research",
      });


    await expect(
      updateResearchResult({
        id: research.id,
        userId: userBId,
        result: "Unauthorized result",
        status: "completed",
      })
    ).rejects.toThrow(
      `Research not found: ${research.id}`
    );

    const unchanged =
      await findResearchById(
        research.id,
        userAId
      );

    expect(unchanged?.status).toBe(
      "pending"
    );

    expect(unchanged?.result).toBeNull();
  });

  it("returns false when research has no linked ideas", async () => {
    const research =
      await createResearch({
        userId: userAId,
        projectId: projectAId,
        query: "Research without linked ideas",
      });

    const hasLinkedIdeas =
      await hasIdeasLinkedToResearch(
        research.id,
        userAId
      );

    expect(hasLinkedIdeas).toBe(false);
  });

  it("does not expose linked ideas check to another user", async () => {
    const research =
      await createResearch({
        userId: userAId,
        projectId: projectAId,
        query: "Protected linked ideas check",
      });

    const hasLinkedIdeas =
      await hasIdeasLinkedToResearch(
        research.id,
        userBId
      );

    expect(hasLinkedIdeas).toBe(false);
  });

  it("deletes research owned by the user", async () => {
    const research =
      await createResearch({
        userId: userAId,
        projectId: projectAId,
        query: "Research delete test",
      });

    await deleteResearch(
      research.id,
      userAId
    );

    const deleted =
      await findResearchById(
        research.id,
        userAId
      );

    expect(deleted).toBeNull();
  });

  it("does not allow another user to delete research", async () => {
    const research =
      await createResearch({
        userId: userAId,
        projectId: projectAId,
        query: "Protected research delete",
      });

    await expect(
      deleteResearch(
        research.id,
        userBId
      )
    ).rejects.toThrow(
      "Research not found."
    );

    const existing =
      await findResearchById(
        research.id,
        userAId
      );

    expect(existing).not.toBeNull();
  });

  it("throws when deleting a research that does not exist", async () => {
    await expect(
      deleteResearch(
        "999999999",
        userAId
      )
    ).rejects.toThrow(
      "Research not found."
    );
  });

  it("returns true when research has a linked idea", async () => {
    const research =
      await createResearch({
        userId: userAId,
        projectId: projectAId,
        query: "Research with linked idea",
      });

    const idea =
      await createIdea({
        userId: userAId,
        projectId: projectAId,
        researchId: research.id,
        title: "Linked Research Idea",
        description:
          "Idea linked to research for repository test.",
        type: "other",
      });

    try {
      const hasLinkedIdeas =
        await hasIdeasLinkedToResearch(
          research.id,
          userAId
        );

      expect(hasLinkedIdeas).toBe(true);
    } finally {
      await deleteIdea(
        idea.id,
        userAId
      );
    }
  });
});