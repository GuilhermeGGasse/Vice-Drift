import {
  registerIngestionItem,
  updateIngestionStatus,
  getIngestionItem,
  MAX_INGESTION_ATTEMPTS,
} from "../services/ingestion/ingestion-registry.js";

async function main() {
  const url =
    "https://example.com/vicedrift-failure-limit-test";

  await registerIngestionItem({
    source: "test",
    url,
    title: "ViceDrift failure limit test",
    publishedAt: new Date().toISOString(),
    status: "accepted",
  });

  for (let attempt = 1; attempt <= MAX_INGESTION_ATTEMPTS; attempt++) {
    await updateIngestionStatus(
      url,
      "accepted",
      {
        incrementAttempts: true,
      }
    );

    await updateIngestionStatus(
      url,
      "failed",
      {
        lastError: `Falha simulada ${attempt}`,
      }
    );

    const item = await getIngestionItem(url);

    console.log(
      `Tentativa ${attempt}:`,
      item
    );
  }
}

main().catch((error) => {
  console.error(
    "Erro no teste de limite:",
    error
  );

  process.exit(1);
});