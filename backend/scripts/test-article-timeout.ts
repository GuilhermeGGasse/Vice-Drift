import http from "node:http";

import { extractArticleContent } from "../services/ingestion/article-content.js";

const PORT = 3456;

async function main() {
  const server = http.createServer((_req, res) => {
    setTimeout(() => {
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
      });

      res.end(`
        <html>
          <body>
            <article class="article-content">
              <p>Resposta propositalmente atrasada.</p>
            </article>
          </body>
        </html>
      `);
    }, 15_000);
  });

  await new Promise<void>((resolve) => {
    server.listen(PORT, "127.0.0.1", () => {
      resolve();
    });
  });

  const url =
    `http://127.0.0.1:${PORT}/test`;

  console.log("Servidor lento iniciado.");
  console.log("Testando:", url);

  const startedAt = Date.now();

  try {
    await extractArticleContent(url);

    console.log(
      "ERRO: a requisição não deveria ter concluído."
    );
  } catch (error) {
    const elapsedMs =
      Date.now() - startedAt;

    console.log(
      "Tempo decorrido:",
      elapsedMs,
      "ms"
    );

    console.log(
      "Erro recebido:",
      error instanceof Error
        ? error.message
        : String(error)
    );

    const timeoutWorked =
      error instanceof Error &&
      error.message.includes(
        "Timeout ao buscar artigo"
      );

    console.log(
      "TIMEOUT FUNCIONOU:",
      timeoutWorked
    );
  } finally {
    server.close();
  }
}

main().catch((error) => {
  console.error("Erro no teste:", error);
  process.exit(1);
});