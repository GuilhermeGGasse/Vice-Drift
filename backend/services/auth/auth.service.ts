/*import {
  createUser,
  findUserByEmail,
  findUserById,
} from "./user.repository.js";

import {
  hashPassword,
  verifyPassword,
} from "./password.js";

export interface RegisterInput {
  email: string;
  password: string;
  name?: string | null;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
}

export async function registerUser(
  input: RegisterInput
): Promise<AuthUser> {
  const email = input.email
    .trim()
    .toLowerCase();

  const password = input.password;

  const name =
    input.name?.trim() || null;

  if (!email) {
    throw new Error(
      "Email is required."
    );
  }

  if (!password) {
    throw new Error(
      "Password is required."
    );
  }

  if (password.length < 8) {
    throw new Error(
      "Password must have at least 8 characters."
    );
  }

  const existingUser =
    await findUserByEmail(email);

  if (existingUser) {
    throw new Error(
      "Email already registered."
    );
  }

  const passwordHash =
    await hashPassword(password);

  const user = await createUser({
    email,
    passwordHash,
    name,
  });

  return {
    id: user.id,
    email: user.email,
    name: user.name,
  };
}

export async function loginUser(
  input: LoginInput
): Promise<AuthUser> {
  const email = input.email
    .trim()
    .toLowerCase();

  const password = input.password;

  if (!email || !password) {
    throw new Error(
      "Invalid email or password."
    );
  }

  const user =
    await findUserByEmail(email);

  if (!user) {
    throw new Error(
      "Invalid email or password."
    );
  }

  const validPassword =
    await verifyPassword(
      user.passwordHash,
      password
    );

  if (!validPassword) {
    throw new Error(
      "Invalid email or password."
    );
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
  };
}

export async function getAuthUserById(
  id: string
): Promise<AuthUser | null> {
  const user = await findUserById(id);

  if (!user) {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
  };
}*/

//auth.service.ts do backend

import {
  createUser,
  deleteUser,
  findUserByEmail,
  findUserById,
} from "./user.repository.js";

import { createProject } from "../../domains/projects/project.repository.js";

import {
  hashPassword,
  verifyPassword,
} from "./password.js";

export interface RegisterInput {
  email: string;
  password: string;
  name?: string | null;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
}

export async function registerUser(
  input: RegisterInput
): Promise<AuthUser> {
  const email = input.email
    .trim()
    .toLowerCase();

  const password = input.password;

  const name =
    input.name?.trim() || null;

  if (!email) {
    throw new Error(
      "Email is required."
    );
  }

  if (!password) {
    throw new Error(
      "Password is required."
    );
  }

  if (password.length < 8) {
    throw new Error(
      "Password must have at least 8 characters."
    );
  }

  const existingUser =
    await findUserByEmail(email);

  if (existingUser) {
    throw new Error(
      "Email already registered."
    );
  }

  const passwordHash =
    await hashPassword(password);

  const user = await createUser({
    email,
    passwordHash,
    name,
  });

  try {
    await createProject({
      userId: user.id,
      name: "Projeto 1",
    });
  } catch (projectError) {
    try {
      await deleteUser(user.id);
    } catch (rollbackError) {
      throw new Error(
        `Default project creation failed (${String(projectError)}), ` +
        `and user cleanup also failed (${String(rollbackError)}).`
      );
    }

    throw projectError;
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
  };
}

export async function loginUser(
  input: LoginInput
): Promise<AuthUser> {
  const email = input.email
    .trim()
    .toLowerCase();

  const password = input.password;

  if (!email || !password) {
    throw new Error(
      "Invalid email or password."
    );
  }

  const user =
    await findUserByEmail(email);

  if (!user) {
    throw new Error(
      "Invalid email or password."
    );
  }

  const validPassword =
    await verifyPassword(
      user.passwordHash,
      password
    );

  if (!validPassword) {
    throw new Error(
      "Invalid email or password."
    );
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
  };
}

export async function getAuthUserById(
  id: string
): Promise<AuthUser | null> {
  const user = await findUserById(id);

  if (!user) {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
  };
}
