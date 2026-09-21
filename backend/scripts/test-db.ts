import { Pool } from "pg";
import { env } from "../src/config/env.js";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

async function main() {
  await pool.query(`
  CREATE TABLE IF NOT EXISTS screenplays (
    id BIGSERIAL PRIMARY KEY,

    project_id BIGINT NOT NULL
      REFERENCES projects(id)
      ON DELETE CASCADE,

    idea_id BIGINT
      REFERENCES ideas(id)
      ON DELETE SET NULL,

    title TEXT NOT NULL,
    content TEXT NOT NULL,

    status TEXT NOT NULL DEFAULT 'draft'
      CHECK (
        status IN (
          'draft',
          'generated',
          'saved',
          'discarded'
        )
      ),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
`);

  console.log("Tabela screenplays criada/verificada com sucesso.");
}

main()
  .catch((error) => {
    console.error("Erro ao criar tabela ideas:", error);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });