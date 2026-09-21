import { Pool } from "pg";

import { env } from "../../src/config/env.js";

import type {
  CreateProjectInput,
  Project,
  UpdateProjectInput,
} from "./project.types.js";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

export async function createProject(
  input: CreateProjectInput
): Promise<Project> {
  const result = await pool.query(
    `
      INSERT INTO projects (
        name,
        user_id
      )
      VALUES ($1, $2)
      RETURNING
        id,
        name,
        created_at,
        updated_at
    `,
    [
      input.name,
      input.userId,
    ]
  );

  return mapRowToProject(result.rows[0]);
}

export async function findProjectById(
  id: string,
  userId: string
): Promise<Project | null> {
  const result = await pool.query(
    `
      SELECT
        id,
        name,
        created_at,
        updated_at
      FROM projects
      WHERE id = $1
        AND user_id = $2
    `,
    [
      id,
      userId,
    ]
  );

  if (result.rowCount === 0) {
    return null;
  }

  return mapRowToProject(result.rows[0]);
}

export async function findAllProjects(
  userId: string
): Promise<Project[]> {
  const result = await pool.query(
    `
      SELECT
        id,
        name,
        created_at,
        updated_at
      FROM projects
      WHERE user_id = $1
      ORDER BY updated_at DESC
    `,
    [userId]
  );

  return result.rows.map(mapRowToProject);
}

export async function updateProject(
  input: UpdateProjectInput
): Promise<Project> {
  const result = await pool.query(
    `
      UPDATE projects
      SET
        name = $3,
        updated_at = NOW()
      WHERE id = $1
        AND user_id = $2
      RETURNING
        id,
        name,
        created_at,
        updated_at
    `,
    [
      input.id,
      input.userId,
      input.name,
    ]
  );

  if (result.rowCount === 0) {
    throw new Error(
      `Project not found: ${input.id}`
    );
  }

  return mapRowToProject(result.rows[0]);
}

export async function deleteProject(
  id: string,
  userId: string
): Promise<void> {
  const result = await pool.query(
    `
      DELETE FROM projects
      WHERE id = $1
        AND user_id = $2
    `,
    [
      id,
      userId,
    ]
  );

  if (result.rowCount === 0) {
    throw new Error(
      `Project not found: ${id}`
    );
  }
}

function mapRowToProject(
  row: any
): Project {
  return {
    id: String(row.id),
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}