import {
  registerIngestionItem,
  ingestionItemExists,
  updateIngestionStatus,
} from "../services/ingestion/ingestion-registry.js";

async function main() {
  const url =
    "https://example.com/vicedrift-ingestion-test";

  console.log(
    "Existe antes:",
    await ingestionItemExists(url)
  );

  await registerIngestionItem({
    source: "test",
    url,
    title: "ViceDrift ingestion registry test",
    publishedAt: new Date().toISOString(),
    status: "seen",
  });

  console.log(
    "Existe depois:",
    await ingestionItemExists(url)
  );

  await updateIngestionStatus(
    url,
    "accepted",
    {
      reason: "Teste de relevância aprovado",
      incrementAttempts: true,
    }
  );

  console.log("Status atualizado para accepted.");

  await updateIngestionStatus(
    url,
    "processed"
  );

  console.log("Status atualizado para processed.");
}

main().catch((error) => {
  console.error(
    "Erro no teste do registry:",
    error
  );

  process.exit(1);
});