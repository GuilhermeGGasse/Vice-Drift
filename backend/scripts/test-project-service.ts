import "dotenv/config";

import {
  createProjectService,
  deleteProjectService,
  getProjectById,
  updateProjectService,
} from "../domains/projects/project.service.js";

const TEST_USER_ID = "1";

async function main() {
  let projectId: string | null = null;

  try {
    // 1. Cria projeto
    const createdProject = await createProjectService({
      userId: TEST_USER_ID,
      name: "Project Service Test",
    });

    projectId = createdProject.id;

    console.log("Projeto criado:");
    console.log(createdProject);

    // 2. Busca projeto
    const foundProject = await getProjectById(
      createdProject.id,
      TEST_USER_ID
    );

    console.log("\nProjeto encontrado:");
    console.log(foundProject);

    // 3. Atualiza projeto
    const updatedProject = await updateProjectService({
      id: createdProject.id,
      userId: TEST_USER_ID,
      name: "Project Service Test Updated",
    });

    console.log("\nProjeto atualizado:");
    console.log(updatedProject);

    // 4. Exclui projeto
    await deleteProjectService(
      createdProject.id,
      TEST_USER_ID
    );

    projectId = null;

    console.log("\nProjeto deletado.");

    // 5. Confirma exclusão
    const deletedProject = await getProjectById(
      createdProject.id,
      TEST_USER_ID
    );

    console.log("\nBusca após exclusão:");
    console.log(deletedProject);
  } finally {
    // Limpeza de segurança caso alguma etapa anterior falhe.
    if (projectId) {
      await deleteProjectService(
        projectId,
        TEST_USER_ID
      );

      console.log(
        "\nProjeto de teste removido pelo cleanup."
      );
    }
  }
}

main().catch((error) => {
  console.error(
    "Erro no teste do project service:",
    error
  );

  process.exitCode = 1;
});