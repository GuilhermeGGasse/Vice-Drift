import "dotenv/config";

import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from "vitest";

import { buildServer } from "../../src/server.js";

import {
  createUser,
  deleteUser,
} from "../../services/auth/user.repository.js";

import {
  createProject,
  deleteProject,
} from "../../domains/projects/project.repository.js";

const server = buildServer();

let userAId: string;
let userBId: string;

let tokenA: string;
let tokenB: string;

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
  await server.ready();

  const uniqueSuffix = Date.now();

  const userA = await createUser({
    email: `project-routes-a-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Project Routes Test A",
  });

  const userB = await createUser({
    email: `project-routes-b-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Project Routes Test B",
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

afterAll(async () => {
  for (const project of createdProjectIds) {
    try {
      await deleteProject(
        project.id,
        project.userId
      );
    } catch {
      // Pode já ter sido removido
      // durante o próprio teste.
    }
  }

  if (userAId) {
    await deleteUser(userAId);
  }

  if (userBId) {
    await deleteUser(userBId);
  }

  await server.close();
});

describe("project.routes", () => {
  it("requires authentication to create a project", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/projects",
      payload: {
        name: "Unauthorized Project",
      },
    });

    expect(response.statusCode).toBe(401);
  });

  it("creates a project for the authenticated user", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/projects",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        name: "  Route Project  ",
      },
    });

    expect(response.statusCode).toBe(201);

    const body = response.json();

    expect(body.name).toBe(
      "Route Project"
    );

    expect(body.id).toEqual(
      expect.any(String)
    );

    createdProjectIds.push({
      id: body.id,
      userId: userAId,
    });
  });

  it("returns 400 when creating a project with an empty name", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/projects",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        name: "   ",
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error: "Project name is required.",
    });
  });

  it("lists only projects belonging to the authenticated user", async () => {
    const projectA =
      await createTestProject(
        userAId,
        "User A Route Project"
      );

    await createTestProject(
      userBId,
      "User B Route Project"
    );

    const response = await server.inject({
      method: "GET",
      url: "/projects",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(response.statusCode).toBe(200);

    const body = response.json();

    expect(Array.isArray(body)).toBe(true);

    expect(
      body.some(
        (project: {
          id: string;
        }) =>
          project.id === projectA.id
      )
    ).toBe(true);

    const userBProjects =
      await server.inject({
        method: "GET",
        url: "/projects",
        headers: {
          authorization: `Bearer ${tokenB}`,
        },
      });

    const userBBody =
      userBProjects.json();

    const userBIds = new Set(
      userBBody.map(
        (project: {
          id: string;
        }) => project.id
      )
    );

    expect(
      body.every(
        (project: {
          id: string;
        }) =>
          !userBIds.has(project.id)
      )
    ).toBe(true);
  });

  it("retrieves an owned project by id", async () => {
    const project =
      await createTestProject(
        userAId,
        "Owned Route Project"
      );

    const response = await server.inject({
      method: "GET",
      url: `/projects/${project.id}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(response.statusCode).toBe(200);

    expect(response.json()).toMatchObject({
      id: project.id,
      name: "Owned Route Project",
    });
  });

  it("returns 404 when another user tries to retrieve the project", async () => {
    const project =
      await createTestProject(
        userAId,
        "Private Route Project"
      );

    const response = await server.inject({
      method: "GET",
      url: `/projects/${project.id}`,
      headers: {
        authorization: `Bearer ${tokenB}`,
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error: "Project not found.",
    });
  });

  it("returns 404 for a nonexistent project", async () => {
    const response = await server.inject({
      method: "GET",
      url: "/projects/999999999",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error: "Project not found.",
    });
  });

  it("updates an owned project", async () => {
    const project =
      await createTestProject(
        userAId,
        "Before Route Update"
      );

    const response = await server.inject({
      method: "PATCH",
      url: `/projects/${project.id}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        name: "  After Route Update  ",
      },
    });

    expect(response.statusCode).toBe(200);

    expect(response.json()).toMatchObject({
      id: project.id,
      name: "After Route Update",
    });
  });

  it("returns 400 when updating with an empty name", async () => {
    const project =
      await createTestProject(
        userAId,
        "Valid Route Name"
      );

    const response = await server.inject({
      method: "PATCH",
      url: `/projects/${project.id}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        name: "   ",
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error: "Project name is required.",
    });
  });

  it("does not allow another user to update the project", async () => {
    const project =
      await createTestProject(
        userAId,
        "Protected Route Update"
      );

    const response = await server.inject({
      method: "PATCH",
      url: `/projects/${project.id}`,
      headers: {
        authorization: `Bearer ${tokenB}`,
      },
      payload: {
        name: "Unauthorized",
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error: "Project not found.",
    });
  });

  it("deletes an owned project", async () => {
    const project =
      await createTestProject(
        userAId,
        "Route Delete Project"
      );

    const response = await server.inject({
      method: "DELETE",
      url: `/projects/${project.id}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(response.statusCode).toBe(204);

    const getResponse =
      await server.inject({
        method: "GET",
        url: `/projects/${project.id}`,
        headers: {
          authorization: `Bearer ${tokenA}`,
        },
      });

    expect(
      getResponse.statusCode
    ).toBe(404);
  });

  it("does not allow another user to delete the project", async () => {
    const project =
      await createTestProject(
        userAId,
        "Protected Route Delete"
      );

    const response = await server.inject({
      method: "DELETE",
      url: `/projects/${project.id}`,
      headers: {
        authorization: `Bearer ${tokenB}`,
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error: "Project not found.",
    });

    const ownerResponse =
      await server.inject({
        method: "GET",
        url: `/projects/${project.id}`,
        headers: {
          authorization: `Bearer ${tokenA}`,
        },
      });

    expect(
      ownerResponse.statusCode
    ).toBe(200);
  });

  it("requires authentication to list projects", async () => {
    const response = await server.inject({
      method: "GET",
      url: "/projects",
    });

    expect(response.statusCode).toBe(401);
  });

  it("requires authentication to update a project", async () => {
    const response = await server.inject({
      method: "PATCH",
      url: "/projects/1",
      payload: {
        name: "Unauthorized",
      },
    });

    expect(response.statusCode).toBe(401);
  });

  it("requires authentication to delete a project", async () => {
    const response = await server.inject({
      method: "DELETE",
      url: "/projects/1",
    });

    expect(response.statusCode).toBe(401);
  });
});