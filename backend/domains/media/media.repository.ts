import { Pool } from "pg";
import { env } from "../../src/config/env.js";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

export async function insertMediaAsset(
  userId: string,
  fileName: string,
  storagePath: string,
  fileType: string,
  durationSeconds: number
) {
  const result = await pool.query(
    `
      INSERT INTO user_assets (
        user_id,
        file_name,
        storage_path,
        file_type,
        duration_seconds
      )
      VALUES ($1, $2, $3, $4, $5)
      RETURNING
        id,
        user_id,
        file_name,
        storage_path,
        file_type,
        duration_seconds,
        created_at
    `,
    [userId, fileName, storagePath, fileType, durationSeconds]
  );
  return result.rows[0];
}

export async function findMediaAssetsByUserIdQuery(userId: string) {
  const result = await pool.query(
    `
      SELECT
        id,
        user_id,
        file_name,
        storage_path,
        file_type,
        duration_seconds,
        created_at
      FROM user_assets
      WHERE user_id = $1
      ORDER BY created_at DESC
    `,
    [userId]
  );
  return result.rows;
}

export async function findVideoChunksByTagsQuery(userId: string, tags: string[]) {
  let query = `
    SELECT
      id,
      asset_id,
      user_id,
      chunk_index,
      start_time,
      end_time,
      duration_seconds,
      theme_tags
    FROM video_chunks
    WHERE user_id = $1
  `;

  const queryParams: any[] = [userId];

  if (tags.length > 0) {
    query += ` AND theme_tags && $2::text[]`;
    queryParams.push(tags);
  }

  query += ` ORDER BY RANDOM() LIMIT 10;`;

  const result = await pool.query(query, queryParams);
  return result.rows;
}