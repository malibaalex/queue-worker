import type { ErrorRequestHandler } from "express";

import Base from "@/core/base/base.js";
import logger from "@/core/utils/utils-logger.js";

type HttpError = Error & {
  status?: number;
  statusCode?: number;
  type?: string;
};

class ErrorHandler extends Base {
  public readonly handler: ErrorRequestHandler = (
    error: HttpError,
    req,
    res,
    next,
  ) => {
    // Too late to send a new response; let Express close the connection.
    if (res.headersSent) {
      return next(error);
    }

    // req.log comes from pino-http and carries the request id.
    const log = req.log ?? logger;
    const status = error.status ?? error.statusCode;

    // Body too large (express.json limit exceeded)
    if (status === 413 || error.type === "entity.too.large") {
      log.warn({ err: error }, "payload too large");
      return this.respond(res, "PAYLOAD_TOO_LARGE");
    }

    // Malformed JSON, unsupported charset, aborted request, etc.
    if (error.type === "entity.parse.failed" || status === 400) {
      log.warn({ err: error }, "bad request");
      return this.respond(res, "BAD_REQUEST", {
        message: "Invalid request body",
      });
    }

    // Anything else is a bug or an infrastructure failure.
    // Log everything, return nothing about it (no message, no stack).
    log.error({ err: error }, "unhandled error");
    return this.respond(res, "SERVER_ERROR");
  };
}

export default new ErrorHandler();
