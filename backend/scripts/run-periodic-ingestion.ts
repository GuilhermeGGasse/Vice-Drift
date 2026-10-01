// scripts/run-periodic-ingestion.ts
import { runHybridIngestion } from "../services/ingestion/discovery-ingestion.js";

const INTERVAL_MS = 60 * 60 * 1000; // 60 minutos

async function executeIngestionCycle() {
  const timestamp = new Date().toISOString();
  console.log(JSON.stringify({ event: "periodic_ingestion_started", timestamp }));

  try {
    const totals = await runHybridIngestion({
      dryRun: false,
    });

    console.log(JSON.stringify({ event: "periodic_ingestion_completed", timestamp, totals }));
  } catch (error) {
    console.error(JSON.stringify({
      event: "periodic_ingestion_error",
      timestamp,
      error: error instanceof Error ? error.message : String(error),
    }));
  }
}

async function startPeriodicIngestion() {
  console.log(JSON.stringify({ event: "periodic_worker_initialized", intervalMinutes: 60 }));

  // Executa o primeiro ciclo imediatamente ao iniciar
  await executeIngestionCycle();

  // Configura o loop para rodar a cada 60 minutos
  setInterval(async () => {
    await executeIngestionCycle();
  }, INTERVAL_MS);
}

// Inicia o worker se executado diretamente via tsx
startPeriodicIngestion().catch((error) => {
  console.error("Erro fatal no worker periódico de ingestão:", error);
  process.exit(1);
});