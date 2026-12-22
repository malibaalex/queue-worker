import "dotenv/config";
import { createServer } from "node:http";

import { createApp } from "./app/app.js";

const PORT = Number(process.env.PORT ?? 3000);

const app = createApp();
const server = createServer(app);

let closing = false;

const shutdown = (signal: string): void => {
  if (closing) return;

  closing = true;
  console.info(`Received ${signal}. Shutting down...`);

  const forceShutdown = setTimeout(() => {
    console.error("Forced shutdown: server did not close in time.");
    process.exit(1);
  }, 10_000);

  forceShutdown.unref();

  server.close((error) => {
    clearTimeout(forceShutdown);

    if (error) {
      console.error("Failed to close server:", error);
      process.exit(1);
    }

    console.info("HTTP server closed.");
    process.exit(0);
  });

  server.closeIdleConnections();
};

server.listen(PORT, () => {
  console.info(`Server listening on port ${PORT}`);
});

server.on("error", (error) => {
  console.error("Server failed to start:", error);
  process.exit(1);
});

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
