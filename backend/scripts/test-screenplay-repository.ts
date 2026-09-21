import "dotenv/config";

import {
  createScreenplay,
  deleteScreenplay,
  findScreenplayById,
  findScreenplaysByProjectId,
  updateScreenplay,
} from "../domains/screenplays/screenplay.repository.js";

import {
  createProject,
  deleteProject,
} from "../domains/projects/project.repository.js";

const TEST_USER_ID = "1";

async function main() {
  // 1. Cria projeto temporário
  const project = await createProject({
    userId: TEST_USER_ID,
    name: "Screenplay Repository Test Project",
  });

  console.log("Projeto de teste criado:");
  console.log(project);

  try {
    // 2. Cria screenplay
    const createdScreenplay = await createScreenplay({
      userId: TEST_USER_ID,
      projectId: project.id,
      title: "GTA 6 Police Pursuit Script",
      content:
        "Opening: introduce the police pursuit system. Middle: explain notable mechanics. Ending: summarize the main points.",
    });

    console.log("\nScreenplay criado:");
    console.log(createdScreenplay);

    // 3. Busca por ID
    const foundScreenplay = await findScreenplayById(
      createdScreenplay.id,
      TEST_USER_ID
    );

    console.log("\nScreenplay encontrado:");
    console.log(foundScreenplay);

    // 4. Lista screenplays do projeto
    const projectScreenplays =
      await findScreenplaysByProjectId(
        project.id,
        TEST_USER_ID
      );

    console.log("\nScreenplays do projeto:");
    console.log(projectScreenplays);

    // 5. Atualiza parcialmente
    const updatedScreenplay = await updateScreenplay({
      id: createdScreenplay.id,
      userId: TEST_USER_ID,
      title: "Updated GTA 6 Police Pursuit Script",
      status: "saved",
    });

    console.log("\nScreenplay atualizado:");
    console.log(updatedScreenplay);

    // 6. Exclui
    await deleteScreenplay(
      createdScreenplay.id,
      TEST_USER_ID
    );

    console.log("\nScreenplay deletado.");

    // 7. Confirma exclusão
    const deletedScreenplay = await findScreenplayById(
      createdScreenplay.id,
      TEST_USER_ID
    );

    console.log("\nBusca após exclusão:");
    console.log(deletedScreenplay);
  } finally {
    // Remove o projeto temporário
    await deleteProject(
      project.id,
      TEST_USER_ID
    );

    console.log("\nProjeto de teste deletado.");
  }
}

main().catch((error) => {
  console.error(
    "Erro no teste do screenplay repository:",
    error
  );

  process.exitCode = 1;
});