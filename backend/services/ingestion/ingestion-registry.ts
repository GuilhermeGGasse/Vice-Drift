import { Pool } from "pg";
import { env } from "../../src/config/env.js";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

export type IngestionItemStatus =
  | "seen"
  | "accepted"
  | "rejected"
  | "failed"
  | "processed";

interface RegisterIngestionItemInput {
  source: string;
  url: string;
  title: string;
  publishedAt: string | null;
  status: IngestionItemStatus;
  reason?: string | null;
}

export const MAX_INGESTION_ATTEMPTS = 3;

export async function registerIngestionItem(
  input: RegisterIngestionItemInput
): Promise<void> {
  await pool.query(
    `
      INSERT INTO ingestion_items (
        source,
        url,
        title,
        published_at,
        status,
        reason
      )
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (url) DO NOTHING
    `,
    [
      input.source,
      input.url,
      input.title,
      input.publishedAt,
      input.status,
      input.reason ?? null,
    ]
  );
}

export async function ingestionItemExists(
  url: string
): Promise<boolean> {
  const result = await pool.query(
    `
      SELECT 1
      FROM ingestion_items
      WHERE url = $1
      LIMIT 1
    `,
    [url]
  );

  return (result.rowCount ?? 0) > 0;
}

export async function updateIngestionStatus(
  url: string,
  status: IngestionItemStatus,
  options?: {
    reason?: string | null;
    lastError?: string | null;
    incrementAttempts?: boolean;
  }
): Promise<void> {
  await pool.query(
    `
      UPDATE ingestion_items
      SET
        status = $2::varchar,
        reason = COALESCE($3, reason),
        last_error = $4,
        attempts = attempts + $5::integer,
        processed_at = CASE
          WHEN $2::varchar = 'processed' THEN NOW()
          ELSE processed_at
        END,
        updated_at = NOW()
      WHERE url = $1
    `,
    [
      url,
      status,
      options?.reason ?? null,
      options?.lastError ?? null,
      options?.incrementAttempts ? 1 : 0,
    ]
  );
}

export async function getIngestionItemStatus(
  url: string
): Promise<IngestionItemStatus | null> {
  const result = await pool.query(
    `
      SELECT status
      FROM ingestion_items
      WHERE url = $1
      LIMIT 1
    `,
    [url]
  );

  if (result.rowCount === 0) {
    return null;
  }

  return result.rows[0].status as IngestionItemStatus;
}

export interface IngestionItemRecord {
  url: string;
  status: IngestionItemStatus;
  attempts: number;
  lastError: string | null;
}

export async function getIngestionItem(
  url: string
): Promise<IngestionItemRecord | null> {
  const result = await pool.query(
    `
      SELECT
        url,
        status,
        attempts,
        last_error
      FROM ingestion_items
      WHERE url = $1
      LIMIT 1
    `,
    [url]
  );

  if (result.rowCount === 0) {
    return null;
  }

  const row = result.rows[0];

  return {
    url: row.url,
    status: row.status as IngestionItemStatus,
    attempts: Number(row.attempts),
    lastError: row.last_error,
  };
}