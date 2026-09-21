import "dotenv/config";

import { Pool } from "pg";

import {
  createResearch,
  findResearchById,
  updateResearchResult,
} from "../domains/researchs/research.repository.js";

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
        "Research Repository Test",
        TEST_USER_ID,
      ]
    );

    const project = projectResult.rows[0];

    projectId = String(project.id);

    console.log("Projeto de teste criado:");
    console.log(project);

    // 2. Cria uma research ligada ao projeto.
    const createdResearch = await createResearch({
      userId: TEST_USER_ID,
      projectId,
      query:
        "What new mechanics are present in GTA 6?",
    });

    researchId = createdResearch.id;

    console.log("\nResearch criada:");
    console.log(createdResearch);

    // 3. Busca a research pelo ID.
    const foundResearch = await findResearchById(
      createdResearch.id,
      TEST_USER_ID
    );

    console.log("\nResearch encontrada:");
    console.log(foundResearch);

    // 4. Atualiza resultado e status.
    const updatedResearch =
      await updateResearchResult({
        id: createdResearch.id,
        userId: TEST_USER_ID,
        result:
          "Test result generated successfully by the repository test.",
        status: "completed",
      });

    console.log("\nResearch atualizada:");
    console.log(updatedResearch);

    // 5. Confirma novamente a leitura.
    const finalResearch = await findResearchById(
      createdResearch.id,
      TEST_USER_ID
    );

    console.log("\nResearch após atualização:");
    console.log(finalResearch);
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
      "Erro no teste do research repository:",
      error
    );

    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });