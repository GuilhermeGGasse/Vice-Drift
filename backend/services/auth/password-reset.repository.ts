
import { Pool } from "pg";
import { env } from "../../src/config/env.js";

import { hashPassword } from "./password.js";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

export interface PasswordResetTokenRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

export async function createPasswordResetToken(input: {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}): Promise<void> {
  await pool.query(
    `
      INSERT INTO password_reset_tokens (
        user_id,
        token_hash,
        expires_at
      )
      VALUES ($1, $2, $3)
    `,
    [input.userId, input.tokenHash, input.expiresAt],
  );
}

export async function findPasswordResetTokenByHash(
  tokenHash: string,
): Promise<PasswordResetTokenRecord | null> {
  const result = await pool.query(
    `
      SELECT
        id,
        user_id,
        token_hash,
        expires_at,
        used_at,
        created_at
      FROM password_reset_tokens
      WHERE token_hash = $1
      LIMIT 1
    `,
    [tokenHash],
  );

  if (result.rowCount === 0) {
    return null;
  }

  const row = result.rows[0];

  return {
    id: String(row.id),
    userId: String(row.user_id),
    tokenHash: row.token_hash,
    expiresAt: row.expires_at,
    usedAt: row.used_at,
    createdAt: row.created_at,
  };
}

export async function invalidateUnusedPasswordResetTokens(
  userId: string,
): Promise<void> {
  await pool.query(
    `
      UPDATE password_reset_tokens
      SET used_at = NOW()
      WHERE user_id = $1
        AND used_at IS NULL
    `,
    [userId],
  );
}


export async function consumePasswordResetTokenAndUpdatePassword(
  tokenHash: string,
  newPasswordHash: string,
): Promise<boolean> {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const tokenResult = await client.query(
      `UPDATE password_reset_tokens
       SET used_at = NOW()
       WHERE token_hash = $1
         AND used_at IS NULL
         AND expires_at > NOW()
       RETURNING user_id`,
      [tokenHash],
    );

    if (tokenResult.rowCount !== 1) {
      await client.query("ROLLBACK");
      return false;
    }

    const userId = tokenResult.rows[0].user_id;

    const userResult = await client.query(
      `UPDATE users
       SET password_hash = $1,
           updated_at = NOW()
       WHERE id = $2`,
      [newPasswordHash, userId],
    );

    if (userResult.rowCount !== 1) {
      throw new Error("User associated with password reset token was not found.");
    }

    await client.query("COMMIT");
    return true;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
