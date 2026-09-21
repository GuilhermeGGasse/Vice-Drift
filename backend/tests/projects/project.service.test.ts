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
  deleteProject,
} from "../../domains/projects/project.repository.js";

import {
  createProjectService,
  deleteProjectService,
  getAllProjects,
  getProjectById,
  updateProjectService,
} from "../../domains/projects/project.service.js";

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
  const project =
    await createProjectService({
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
    email: `project-service-a-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Project Service Test A",
  });

  const userB = await createUser({
    email: `project-service-b-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Project Service Test B",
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
      // Pode já ter sido deletado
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

describe("project.service", () => {
  it("creates a project and trims its name", async () => {
    const project =
      await createTestProject(
        userAId,
        "  Trimmed Project  "
      );

    expect(project.name).toBe(
      "Trimmed Project"
    );
  });

  it("rejects creation with an empty project name", async () => {
    await expect(
      createProjectService({
        userId: userAId,
        name: "   ",
      })
    ).rejects.toThrow(
      "Project name is required."
    );
  });

  it("lists only projects belonging to the user", async () => {
    const projectA =
      await createTestProject(
        userAId,
        "Service User A Project"
      );

    await createTestProject(
      userBId,
      "Service User B Project"
    );

    const projects =
      await getAllProjects(
        userAId
      );

    expect(
      projects.some(
        (project) =>
          project.id === projectA.id
      )
    ).toBe(true);

    const otherUserProjects =
      await getAllProjects(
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

  it("retrieves a project owned by the user", async () => {
    const project =
      await createTestProject(
        userAId,
        "Owned Project"
      );

    const found =
      await getProjectById(
        project.id,
        userAId
      );

    expect(found).not.toBeNull();

    expect(found?.id).toBe(
      project.id
    );
  });

  it("returns null when another user tries to retrieve the project", async () => {
    const project =
      await createTestProject(
        userAId,
        "Private Service Project"
      );

    const found =
      await getProjectById(
        project.id,
        userBId
      );

    expect(found).toBeNull();
  });

  it("updates a project and trims the new name", async () => {
    const project =
      await createTestProject(
        userAId,
        "Before Update"
      );

    const updated =
      await updateProjectService({
        id: project.id,
        userId: userAId,
        name: "  After Update  ",
      });

    expect(updated.name).toBe(
      "After Update"
    );
  });

  it("rejects update with an empty project name", async () => {
    const project =
      await createTestProject(
        userAId,
        "Valid Name"
      );

    await expect(
      updateProjectService({
        id: project.id,
        userId: userAId,
        name: "   ",
      })
    ).rejects.toThrow(
      "Project name is required."
    );
  });

  it("does not allow another user to update the project", async () => {
    const project =
      await createTestProject(
        userAId,
        "Protected Service Update"
      );

    await expect(
      updateProjectService({
        id: project.id,
        userId: userBId,
        name: "Unauthorized",
      })
    ).rejects.toThrow(
      `Project not found: ${project.id}`
    );
  });

  it("deletes a project owned by the user", async () => {
    const project =
      await createTestProject(
        userAId,
        "Service Delete Project"
      );

    await deleteProjectService(
      project.id,
      userAId
    );

    const found =
      await getProjectById(
        project.id,
        userAId
      );

    expect(found).toBeNull();
  });

  it("does not allow another user to delete the project", async () => {
    const project =
      await createTestProject(
        userAId,
        "Protected Service Delete"
      );

    await expect(
      deleteProjectService(
        project.id,
        userBId
      )
    ).rejects.toThrow(
      `Project not found: ${project.id}`
    );

    const stillExists =
      await getProjectById(
        project.id,
        userAId
      );

    expect(
      stillExists
    ).not.toBeNull();
  });
});