import { Pool } from "pg";
import "dotenv/config";

import { env } from "../src/config/env.js";
import { hashPassword } from "../services/auth/password.js";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

async function main(): Promise<void> {
  const password = process.env.ADMIN_PASSWORD;

  if (!password) {
    throw new Error(
      "ADMIN_PASSWORD environment variable is required."
    );
  }

  const passwordHash = await hashPassword(password);
  const result = await pool.query(
    `
      UPDATE users
      SET
        password_hash = $1,
        updated_at = NOW()
      WHERE email = $2
      RETURNING id, email, name
    `,
    [
      passwordHash,
      "admin@vicedrift.local",
    ]
  );

  console.log(result.rows[0]);

  await pool.end();
}

main().catch(async (error) => {
  console.error(error);
  await pool.end();
  process.exit(1);
});