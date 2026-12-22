import type { NextFunction, Request, Response, Router } from "express";

import type { UserWithProfile } from "./user.js";

export type HttpMethod = "get" | "post" | "put" | "patch" | "delete";

export interface IController {
  execute: (req: Request, res: Response, next: NextFunction) => Promise<void>;
}

export interface IMiddleware {
  handler: (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => Promise<void> | void;
}

export interface IRoute {
  path: string;
  router: Router;
}

export interface RateLimitOptions {
  windowMs: number;
  limit: number;
  keyGenerator?: (req: Request) => string;
  message?: string;
}

declare global {
  namespace Express {
    interface Request {
      currentUser?: UserWithProfile;
    }
  }
}
