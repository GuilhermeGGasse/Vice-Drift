import {
  loginUser,
  registerUser,
} from "../services/auth/auth.service.js";

async function main() {
  const email =
    `teste-${Date.now()}@vicedrift.local`;

  const password =
    "ViceDrift-Test-123";

  console.log(
    "Criando usuário:",
    email
  );

  const registered =
    await registerUser({
      email,
      password,
      name: "Usuário Teste",
    });

  console.log(
    "Usuário criado:",
    registered
  );

  const logged =
    await loginUser({
      email,
      password,
    });

  console.log(
    "Login correto:",
    logged
  );

  try {
    await loginUser({
      email,
      password:
        "senha-errada",
    });

    console.log(
      "ERRO: login com senha errada foi aceito."
    );
  } catch (error) {
    console.log(
      "Senha errada rejeitada:",
      error instanceof Error
        ? error.message
        : String(error)
    );
  }
}

main().catch((error) => {
  console.error("Erro:", error);
  process.exit(1);
});