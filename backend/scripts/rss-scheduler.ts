import "dotenv/config";

import { runRssIngestion } from "../services/ingestion/rss-ingestion.js";

const INTERVAL_MINUTES = 60;

const intervalMs =
  INTERVAL_MINUTES * 60 * 1000;

let running = false;

async function execute() {
  if (running) {
    console.log(
      "Ingestão anterior ainda está em execução. Ciclo ignorado."
    );

    return;
  }

  running = true;

  console.log(
    `\n[${new Date().toISOString()}] Iniciando coleta RSS...`
  );

  try {
    await runRssIngestion();
  } catch (error) {
    console.error(
      "Erro durante ciclo RSS:",
      error
    );
  } finally {
    running = false;

    console.log(
      `[${new Date().toISOString()}] Ciclo encerrado.`
    );
  }
}

console.log(
  `Scheduler RSS iniciado. Intervalo: ${INTERVAL_MINUTES} minutos.`
);

// Executa imediatamente ao iniciar.
await execute();

// Depois repete periodicamente.
setInterval(() => {
  void execute();
}, intervalMs);