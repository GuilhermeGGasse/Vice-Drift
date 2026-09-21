import "dotenv/config";

import {
  createScreenplayService,
  deleteScreenplayService,
  generateScreenplayService,
  getScreenplayById,
  getScreenplaysByProjectId,
  updateScreenplayService,
} from "../domains/screenplays/screenplay.service.js";

import {
  createProject,
  deleteProject,
} from "../domains/projects/project.repository.js";

const TEST_USER_ID = "1";

async function main() {
  const project = await createProject({
    userId: TEST_USER_ID,
    name: "Screenplay Service Test Project",
  });

  console.log("Projeto de teste criado:");
  console.log(project);

  try {
    // 1. Criação manual
    const manualScreenplay =
      await createScreenplayService({
        userId: TEST_USER_ID,
        projectId: project.id,
        title: "Police Pursuit Screenplay",
        content:
          "Opening: introduce the topic. Middle: explain the police pursuit mechanics. Ending: summarize the main points.",
      });

    console.log("\nScreenplay manual criado:");
    console.log(manualScreenplay);

    // 2. Busca por ID
    const foundScreenplay =
      await getScreenplayById(
        manualScreenplay.id,
        TEST_USER_ID
      );

    console.log("\nScreenplay encontrado:");
    console.log(foundScreenplay);

    // 3. Atualização parcial
    const updatedScreenplay =
      await updateScreenplayService({
        id: manualScreenplay.id,
        userId: TEST_USER_ID,
        title: "Updated Police Pursuit Screenplay",
        status: "saved",
      });

    console.log("\nScreenplay atualizado:");
    console.log(updatedScreenplay);

    // 4. Geração com IA + RAG
    const generatedScreenplay =
      await generateScreenplayService({
        userId: TEST_USER_ID,
        projectId: project.id,
        prompt:
          "Write a short content screenplay about how NPC awareness and police reactions affect criminal activity in GTA 6.",
      });

    console.log("\nScreenplay gerado pela IA:");
    console.log(generatedScreenplay);

    // 5. Lista screenplays do projeto
    const projectScreenplays =
      await getScreenplaysByProjectId(
        project.id,
        TEST_USER_ID
      );

    console.log("\nScreenplays do projeto:");
    console.log(projectScreenplays);

    // 6. Remove os screenplays
    await deleteScreenplayService(
      manualScreenplay.id,
      TEST_USER_ID
    );

    await deleteScreenplayService(
      generatedScreenplay.id,
      TEST_USER_ID
    );

    console.log(
      "\nScreenplays de teste deletados."
    );

    // 7. Confirma exclusão
    const deletedManual =
      await getScreenplayById(
        manualScreenplay.id,
        TEST_USER_ID
      );

    const deletedGenerated =
      await getScreenplayById(
        generatedScreenplay.id,
        TEST_USER_ID
      );

    console.log(
      "\nBusca do screenplay manual após exclusão:",
      deletedManual
    );

    console.log(
      "Busca do screenplay gerado após exclusão:",
      deletedGenerated
    );
  } finally {
    await deleteProject(
      project.id,
      TEST_USER_ID
    );

    console.log(
      "\nProjeto de teste deletado."
    );
  }
}

main().catch((error) => {
  console.error(
    "Erro no teste do screenplay service:",
    error
  );

  process.exitCode = 1;
});