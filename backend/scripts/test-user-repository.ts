import {
  findUserByEmail,
  findUserById,
} from "../services/auth/user.repository.js";

async function main() {
  const byEmail =
    await findUserByEmail(
      "admin@vicedrift.local"
    );

  console.log(
    "Busca por email:",
    byEmail
  );

  const byId =
    await findUserById("1");

  console.log(
    "Busca por id:",
    byId
  );

  const missing =
    await findUserByEmail(
      "nao-existe@vicedrift.local"
    );

  console.log(
    "Usuário inexistente:",
    missing
  );
}

main().catch((error) => {
  console.error("Erro:", error);
  process.exit(1);
});