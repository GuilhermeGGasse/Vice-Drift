import "dotenv/config";

import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from "vitest";

import {
  createUser,
  deleteUser,
} from "../../services/auth/user.repository.js";

import {
  createProject,
  deleteProject,
  findAllProjects,
  findProjectById,
  updateProject,
} from "../../domains/projects/project.repository.js";

let userAId: string;
let userBId: string;

const createdProjectIds: {
  id: string;
  userId: string;
}[] = [];

async function createTestProject(
  userId: string,
  name: string
) {
  const project = await createProject({
    userId,
    name,
  });

  createdProjectIds.push({
    id: project.id,
    userId,
  });

  return project;
}

beforeAll(async () => {
  const uniqueSuffix = Date.now();

  const userA = await createUser({
    email: `project-repository-a-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Project Repository Test A",
  });

  const userB = await createUser({
    email: `project-repository-b-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Project Repository Test B",
  });

  userAId = userA.id;
  userBId = userB.id;
});

afterAll(async () => {
  for (const project of createdProjectIds) {
    try {
      await deleteProject(
        project.id,
        project.userId
      );
    } catch {
      // O projeto pode já ter sido removido
      // durante o próprio teste.
    }
  }

  if (userAId) {
    await deleteUser(userAId);
  }

  if (userBId) {
    await deleteUser(userBId);
  }
});

describe("project.repository", () => {
  it("creates and retrieves a project for the owning user", async () => {
    const project = await createTestProject(
      userAId,
      "Test Project"
    );

    expect(project.name).toBe(
      "Test Project"
    );

    const found =
      await findProjectById(
        project.id,
        userAId
      );

    expect(found).not.toBeNull();

    expect(found?.id).toBe(
      project.id
    );

    expect(found?.name).toBe(
      "Test Project"
    );
  });

  it("does not expose a project to another user", async () => {
    const project = await createTestProject(
      userAId,
      "Private Project"
    );

    const found =
      await findProjectById(
        project.id,
        userBId
      );

    expect(found).toBeNull();
  });

  it("lists only projects belonging to the user", async () => {
    const projectA =
      await createTestProject(
        userAId,
        "User A Project"
      );

    await createTestProject(
      userBId,
      "User B Project"
    );

    const projects =
      await findAllProjects(
        userAId
      );

    expect(
      projects.some(
        (project) =>
          project.id === projectA.id
      )
    ).toBe(true);

    const otherUserProjects =
      await findAllProjects(
        userBId
      );

    const otherUserIds = new Set(
      otherUserProjects.map(
        (project) => project.id
      )
    );

    expect(
      projects.every(
        (project) =>
          !otherUserIds.has(project.id)
      )
    ).toBe(true);
  });

  it("updates a project owned by the user", async () => {
    const project = await createTestProject(
      userAId,
      "Original Name"
    );

    const updated =
      await updateProject({
        id: project.id,
        userId: userAId,
        name: "Updated Name",
      });

    expect(updated.id).toBe(
      project.id
    );

    expect(updated.name).toBe(
      "Updated Name"
    );

    expect(
      updated.updatedAt.getTime()
    ).toBeGreaterThanOrEqual(
      project.updatedAt.getTime()
    );
  });

  it("does not allow another user to update a project", async () => {
    const project = await createTestProject(
      userAId,
      "Protected Project"
    );

    await expect(
      updateProject({
        id: project.id,
        userId: userBId,
        name: "Unauthorized Update",
      })
    ).rejects.toThrow(
      `Project not found: ${project.id}`
    );

    const unchanged =
      await findProjectById(
        project.id,
        userAId
      );

    expect(unchanged?.name).toBe(
      "Protected Project"
    );
  });

  it("deletes a project owned by the user", async () => {
    const project = await createTestProject(
      userAId,
      "Project To Delete"
    );

    await deleteProject(
      project.id,
      userAId
    );

    const found =
      await findProjectById(
        project.id,
        userAId
      );

    expect(found).toBeNull();
  });

  it("does not allow another user to delete a project", async () => {
    const project = await createTestProject(
      userAId,
      "Protected Delete"
    );

    await expect(
      deleteProject(
        project.id,
        userBId
      )
    ).rejects.toThrow(
      `Project not found: ${project.id}`
    );

    const stillExists =
      await findProjectById(
        project.id,
        userAId
      );

    expect(
      stillExists
    ).not.toBeNull();
  });
});