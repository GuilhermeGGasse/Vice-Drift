import { Pool } from "pg";

import { env } from "../../src/config/env.js";

import type {
  CreateScreenplayInput,
  Screenplay,
  UpdateScreenplayInput,
} from "./screenplay.types.js";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

export async function createScreenplay(
  input: CreateScreenplayInput
): Promise<Screenplay> {
  const result = await pool.query(
    `
      INSERT INTO screenplays (
        project_id,
        idea_id,
        user_id,
        title,
        content,
        status
      )
      SELECT
        p.id,
        i.id,
        $3,
        $4,
        $5,
        'draft'
      FROM projects p
      LEFT JOIN ideas i
        ON i.id = $2::bigint
        AND i.user_id = $3
        AND i.project_id = p.id
      WHERE p.id = $1
        AND p.user_id = $3
        AND (
          $2::bigint IS NULL
          OR i.id IS NOT NULL
        )
      RETURNING
        id,
        project_id,
        idea_id,
        title,
        content,
        status,
        created_at,
        updated_at
    `,
    [
      input.projectId,
      input.ideaId ?? null,
      input.userId,
      input.title,
      input.content,
    ]
  );

  if (result.rowCount === 0) {
    throw new Error(
      "Project or idea not found or not owned by user."
    );
  }

  return mapRowToScreenplay(result.rows[0]);
}

export async function findScreenplayById(
  id: string,
  userId: string
): Promise<Screenplay | null> {
  const result = await pool.query(
    `
      SELECT
        id,
        project_id,
        idea_id,
        title,
        content,
        status,
        created_at,
        updated_at
      FROM screenplays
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

  return mapRowToScreenplay(result.rows[0]);
}

export async function findScreenplaysByProjectId(
  projectId: string,
  userId: string
): Promise<Screenplay[]> {
  const result = await pool.query(
    `
      SELECT
        id,
        project_id,
        idea_id,
        title,
        content,
        status,
        created_at,
        updated_at
      FROM screenplays
      WHERE project_id = $1
        AND user_id = $2
      ORDER BY created_at DESC
    `,
    [
      projectId,
      userId,
    ]
  );

  return result.rows.map(mapRowToScreenplay);
}

export async function updateScreenplay(
  input: UpdateScreenplayInput
): Promise<Screenplay> {
  const currentScreenplay = await findScreenplayById(
    input.id,
    input.userId
  );

  if (!currentScreenplay) {
    throw new Error("Screenplay not found.");
  }

  const result = await pool.query(
    `
      UPDATE screenplays
      SET
        title = $3,
        content = $4,
        status = $5,
        updated_at = NOW()
      WHERE id = $1
        AND user_id = $2
      RETURNING
        id,
        project_id,
        idea_id,
        title,
        content,
        status,
        created_at,
        updated_at
    `,
    [
      input.id,
      input.userId,
      input.title ?? currentScreenplay.title,
      input.content ?? currentScreenplay.content,
      input.status ?? currentScreenplay.status,
    ]
  );

  if (result.rowCount === 0) {
    throw new Error("Screenplay not found.");
  }

  return mapRowToScreenplay(result.rows[0]);
}

export async function deleteScreenplay(
  id: string,
  userId: string
): Promise<void> {
  const result = await pool.query(
    `
      DELETE FROM screenplays
      WHERE id = $1
        AND user_id = $2
    `,
    [
      id,
      userId,
    ]
  );

  if (result.rowCount === 0) {
    throw new Error("Screenplay not found.");
  }
}

function mapRowToScreenplay(
  row: any
): Screenplay {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    ideaId:
      row.idea_id !== null
        ? String(row.idea_id)
        : null,
    title: row.title,
    content: row.content,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}