import { defineConfig } from "vitest/config";

export default defineConfig(() => {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error("DATABASE_URL não foi encontrada no ambiente.");
  }

  const url = new URL(databaseUrl);
  url.hostname = "127.0.0.1";
  url.port = "65478";
  process.env.DATABASE_URL = url.toString();

  return {
    test: {
      include: ["tests/orchestrate/orchestrator.live.integration.test.ts"],
    },
  };
});
