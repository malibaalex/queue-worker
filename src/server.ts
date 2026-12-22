import { prisma } from "@/core/database/db.js";
import App from "./app/app.js";
import routes from "./app/routes/index.js";
import logger from "@/core/utils/utils-logger.js";

const server = new App(routes).listen();

let closing = false;

const shutdown = (reason: string, exitCode = 0): void => {
  if (closing) return;
  closing = true;
  logger.info({ reason }, "shutting down");

  // Hard stop if connections refuse to close.
  setTimeout(() => process.exit(1), 10_000).unref();

  server.close(async () => {
    await prisma.$disconnect();
    process.exit(exitCode);
  });
  server.closeIdleConnections();
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("unhandledRejection", (error) => {
  logger.fatal({ err: error }, "unhandledRejection");
  shutdown("unhandledRejection", 1);
});
process.on("uncaughtException", (error) => {
  logger.fatal({ err: error }, "uncaughtException");
  shutdown("uncaughtException", 1);
});
