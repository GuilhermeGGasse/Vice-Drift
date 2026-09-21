import { Pool } from "pg";

import { env } from "../../src/config/env.js";

import type {
  CreateIdeaInput,
  Idea,
  UpdateIdeaInput,
} from "./idea.types.js";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

export async function createIdea(
  input: CreateIdeaInput
): Promise<Idea> {
  const result = await pool.query(
    `
      INSERT INTO ideas (
        project_id,
        research_id,
        user_id,
        title,
        description,
        type,
        status
      )
      SELECT
        p.id,
        r.id,
        $3,
        $4,
        $5,
        $6,
        'draft'
      FROM projects p
      LEFT JOIN research r
        ON r.id = $2::bigint
        AND r.user_id = $3
        AND r.project_id = p.id
      WHERE p.id = $1
        AND p.user_id = $3
        AND (
          $2::bigint IS NULL
          OR r.id IS NOT NULL
        )
      RETURNING
        id,
        project_id,
        research_id,
        title,
        description,
        type,
        status,
        created_at,
        updated_at
    `,
    [
      input.projectId,
      input.researchId ?? null,
      input.userId,
      input.title,
      input.description,
      input.type ?? "other",
    ]
  );

  if (result.rowCount === 0) {
    throw new Error(
      "Project or research not found or not owned by user."
    );
  }

  return mapRowToIdea(result.rows[0]);
}

export async function findIdeaById(
  id: string,
  userId: string
): Promise<Idea | null> {
  const result = await pool.query(
    `
      SELECT
        id,
        project_id,
        research_id,
        title,
        description,
        type,
        status,
        created_at,
        updated_at
      FROM ideas
      WHERE id = $1
        AND user_id = $2
    `,
    [
      id,
      userId,
    ]
  );

  if (result.rows.length === 0) {
    return null;
  }

  return mapRowToIdea(result.rows[0]);
}

export async function findIdeasByProjectId(
  projectId: string,
  userId: string
): Promise<Idea[]> {
  const result = await pool.query(
    `
      SELECT
        id,
        project_id,
        research_id,
        title,
        description,
        type,
        status,
        created_at,
        updated_at
      FROM ideas
      WHERE project_id = $1
        AND user_id = $2
      ORDER BY created_at DESC
    `,
    [
      projectId,
      userId,
    ]
  );

  return result.rows.map(mapRowToIdea);
}

export async function updateIdea(
  input: UpdateIdeaInput
): Promise<Idea> {
  const currentIdea = await findIdeaById(
    input.id,
    input.userId
  );

  if (!currentIdea) {
    throw new Error("Idea not found.");
  }

  const result = await pool.query(
    `
      UPDATE ideas
      SET
        title = $3,
        description = $4,
        type = $5,
        status = $6,
        updated_at = NOW()
      WHERE id = $1
        AND user_id = $2
      RETURNING
        id,
        project_id,
        research_id,
        title,
        description,
        type,
        status,
        created_at,
        updated_at
    `,
    [
      input.id,
      input.userId,
      input.title ?? currentIdea.title,
      input.description ?? currentIdea.description,
      input.type ?? currentIdea.type,
      input.status ?? currentIdea.status,
    ]
  );

  if (result.rowCount === 0) {
    throw new Error("Idea not found.");
  }

  return mapRowToIdea(result.rows[0]);
}

export async function deleteIdea(
  id: string,
  userId: string
): Promise<void> {
  const result = await pool.query(
    `
      DELETE FROM ideas
      WHERE id = $1
        AND user_id = $2
    `,
    [
      id,
      userId,
    ]
  );

  if (result.rowCount === 0) {
    throw new Error("Idea not found.");
  }
}

function mapRowToIdea(
  row: any
): Idea {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    researchId:
      row.research_id !== null
        ? String(row.research_id)
        : null,
    title: row.title,
    description: row.description,
    type: row.type,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}