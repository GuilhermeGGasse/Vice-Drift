//index.ts
import { buildServer } from "./server.js";
import { env } from "./config/env.js";
import { startUsageReaper } from "../services/plans/usage.reaper.js";

const fastify = buildServer();

try {
  await fastify.listen({
    port: env.PORT,
    host: "0.0.0.0",
  });

  console.log(
    `ViceDrift backend running on port ${env.PORT}.`
  );

  startUsageReaper();
} catch (error) {
  fastify.log.error(error);
  process.exit(1);
}