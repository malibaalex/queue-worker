import { Request, Response } from "express";
import {
  env,
  HTTP_MSG,
  HTTP_STATUS,
  logger,
  ResponseKey,
} from "@/core/utils/index.js";

class Base {
  protected respond(
    res: Response,
    key: ResponseKey,
    options: { message?: string; data?: unknown } = {},
  ): Response {
    const status = HTTP_STATUS[key];

    return res.status(status).json({
      status,
      message: options.message ?? HTTP_MSG[key],
      timestamp: new Date().toISOString(),
      requestId: res.getHeader("x-request-id"),
      data: options.data,
    });
  }

  protected listening(port: number | boolean): string {
    const message = `App listening on port ${port}`;
    if (env.NODE_ENV !== "test") {
      logger.info(message);
    }
    return message;
  }

  protected welcome(_req: Request, res: Response): Response {
    return this.respond(res, "SUCCESS", {
      message: HTTP_MSG.WELCOME,
      data: { status: "ok" },
    });
  }
}

export default Base;
