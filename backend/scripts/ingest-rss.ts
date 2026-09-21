import "dotenv/config";

import { runRssIngestion } from "../services/ingestion/rss-ingestion.js";

runRssIngestion().catch((error) => {
  console.error(
    "Erro durante ingestão RSS:",
    error
  );

  process.exit(1);
});