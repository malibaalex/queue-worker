/* eslint-disable @typescript-eslint/no-unused-vars */
import cookieParser from "cookie-parser";
import express, {
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from "express";
import { vi } from "vitest";

/**
 * Tiny app with ONE middleware in front of a probe route.
 * `reached` records whether the request got past the middleware.
 */
export function createProbe(
  method: "get" | "post",
  middleware: RequestHandler,
) {
  const reached = vi.fn();
  const app = express();

  app.use(express.json());
  app.use(cookieParser());

  app[method]("/probe", middleware, (req: Request, res: Response) => {
    reached();
    res.status(200).json({
      userId: req.currentUser?.id ?? null,
      status: req.currentUser?.status ?? null,
      profileId: req.currentUser?.userProfile?.id ?? null,
    });
  });

  // stand-in for the app's error handler
  app.use(
    (_error: unknown, _req: Request, res: Response, _next: NextFunction) => {
      res.status(500).json({ message: "server error" });
    },
  );

  return { app, reached };
}
