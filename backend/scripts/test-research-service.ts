import "dotenv/config";

import { Pool } from "pg";

import {
  createAndProcessResearch,
  getResearchById,
} from "../domains/researchs/research.service.js";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const TEST_USER_ID = "1";

async function main() {
  let projectId: string | null = null;
  let researchId: string | null = null;

  try {
    // 1. Cria um projeto temporário para satisfazer a FK.
    const projectResult = await pool.query(
      `
        INSERT INTO projects (
          name,
          user_id
        )
        VALUES ($1, $2)
        RETURNING id, name, user_id;
      `,
      [
        "Research Service Test",
        TEST_USER_ID,
      ]
    );

    const project = projectResult.rows[0];

    projectId = String(project.id);

    console.log("Projeto de teste criado:");
    console.log(project);

    // 2. Cria e processa uma research real.
    const research =
      await createAndProcessResearch({
        userId: TEST_USER_ID,
        projectId,
        query:
          "How can players steal cars in different ways in GTA 6?",
      });

    researchId = research.id;

    console.log("\nResearch processada:");
    console.log(research);

    // 3. Busca novamente no banco para confirmar persistência.
    const persistedResearch =
      await getResearchById(
        research.id,
        TEST_USER_ID
      );

    console.log("\nResearch persistida:");
    console.log(persistedResearch);
  } finally {
    if (researchId) {
      await pool.query(
        `
          DELETE FROM research
          WHERE id = $1
            AND user_id = $2;
        `,
        [
          researchId,
          TEST_USER_ID,
        ]
      );

      console.log(
        "\nResearch de teste removida."
      );
    }

    if (projectId) {
      await pool.query(
        `
          DELETE FROM projects
          WHERE id = $1
            AND user_id = $2;
        `,
        [
          projectId,
          TEST_USER_ID,
        ]
      );

      console.log(
        "Projeto de teste removido."
      );
    }
  }
}

main()
  .catch((error) => {
    console.error(
      "Erro no teste do research service:",
      error
    );

    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });