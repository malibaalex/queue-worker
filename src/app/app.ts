import type { Server } from "node:http";
import { randomUUID } from "node:crypto";

import cookieParser from "cookie-parser";
import cors from "cors";
import express, {
  type Application,
  type Request,
  type RequestHandler,
  type Response,
  type Router,
} from "express";
import helmet from "helmet";
import * as pinoHttp from "pino-http";

import Base from "@/core/base/base.js";
import { env } from "@/core/utils/utils-env.js";
import logger from "@/core/utils/utils-logger.js";
import type { IRoute } from "@/types/app.js";

import errorHandler from "./error-handler.js";

type RouteInput =
  IRoute | Router | { router: Router } | Record<string, unknown>;

type PinoHttpFactory = (options: Record<string, unknown>) => RequestHandler;

// pino-http's CJS export resolves differently under ESM and CJS interop.
const httpLogger = ((pinoHttp as unknown as { default?: unknown }).default ??
  pinoHttp) as unknown as PinoHttpFactory;

class App extends Base {
  private app: Application;

  constructor(routes: RouteInput[]) {
    super();
    this.app = express();
    this.initMiddlewares();
    this.initRoutes(routes);
    this.initDefaultRoute();
    this.initErrorHandler(); // must be registered last
  }

  private initMiddlewares(): void {
    // Real client IP behind a reverse proxy (needed for rate limiting).
    this.app.set("trust proxy", env.TRUST_PROXY);

    // 1. Security headers first (also removes x-powered-by).
    this.app.use(helmet());

    // 2. Logger early so every request, including parse failures, has an id.
    this.app.use(
      httpLogger({
        logger,
        genReqId: (_req: Request, res: Response) => {
          const id = randomUUID();
          res.setHeader("x-request-id", id);
          return id;
        },
      }),
    );

    // 3. CORS allowlist. Empty list means no cross-origin access.
    this.app.use(cors({ origin: env.CORS_ORIGINS, credentials: true }));

    // 4. Parsers
    this.app.use(express.json({ limit: "100kb" }));
    this.app.use(cookieParser(env.COOKIE_SECRET));
  }

  private initRoutes(routes: RouteInput[]): void {
    const registerRouter = (item: unknown): void => {
      if (!item) return;

      if (typeof item === "function" && "handle" in item) {
        this.app.use("/api", item as unknown as Router);
      } else if (typeof item === "object" && item !== null) {
        if ("router" in item && item.router) {
          registerRouter(item.router);
        } else if (Array.isArray(item)) {
          item.forEach(registerRouter);
        } else {
          Object.values(item as Record<string, unknown>).forEach(
            registerRouter,
          );
        }
      }
    };

    routes.forEach(registerRouter);
  }

  private initDefaultRoute(): void {
    this.app.get("/", (req: Request, res: Response) => {
      return this.welcome(req, res);
    });

    this.app.all("/", (_req: Request, res: Response) => {
      return this.respond(res, "METHOD_NOT_ALLOWED");
    });

    // Liveness probe: no auth, no rate limit, no database call.
    this.app.get("/health", (_req: Request, res: Response) => {
      return this.respond(res, "SUCCESS", { data: { status: "ok" } });
    });

    this.app.use("*splat", (_req: Request, res: Response) => {
      return this.respond(res, "NOT_FOUND");
    });
  }

  private initErrorHandler(): void {
    this.app.use(errorHandler.handler);
  }

  public listen(): Server {
    const server = this.app.listen(env.PORT, () => {
      this.listening(env.PORT);
    });

    server.on("error", (error) => {
      logger.fatal({ err: error }, "server failed to start");
      process.exit(1);
    });

    return server;
  }

  public get instance(): Application {
    return this.app;
  }
}

export default App;
