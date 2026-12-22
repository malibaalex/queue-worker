import Base from "@/core/base/base.js";
import { logger } from "@/core/utils/index.js";
import { Request, Response, NextFunction } from "express";

abstract class BaseMiddleware extends Base {
  protected abstract middleware(
    req: Request,
    res: Response,
    next: NextFunction,
  ): void | Promise<void>;

  public readonly handler = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      await this.middleware(req, res, next);
    } catch (error) {
      logger.error(
        {
          err: error,
          middleware: this.constructor.name,
        },
        "Middleware execution failed",
      );

      next(error);
    }
  };
}

export default BaseMiddleware;
