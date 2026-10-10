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
  deleteUser,
  findUserByEmail,
} from "../../services/auth/user.repository.js";

import {
  findAllProjects,
  deleteProject,
} from "../../domains/projects/project.repository.js";

const server = buildServer();

const createdUserIds: string[] = [];

beforeAll(async () => {
  await server.ready();
});

afterAll(async () => {
  for (const userId of createdUserIds) {
    const projects = await findAllProjects(userId);

    for (const project of projects) {
      await deleteProject(project.id, userId);
    }

    await deleteUser(userId);
  }
});

describe("auth.routes", () => {
  it("registers a new user and returns a JWT", async () => {
    const uniqueSuffix = Date.now();

    const email =
      `auth-route-register-${uniqueSuffix}@example.com`;

    const response = await server.inject({
      method: "POST",
      url: "/auth/register",
      payload: {
        email,
        password: "password123",
        name: "Route User",
      },
    });

    expect(response.statusCode).toBe(201);

    const body = response.json();

    expect(body.user).toMatchObject({
      email,
      name: "Route User",
    });

    expect(body.token).toEqual(
      expect.any(String)
    );

    const persisted =
      await findUserByEmail(email);

    expect(persisted).not.toBeNull();

    // Verifica se um projeto é criado quando o usuário é cadastrado.
    if (persisted) {
      createdUserIds.push(persisted.id);

      const projects = await findAllProjects(persisted.id);

      expect(projects).toHaveLength(1);
      expect(projects[0].name).toBe("Meu primeiro projeto");
    }
  });

  it("returns 400 when register body is invalid", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/auth/register",
      payload: {
        email: "",
        password: "",
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error:
        "Email and password are required.",
    });
  });

  it("returns 400 when registration password is too short", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/auth/register",
      payload: {
        email:
          `short-${Date.now()}@example.com`,
        password: "1234567",
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error:
        "Password must have at least 8 characters.",
    });
  });

  it("returns 400 for duplicate registration", async () => {
    const uniqueSuffix = Date.now();

    const email =
      `auth-route-duplicate-${uniqueSuffix}@example.com`;

    const first = await server.inject({
      method: "POST",
      url: "/auth/register",
      payload: {
        email,
        password: "password123",
      },
    });

    expect(first.statusCode).toBe(201);

    const firstBody = first.json();

    createdUserIds.push(
      firstBody.user.id
    );

    const second = await server.inject({
      method: "POST",
      url: "/auth/register",
      payload: {
        email,
        password: "password456",
      },
    });

    expect(second.statusCode).toBe(400);

    expect(second.json()).toEqual({
      error: "Email already registered.",
    });
  });

  it("logs in with valid credentials", async () => {
    const uniqueSuffix = Date.now();

    const email =
      `auth-route-login-${uniqueSuffix}@example.com`;

    const password = "password123";

    const registerResponse =
      await server.inject({
        method: "POST",
        url: "/auth/register",
        payload: {
          email,
          password,
        },
      });

    const registered =
      registerResponse.json();

    createdUserIds.push(
      registered.user.id
    );

    const loginResponse =
      await server.inject({
        method: "POST",
        url: "/auth/login",
        payload: {
          email,
          password,
        },
      });

    expect(
      loginResponse.statusCode
    ).toBe(200);

    const body =
      loginResponse.json();

    expect(body.user.email).toBe(
      email
    );

    expect(body.token).toEqual(
      expect.any(String)
    );
  });

  it("returns 401 for incorrect credentials", async () => {
    const uniqueSuffix = Date.now();

    const email =
      `auth-route-wrong-${uniqueSuffix}@example.com`;

    const registerResponse =
      await server.inject({
        method: "POST",
        url: "/auth/register",
        payload: {
          email,
          password: "password123",
        },
      });

    createdUserIds.push(
      registerResponse.json().user.id
    );

    const response = await server.inject({
      method: "POST",
      url: "/auth/login",
      payload: {
        email,
        password: "incorrect-password",
      },
    });

    expect(response.statusCode).toBe(401);

    expect(response.json()).toEqual({
      error: "Invalid email or password.",
    });
  });

  it("returns the authenticated user through GET /auth/me", async () => {
    const uniqueSuffix = Date.now();

    const email =
      `auth-route-me-${uniqueSuffix}@example.com`;

    const registerResponse =
      await server.inject({
        method: "POST",
        url: "/auth/register",
        payload: {
          email,
          password: "password123",
          name: "Authenticated User",
        },
      });

    const registered =
      registerResponse.json();

    createdUserIds.push(
      registered.user.id
    );

    const response =
      await server.inject({
        method: "GET",
        url: "/auth/me",
        headers: {
          authorization:
            `Bearer ${registered.token}`,
        },
      });

    expect(response.statusCode).toBe(200);

    expect(response.json()).toEqual({
      id: registered.user.id,
      email,
      name: "Authenticated User",
    });
  });

  it("returns 401 for GET /auth/me without JWT", async () => {
    const response =
      await server.inject({
        method: "GET",
        url: "/auth/me",
      });

    expect(response.statusCode).toBe(401);
  });
});