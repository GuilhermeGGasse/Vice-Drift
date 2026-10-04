import { Pool } from "pg";
import { env } from "../../src/config/env.js";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

export async function insertMediaAsset(
  userId: string,
  projectId: string,
  fileName: string,
  storagePath: string,
  fileType: string,
  durationSeconds: number
) {
  const result = await pool.query(
    `
      INSERT INTO user_assets (
        user_id,
        project_id,
        file_name,
        storage_path,
        file_type,
        duration_seconds
      )
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING
        id,
        user_id,
        project_id,
        file_name,
        storage_path,
        file_type,
        duration_seconds,
        created_at
    `,
    [userId, projectId, fileName, storagePath, fileType, durationSeconds]
  );
  return result.rows[0];
}

export async function findMediaAssetsByProjectQuery(userId: string, projectId: string) {
  const result = await pool.query(
    `
      SELECT
        id,
        user_id,
        project_id,
        file_name,
        storage_path,
        file_type,
        duration_seconds,
        created_at
      FROM user_assets
      WHERE user_id = $1 AND project_id = $2
      ORDER BY created_at DESC
    `,
    [userId, projectId]
  );
  return result.rows;
}

export async function findVideoChunksByProjectAndTagsQuery(userId: string, projectId: string, tags: string[]) {
  let query = `
    SELECT
      id,
      asset_id,
      user_id,
      project_id,
      chunk_index,
      start_time,
      end_time,
      duration_seconds,
      theme_tags
    FROM video_chunks
    WHERE user_id = $1
      AND project_id = $2
  `;

  const queryParams: any[] = [userId, projectId];

  if (tags && tags.length > 0) {
    query += ` AND theme_tags && $3::text[]`;
    queryParams.push(tags);
  }

  query += ` ORDER BY RANDOM() LIMIT 10;`;

  const result = await pool.query(query, queryParams);
  return result.rows;
}

export async function insertSavedMontageQuery(
  userId: string,
  projectId: string,
  title: string,
  timelineItems: any[],
  orchestrationSummary?: string
) {
  const result = await pool.query(
    `
      INSERT INTO saved_montages (
        user_id,
        project_id,
        title,
        timeline_items,
        orchestration_summary
      )
      VALUES ($1, $2, $3, $4, $5)
      RETURNING
        id,
        user_id,
        project_id,
        title,
        timeline_items,
        orchestration_summary,
        created_at
    `,
    [userId, projectId, title, JSON.stringify(timelineItems), orchestrationSummary || null]
  );
  return result.rows[0];
}

export async function findSavedMontagesByProjectQuery(userId: string, projectId: string) {
  const result = await pool.query(
    `
      SELECT
        id,
        user_id,
        project_id,
        title,
        timeline_items,
        orchestration_summary,
        created_at
      FROM saved_montages
      WHERE user_id = $1 AND project_id = $2
      ORDER BY created_at DESC
    `,
    [userId, projectId]
  );
  return result.rows;
}

export async function verifyUserProjectOwnership(userId: string, projectId: string): Promise<boolean> {
  const result = await pool.query(
    `SELECT id FROM projects WHERE id = $1 AND user_id = $2`,
    [projectId, userId]
  );
  return result.rowCount !== null && result.rowCount > 0;
}