import { Pool } from "pg";

import { env } from "../../src/config/env.js";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  name: string | null;
  createdAt: Date;
  updatedAt: Date;
  emailVerifiedAt: Date | null;
}

export interface CreateUserInput {
  email: string;
  passwordHash: string;
  name?: string | null;
}

export async function createUser(
  input: CreateUserInput
): Promise<UserRecord> {
  const result = await pool.query(
    `
      INSERT INTO users (
        email,
        password_hash,
        name
      )
      VALUES ($1, $2, $3)
      RETURNING
        id,
        email,
        password_hash,
        name,
        created_at,
        updated_at,
        email_verified_at
    `,
    [
      input.email,
      input.passwordHash,
      input.name ?? null,
    ]
  );

  return mapRowToUser(result.rows[0]);
}

export async function findUserByEmail(
  email: string
): Promise<UserRecord | null> {
  const result = await pool.query(
    `
      SELECT
        id,
        email,
        password_hash,
        name,
        created_at,
        updated_at,
        email_verified_at
      FROM users
      WHERE email = $1
    `,
    [email]
  );

  if (result.rowCount === 0) {
    return null;
  }

  return mapRowToUser(result.rows[0]);
}

export async function findUserById(
  id: string
): Promise<UserRecord | null> {
  const result = await pool.query(
    `
      SELECT
        id,
        email,
        password_hash,
        name,
        created_at,
        updated_at,
        email_verified_at
      FROM users
      WHERE id = $1
    `,
    [id]
  );

  if (result.rowCount === 0) {
    return null;
  }

  return mapRowToUser(result.rows[0]);
}

export async function deleteUser(
  id: string
): Promise<void> {
  await pool.query(
    `
      DELETE FROM users
      WHERE id = $1
    `,
    [
      id,
    ]
  );
}

function mapRowToUser(
  row: any
): UserRecord {
  return {
    id: String(row.id),
    email: row.email,
    passwordHash: row.password_hash,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    emailVerifiedAt: row.email_verified_at
  };
}