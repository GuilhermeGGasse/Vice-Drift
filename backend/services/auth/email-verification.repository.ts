
import { Pool } from "pg";
import { env } from "../../src/config/env.js";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

export interface EmailVerificationTokenRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

export async function createEmailVerificationToken(input: {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}): Promise<void> {
  await pool.query(
    `
      INSERT INTO email_verification_tokens (
        user_id,
        token_hash,
        expires_at
      )
      VALUES ($1, $2, $3)
    `,
    [input.userId, input.tokenHash, input.expiresAt],
  );
}

export async function invalidateUnusedEmailVerificationTokens(
  userId: string,
): Promise<void> {
  await pool.query(
    `
      UPDATE email_verification_tokens
      SET used_at = NOW()
      WHERE user_id = $1
        AND used_at IS NULL
    `,
    [userId],
  );
}

export async function consumeEmailVerificationToken(
  tokenHash: string,
): Promise<boolean> {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const tokenResult = await client.query(
      `
        UPDATE email_verification_tokens
        SET used_at = NOW()
        WHERE token_hash = $1
          AND used_at IS NULL
          AND expires_at > NOW()
        RETURNING user_id
      `,
      [tokenHash],
    );

    if (tokenResult.rowCount !== 1) {
      await client.query("ROLLBACK");
      return false;
    }

    const userId = tokenResult.rows[0].user_id;

    const userResult = await client.query(
      `
        UPDATE users
        SET email_verified_at = NOW(),
            updated_at = NOW()
        WHERE id = $1
          AND email_verified_at IS NULL
      `,
      [userId],
    );

    if (userResult.rowCount !== 1) {
      await client.query("ROLLBACK");
      return false;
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
