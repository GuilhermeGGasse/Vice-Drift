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
  deleteIdea,
  findIdeaById,
  findIdeasByProjectId,
  updateIdea,
} from "../../domains/ideas/idea.repository.js";

const cleanupPool = new Pool({
  connectionString: env.DATABASE_URL,
});

let userAId: string;
let userBId: string;

let projectAId: string;
let projectBId: string;

let researchAId: string;

beforeAll(async () => {
  const uniqueSuffix = Date.now();

  const userA = await createUser({
    email: `idea-repository-a-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Idea Repository Test A",
  });

  const userB = await createUser({
    email: `idea-repository-b-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Idea Repository Test B",
  });

  userAId = userA.id;
  userBId = userB.id;

  const projectA = await createProject({
    userId: userAId,
    name: "Idea Repository Project A",
  });

  const projectB = await createProject({
    userId: userBId,
    name: "Idea Repository Project B",
  });

  projectAId = projectA.id;
  projectBId = projectB.id;

  const researchA = await createResearch({
    userId: userAId,
    projectId: projectAId,
    query: "Idea repository research context",
  });

  researchAId = researchA.id;

  await updateResearchResult({
    id: researchA.id,
    userId: userAId,
    result: "Completed research context.",
    status: "completed",
  });
});

afterAll(async () => {
  await cleanupPool.query(
    `
      DELETE FROM ideas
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

describe("idea.repository", () => {
  it("creates an idea without research", async () => {
    const idea = await createIdea({
      userId: userAId,
      projectId: projectAId,
      researchId: null,
      title: "Manual Idea",
      description: "Manual idea description",
      type: "other",
    });

    expect(idea.projectId).toBe(
      projectAId
    );

    expect(idea.researchId).toBeNull();

    expect(idea.title).toBe(
      "Manual Idea"
    );

    expect(idea.description).toBe(
      "Manual idea description"
    );

    expect(idea.type).toBe(
      "other"
    );

    expect(idea.status).toBe(
      "draft"
    );
  });

  it("creates an idea linked to owned research from the same project", async () => {
    const idea = await createIdea({
      userId: userAId,
      projectId: projectAId,
      researchId: researchAId,
      title: "Research Idea",
      description:
        "Idea based on research",
      type: "other",
    });

    expect(idea.projectId).toBe(
      projectAId
    );

    expect(idea.researchId).toBe(
      researchAId
    );
  });

  it("does not allow idea creation for another user's project", async () => {
    await expect(
      createIdea({
        userId: userAId,
        projectId: projectBId,
        researchId: null,
        title: "Unauthorized Project",
        description: "Should fail",
        type: "other",
      })
    ).rejects.toThrow(
      "Project or research not found or not owned by user."
    );
  });

  it("does not allow idea creation using research not owned by the user", async () => {
    const researchB =
      await createResearch({
        userId: userBId,
        projectId: projectBId,
        query: "User B research",
      });

    await expect(
      createIdea({
        userId: userAId,
        projectId: projectAId,
        researchId: researchB.id,
        title: "Unauthorized Research",
        description: "Should fail",
        type: "other",
      })
    ).rejects.toThrow(
      "Project or research not found or not owned by user."
    );
  });

  it("does not allow research from another project", async () => {
    const secondProject =
      await createProject({
        userId: userAId,
        name: "Second Idea Project",
      });

    try {
      await expect(
        createIdea({
          userId: userAId,
          projectId: secondProject.id,
          researchId: researchAId,
          title: "Wrong Project Research",
          description: "Should fail",
          type: "other",
        })
      ).rejects.toThrow(
        "Project or research not found or not owned by user."
      );
    } finally {
      await deleteProject(
        secondProject.id,
        userAId
      );
    }
  });

  it("retrieves an idea owned by the user", async () => {
    const idea = await createIdea({
      userId: userAId,
      projectId: projectAId,
      researchId: null,
      title: "Lookup Idea",
      description: "Lookup description",
      type: "other",
    });

    const found =
      await findIdeaById(
        idea.id,
        userAId
      );

    expect(found).not.toBeNull();

    expect(found?.id).toBe(
      idea.id
    );
  });

  it("does not expose an idea to another user", async () => {
    const idea = await createIdea({
      userId: userAId,
      projectId: projectAId,
      researchId: null,
      title: "Private Idea",
      description: "Private description",
      type: "other",
    });

    const found =
      await findIdeaById(
        idea.id,
        userBId
      );

    expect(found).toBeNull();
  });

  it("lists only ideas belonging to the project and user", async () => {
    const ideaA =
      await createIdea({
        userId: userAId,
        projectId: projectAId,
        researchId: null,
        title: "User A Idea",
        description: "Description A",
        type: "other",
      });

    await createIdea({
      userId: userBId,
      projectId: projectBId,
      researchId: null,
      title: "User B Idea",
      description: "Description B",
      type: "other",
    });

    const ideas =
      await findIdeasByProjectId(
        projectAId,
        userAId
      );

    expect(
      ideas.some(
        (idea) =>
          idea.id === ideaA.id
      )
    ).toBe(true);

    expect(
      ideas.every(
        (idea) =>
          idea.projectId ===
          projectAId
      )
    ).toBe(true);

    const unauthorized =
      await findIdeasByProjectId(
        projectAId,
        userBId
      );

    expect(unauthorized).toEqual([]);
  });

  it("updates selected idea fields and preserves the others", async () => {
    const idea = await createIdea({
      userId: userAId,
      projectId: projectAId,
      researchId: null,
      title: "Original Title",
      description:
        "Original Description",
      type: "other",
    });

    const updated =
      await updateIdea({
        id: idea.id,
        userId: userAId,
        title: "Updated Title",
        status: "generated",
      });

    expect(updated.title).toBe(
      "Updated Title"
    );

    expect(updated.description).toBe(
      "Original Description"
    );

    expect(updated.type).toBe(
      "other"
    );

    expect(updated.status).toBe(
      "generated"
    );
  });

  it("does not allow another user to update an idea", async () => {
    const idea = await createIdea({
      userId: userAId,
      projectId: projectAId,
      researchId: null,
      title: "Protected Idea",
      description: "Protected",
      type: "other",
    });

    await expect(
      updateIdea({
        id: idea.id,
        userId: userBId,
        title: "Unauthorized",
      })
    ).rejects.toThrow(
      "Idea not found."
    );

    const unchanged =
      await findIdeaById(
        idea.id,
        userAId
      );

    expect(unchanged?.title).toBe(
      "Protected Idea"
    );
  });

  it("deletes an idea owned by the user", async () => {
    const idea = await createIdea({
      userId: userAId,
      projectId: projectAId,
      researchId: null,
      title: "Delete Idea",
      description: "Delete description",
      type: "other",
    });

    await deleteIdea(
      idea.id,
      userAId
    );

    const found =
      await findIdeaById(
        idea.id,
        userAId
      );

    expect(found).toBeNull();
  });

  it("does not allow another user to delete an idea", async () => {
    const idea = await createIdea({
      userId: userAId,
      projectId: projectAId,
      researchId: null,
      title: "Protected Delete",
      description:
        "Protected delete description",
      type: "other",
    });

    await expect(
      deleteIdea(
        idea.id,
        userBId
      )
    ).rejects.toThrow(
      "Idea not found."
    );

    const stillExists =
      await findIdeaById(
        idea.id,
        userAId
      );

    expect(
      stillExists
    ).not.toBeNull();
  });
});