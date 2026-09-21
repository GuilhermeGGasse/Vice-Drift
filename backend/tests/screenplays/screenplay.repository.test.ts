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
  createIdea,
} from "../../domains/ideas/idea.repository.js";

import {
  createScreenplay,
  deleteScreenplay,
  findScreenplayById,
  findScreenplaysByProjectId,
  updateScreenplay,
} from "../../domains/screenplays/screenplay.repository.js";

const cleanupPool = new Pool({
  connectionString: env.DATABASE_URL,
});

let userAId: string;
let userBId: string;

let projectAId: string;
let projectBId: string;

let ideaAId: string;

beforeAll(async () => {
  const uniqueSuffix = Date.now();

  const userA = await createUser({
    email: `screenplay-repository-a-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Screenplay Repository Test A",
  });

  const userB = await createUser({
    email: `screenplay-repository-b-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Screenplay Repository Test B",
  });

  userAId = userA.id;
  userBId = userB.id;

  const projectA = await createProject({
    userId: userAId,
    name: "Screenplay Repository Project A",
  });

  const projectB = await createProject({
    userId: userBId,
    name: "Screenplay Repository Project B",
  });

  projectAId = projectA.id;
  projectBId = projectB.id;

  const ideaA = await createIdea({
    userId: userAId,
    projectId: projectAId,
    researchId: null,
    title: "Screenplay Source Idea",
    description: "Source idea description",
    type: "other",
  });

  ideaAId = ideaA.id;
});

afterAll(async () => {
  await cleanupPool.query(
    `
      DELETE FROM screenplays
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
      DELETE FROM ideas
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

describe("screenplay.repository", () => {
  it("creates a screenplay without an idea", async () => {
    const screenplay =
      await createScreenplay({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "Manual Screenplay",
        content: "Manual screenplay content",
      });

    expect(screenplay.projectId).toBe(
      projectAId
    );

    expect(screenplay.ideaId).toBeNull();

    expect(screenplay.title).toBe(
      "Manual Screenplay"
    );

    expect(screenplay.content).toBe(
      "Manual screenplay content"
    );

    expect(screenplay.status).toBe(
      "draft"
    );
  });

  it("creates a screenplay linked to an owned idea from the same project", async () => {
    const screenplay =
      await createScreenplay({
        userId: userAId,
        projectId: projectAId,
        ideaId: ideaAId,
        title: "Idea Screenplay",
        content:
          "Screenplay based on an idea",
      });

    expect(screenplay.projectId).toBe(
      projectAId
    );

    expect(screenplay.ideaId).toBe(
      ideaAId
    );
  });

  it("does not allow screenplay creation for another user's project", async () => {
    await expect(
      createScreenplay({
        userId: userAId,
        projectId: projectBId,
        ideaId: null,
        title: "Unauthorized Project",
        content: "Should fail",
      })
    ).rejects.toThrow(
      "Project or idea not found or not owned by user."
    );
  });

  it("does not allow screenplay creation using another user's idea", async () => {
    const ideaB = await createIdea({
      userId: userBId,
      projectId: projectBId,
      researchId: null,
      title: "User B Idea",
      description: "Private idea",
      type: "other",
    });

    await expect(
      createScreenplay({
        userId: userAId,
        projectId: projectAId,
        ideaId: ideaB.id,
        title: "Unauthorized Idea",
        content: "Should fail",
      })
    ).rejects.toThrow(
      "Project or idea not found or not owned by user."
    );
  });

  it("does not allow an idea from another project", async () => {
    const secondProject =
      await createProject({
        userId: userAId,
        name: "Second Screenplay Project",
      });

    try {
      await expect(
        createScreenplay({
          userId: userAId,
          projectId: secondProject.id,
          ideaId: ideaAId,
          title: "Wrong Project Idea",
          content: "Should fail",
        })
      ).rejects.toThrow(
        "Project or idea not found or not owned by user."
      );
    } finally {
      await deleteProject(
        secondProject.id,
        userAId
      );
    }
  });

  it("retrieves a screenplay owned by the user", async () => {
    const screenplay =
      await createScreenplay({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "Lookup Screenplay",
        content: "Lookup content",
      });

    const found =
      await findScreenplayById(
        screenplay.id,
        userAId
      );

    expect(found).not.toBeNull();

    expect(found?.id).toBe(
      screenplay.id
    );
  });

  it("does not expose a screenplay to another user", async () => {
    const screenplay =
      await createScreenplay({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "Private Screenplay",
        content: "Private content",
      });

    const found =
      await findScreenplayById(
        screenplay.id,
        userBId
      );

    expect(found).toBeNull();
  });

  it("lists only screenplays belonging to the project and user", async () => {
    const screenplayA =
      await createScreenplay({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "User A Screenplay",
        content: "User A content",
      });

    await createScreenplay({
      userId: userBId,
      projectId: projectBId,
      ideaId: null,
      title: "User B Screenplay",
      content: "User B content",
    });

    const screenplays =
      await findScreenplaysByProjectId(
        projectAId,
        userAId
      );

    expect(
      screenplays.some(
        (screenplay) =>
          screenplay.id ===
          screenplayA.id
      )
    ).toBe(true);

    expect(
      screenplays.every(
        (screenplay) =>
          screenplay.projectId ===
          projectAId
      )
    ).toBe(true);

    const unauthorized =
      await findScreenplaysByProjectId(
        projectAId,
        userBId
      );

    expect(unauthorized).toEqual([]);
  });

  it("updates selected screenplay fields and preserves the others", async () => {
    const screenplay =
      await createScreenplay({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "Original Title",
        content: "Original Content",
      });

    const updated =
      await updateScreenplay({
        id: screenplay.id,
        userId: userAId,
        title: "Updated Title",
        status: "generated",
      });

    expect(updated.title).toBe(
      "Updated Title"
    );

    expect(updated.content).toBe(
      "Original Content"
    );

    expect(updated.status).toBe(
      "generated"
    );
  });

  it("does not allow another user to update a screenplay", async () => {
    const screenplay =
      await createScreenplay({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "Protected Screenplay",
        content: "Protected content",
      });

    await expect(
      updateScreenplay({
        id: screenplay.id,
        userId: userBId,
        title: "Unauthorized",
      })
    ).rejects.toThrow(
      "Screenplay not found."
    );

    const unchanged =
      await findScreenplayById(
        screenplay.id,
        userAId
      );

    expect(unchanged?.title).toBe(
      "Protected Screenplay"
    );
  });

  it("deletes a screenplay owned by the user", async () => {
    const screenplay =
      await createScreenplay({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "Delete Screenplay",
        content: "Delete content",
      });

    await deleteScreenplay(
      screenplay.id,
      userAId
    );

    const found =
      await findScreenplayById(
        screenplay.id,
        userAId
      );

    expect(found).toBeNull();
  });

  it("does not allow another user to delete a screenplay", async () => {
    const screenplay =
      await createScreenplay({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "Protected Delete",
        content: "Protected content",
      });

    await expect(
      deleteScreenplay(
        screenplay.id,
        userBId
      )
    ).rejects.toThrow(
      "Screenplay not found."
    );

    const stillExists =
      await findScreenplayById(
        screenplay.id,
        userAId
      );

    expect(
      stillExists
    ).not.toBeNull();
  });
});