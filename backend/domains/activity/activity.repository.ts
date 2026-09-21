import { Pool } from "pg";

import { env } from "../../src/config/env.js";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

export async function findRecentResearch(
  userId: string
) {
  const result = await pool.query(
    `
      SELECT
        id,
        project_id,
        query,
        result,
        status,
        created_at,
        updated_at
      FROM research
      WHERE user_id = $1
      ORDER BY updated_at DESC
      LIMIT 1
    `,
    [userId]
  );

  const row = result.rows[0];

  if (!row) {
    return null;
  }

  return {
    id: String(row.id),
    projectId: String(row.project_id),
    query: row.query,
    result: row.result,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function findRecentIdea(
  userId: string
) {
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
      WHERE user_id = $1
      ORDER BY updated_at DESC
      LIMIT 1
    `,
    [userId]
  );

  const row = result.rows[0];

  if (!row) {
    return null;
  }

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

export async function findRecentScreenplay(
  userId: string
) {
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
      WHERE user_id = $1
      ORDER BY updated_at DESC
      LIMIT 1
    `,
    [userId]
  );

  const row = result.rows[0];

  if (!row) {
    return null;
  }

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