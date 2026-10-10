import "dotenv/config";

import {
  afterAll,
  describe,
  expect,
  it,
} from "vitest";

import {
  getAuthUserById,
  loginUser,
  registerUser,
} from "../../services/auth/auth.service.js";

import {
  deleteUser,
  findUserByEmail,
} from "../../services/auth/user.repository.js";

import {
  findAllProjects,
  deleteProject,
} from "../../domains/projects/project.repository.js";

const createdUserIds: string[] = [];

afterAll(async () => {
  for (const userId of createdUserIds) {
    const projects = await findAllProjects(userId);

    for (const project of projects) {
      await deleteProject(project.id, userId);
    }

    await deleteUser(userId);
  }
});

describe("auth.service", () => {
  it("registers a user and normalizes email and name", async () => {
    const uniqueSuffix = Date.now();

    const user = await registerUser({
      email:
        `  Auth-Service-${uniqueSuffix}@Example.com  `,
      password: "password123",
      name: "  Test User  ",
    });

    createdUserIds.push(user.id);

    expect(user.email).toBe(
      `auth-service-${uniqueSuffix}@example.com`
    );

    expect(user.name).toBe("Test User");

    const persisted =
      await findUserByEmail(user.email);

    expect(persisted).not.toBeNull();

    expect(persisted?.passwordHash).toBeTruthy();

    expect(persisted?.passwordHash).not.toBe(
      "password123"
    );
    //teste para ver se um projeto é criado assim que um usuario é cadastrado.
    const projects = await findAllProjects(user.id);

    expect(projects).toHaveLength(1);
    expect(projects[0].name).toBe("Meu primeiro projeto");
  });

  it("rejects registration with an empty email", async () => {
    await expect(
      registerUser({
        email: "   ",
        password: "password123",
      })
    ).rejects.toThrow(
      "Email is required."
    );
  });

  it("rejects registration with an empty password", async () => {
    await expect(
      registerUser({
        email: "test@example.com",
        password: "",
      })
    ).rejects.toThrow(
      "Password is required."
    );
  });

  it("rejects passwords shorter than 8 characters", async () => {
    await expect(
      registerUser({
        email: "test@example.com",
        password: "1234567",
      })
    ).rejects.toThrow(
      "Password must have at least 8 characters."
    );
  });

  it("rejects duplicate email registration", async () => {
    const uniqueSuffix = Date.now();

    const email =
      `auth-duplicate-${uniqueSuffix}@example.com`;

    const user = await registerUser({
      email,
      password: "password123",
    });

    createdUserIds.push(user.id);

    await expect(
      registerUser({
        email: email.toUpperCase(),
        password: "anotherPassword123",
      })
    ).rejects.toThrow(
      "Email already registered."
    );
  });

  it("logs in with valid credentials", async () => {
    const uniqueSuffix = Date.now();

    const email =
      `auth-login-${uniqueSuffix}@example.com`;

    const password = "password123";

    const registered = await registerUser({
      email,
      password,
      name: "Login User",
    });

    createdUserIds.push(registered.id);

    const loggedIn = await loginUser({
      email: email.toUpperCase(),
      password,
    });

    expect(loggedIn).toEqual({
      id: registered.id,
      email,
      name: "Login User",
    });
  });

  it("rejects login with an incorrect password", async () => {
    const uniqueSuffix = Date.now();

    const email =
      `auth-wrong-password-${uniqueSuffix}@example.com`;

    const user = await registerUser({
      email,
      password: "password123",
    });

    createdUserIds.push(user.id);

    await expect(
      loginUser({
        email,
        password: "wrong-password",
      })
    ).rejects.toThrow(
      "Invalid email or password."
    );
  });

  it("rejects login for a nonexistent user", async () => {
    await expect(
      loginUser({
        email:
          `missing-${Date.now()}@example.com`,
        password: "password123",
      })
    ).rejects.toThrow(
      "Invalid email or password."
    );
  });

  it("retrieves an authenticated user by id", async () => {
    const uniqueSuffix = Date.now();

    const registered = await registerUser({
      email:
        `auth-by-id-${uniqueSuffix}@example.com`,
      password: "password123",
      name: "By Id User",
    });

    createdUserIds.push(registered.id);

    const user =
      await getAuthUserById(
        registered.id
      );

    expect(user).toEqual(registered);
  });

  it("returns null for an unknown user id", async () => {
    const user =
      await getAuthUserById(
        "999999999"
      );

    expect(user).toBeNull();
  });
});