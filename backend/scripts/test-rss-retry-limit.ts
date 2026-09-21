import {
  registerIngestionItem,
  updateIngestionStatus,
  getIngestionItem,
  MAX_INGESTION_ATTEMPTS,
} from "../services/ingestion/ingestion-registry.js";

async function main() {
  const url =
    "https://example.com/vicedrift-rss-retry-limit-test";

  await registerIngestionItem({
    source: "test",
    url,
    title: "GTA 6 Retry Limit Test",
    publishedAt: new Date().toISOString(),
    status: "accepted",
  });

  for (
    let attempt = 1;
    attempt <= MAX_INGESTION_ATTEMPTS;
    attempt++
  ) {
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
  }

  const item = await getIngestionItem(url);

  console.log("Registro final:");
  console.log(item);

  const blocked =
    item?.status === "failed" &&
    item.attempts >= MAX_INGESTION_ATTEMPTS;

  console.log(
    "RSS deveria bloquear nova tentativa:",
    blocked
  );
}

main().catch((error) => {
  console.error(
    "Erro no teste de retry limit:",
    error
  );

  process.exit(1);
});