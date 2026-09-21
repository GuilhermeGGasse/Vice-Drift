import {
  hashPassword,
  verifyPassword,
} from "../services/auth/password.js"

async function main() {
  const password =
    "ViceDrift-Test-Password-123";

  const hash =
    await hashPassword(password);

  console.log(
    "Hash gerado:",
    hash
  );

  const correctPassword =
    await verifyPassword(
      hash,
      password
    );

  const wrongPassword =
    await verifyPassword(
      hash,
      "senha-errada"
    );

  console.log(
    "Senha correta:",
    correctPassword
  );

  console.log(
    "Senha errada:",
    wrongPassword
  );
}

main().catch((error) => {
  console.error("Erro:", error);
  process.exit(1);
});