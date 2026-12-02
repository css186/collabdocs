import { buildApp } from "./app.js";
import { getEnv } from "./config.js";
import { closeDb, runMigrations } from "./db/index.js";

async function start(): Promise<void> {
  const env = getEnv();

  await runMigrations();

  const app = await buildApp();

  const shutdown = async (signal: string) => {
    app.log.info(`Received ${signal}, shutting down gracefully...`);
    await app.close();
    await closeDb();
    process.exit(0);
  };

  process.on("SIGINT", () => {
    void shutdown("SIGINT");
  });
  process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
  });

  await app.listen({ port: env.PORT, host: "0.0.0.0" });
}

start().catch(async (error) => {
  console.error("Failed to start server:", error);
  await closeDb();
  process.exit(1);
});
