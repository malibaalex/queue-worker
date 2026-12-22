import Base from "@/core/base/base.js";
import { Request, Response, NextFunction } from "express";
import { logger } from "@/core/utils/index.js";

abstract class BaseController extends Base {
  protected abstract module(
    req: Request,
    res: Response,
  ): Promise<void | Response>;

  public async execute(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      await this.module(req, res);
    } catch (error) {
      logger.error(
        {
          err: error,
          controller: this.constructor.name,
        },
        "Controller execution failed",
      );

      next(error);
    }
  }
}

export default BaseController;
