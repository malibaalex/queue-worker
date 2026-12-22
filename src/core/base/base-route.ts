import { RequestHandler, Router } from "express";

import { HttpMethod, IController, IRoute } from "@/types/app.js";

interface RouteConfig {
  method: HttpMethod;
  route: string;
  middlewares?: RequestHandler[];
  controller: IController;
}

class BaseRoute implements IRoute {
  public readonly router = Router();

  constructor(
    public readonly path: string,
    config: RouteConfig,
  ) {
    const handlers: RequestHandler[] = [
      ...(config.middlewares ?? []),

      (req, res, next) => {
        void config.controller.execute(req, res, next);
      },
    ];

    this.router[config.method](`${this.path}${config.route}`, ...handlers);
  }
}

export default BaseRoute;
