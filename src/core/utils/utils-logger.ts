import pino from "pino";
import { env } from "./utils-env.js";

const isTest = env.NODE_ENV === "test";
const isDev = env.NODE_ENV === "development";
const level = isTest ? "silent" : (env.LOG_LEVEL ?? (isDev ? "debug" : "info"));

const targets: pino.TransportTargetOptions[] = [
  isDev
    ? { target: "pino-pretty", level, options: { colorize: true } }
    : { target: "pino/file", level, options: { destination: 1 } }, // 1 = stdout
];

// File logging is opt-in. Containers should log to stdout only.
if (env.LOG_TO_FILE) {
  targets.push({
    target: "pino-roll",
    level,
    options: {
      file: "./logs/app",
      extension: ".log",
      frequency: "daily",
      dateFormat: "yyyy-MM-dd",
      mkdir: true,
      symlink: true,
      limit: { count: 1 },
    },
  });
}

const logger = pino(
  {
    level,
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
      paths: [
        "req.headers.authorization",
        "req.headers.cookie",
        'res.headers["set-cookie"]',
        "*.password",
        "*.token",
        "*.accessToken",
        "*.refreshToken",
      ],
      censor: "[redacted]",
    },
  },
  isTest ? undefined : pino.transport({ targets }),
);

export default logger;
