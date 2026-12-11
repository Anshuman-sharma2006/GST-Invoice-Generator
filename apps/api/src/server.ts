import { app } from "./app";
import { config } from "./config";
import { connectDatabase } from "./db";

async function start(): Promise<void> {
  await connectDatabase();
  app.listen(config.API_PORT, () => {
    console.log(`API listening on http://localhost:${config.API_PORT}`);
  });
}

void start().catch((error: unknown) => {
  console.error("API startup failed:", error);
  process.exitCode = 1;
});
