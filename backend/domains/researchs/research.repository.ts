import { Pool } from "pg";

import { env } from "../../src/config/env.js";

import type {
  CreateResearchInput,
  Research,
  UpdateResearchResultInput,
} from "./research.types.js";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

export async function createResearch(
  input: CreateResearchInput
): Promise<Research> {
  const result = await pool.query(
    `
      INSERT INTO research (
        project_id,
        user_id,
        query,
        result,
        status
      )
      SELECT
        p.id,
        $2,
        $3,
        NULL,
        'pending'
      FROM projects p
      WHERE p.id = $1
        AND p.user_id = $2
      RETURNING
        id,
        project_id,
        query,
        result,
        status,
        created_at,
        updated_at
    `,
    [
      input.projectId,
      input.userId,
      input.query,
    ]
  );

  if (result.rowCount === 0) {
    throw new Error(
      `Project not found or not owned by user: ${input.projectId}`
    );
  }

  return mapRowToResearch(
    result.rows[0]
  );
}

export async function findResearchById(
  id: string,
  userId: string
): Promise<Research | null> {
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

  return mapRowToResearch(
    result.rows[0]
  );
}

export async function findResearchByProjectId(
  projectId: string,
  userId: string
): Promise<Research[]> {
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
      WHERE project_id = $1
        AND user_id = $2
      ORDER BY created_at DESC
    `,
    [
      projectId,
      userId,
    ]
  );

  return result.rows.map(
    mapRowToResearch
  );
}

export async function updateResearchResult(
  input: UpdateResearchResultInput
): Promise<Research> {
  const result = await pool.query(
    `
      UPDATE research
      SET
        result = $3,
        status = $4,
        updated_at = NOW()
      WHERE id = $1
        AND user_id = $2
      RETURNING
        id,
        project_id,
        query,
        result,
        status,
        created_at,
        updated_at
    `,
    [
      input.id,
      input.userId,
      input.result,
      input.status,
    ]
  );

  if (result.rowCount === 0) {
    throw new Error(
      `Research not found: ${input.id}`
    );
  }

  return mapRowToResearch(
    result.rows[0]
  );
}

export async function hasIdeasLinkedToResearch(
  researchId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query(
    `
      SELECT 1
      FROM ideas i
      INNER JOIN research r
        ON r.id = i.research_id
      WHERE i.research_id = $1
        AND r.user_id = $2
      LIMIT 1
    `,
    [
      researchId,
      userId,
    ]
  );

  return result.rowCount !== 0;
}

export async function deleteResearch(
  id: string,
  userId: string
): Promise<void> {
  const result = await pool.query(
    `
      DELETE FROM research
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
      "Research not found."
    );
  }
}

function mapRowToResearch(
  row: any
): Research {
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