import { Pool } from "pg";
import { env } from "../../src/config/env.js";
const pool = new Pool({ connectionString: env.DATABASE_URL });

/** One atomic timestamp row per source, not a scheduler, queue or page cache. */
export async function claimDiscovery(sourceId: string, cooldownMs: number): Promise<boolean> {
  if (!Number.isSafeInteger(cooldownMs) || cooldownMs <= 0) throw new Error("Intervalo de discovery inválido.");
  const result = await pool.query(`
    INSERT INTO ingestion_discovery_state (source_id, last_started_at, next_allowed_at)
    VALUES ($1, NOW(), NOW() + $2::bigint * INTERVAL '1 millisecond')
    ON CONFLICT (source_id) DO UPDATE SET
      last_started_at = EXCLUDED.last_started_at,
      next_allowed_at = EXCLUDED.next_allowed_at
    WHERE ingestion_discovery_state.next_allowed_at <= NOW()
    RETURNING source_id
  `, [sourceId, cooldownMs]);
  return (result.rowCount ?? 0) > 0;
}
