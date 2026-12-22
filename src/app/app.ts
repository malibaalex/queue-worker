import express from "express";

import healthRoutes from "@/app/routes/heath-routes.js";
import jobRoutes from "@/app/routes/job-routes.js";

import errorHandler from "./error-handler.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");

  app.use(express.json({ limit: "100kb" }));

  app.use(healthRoutes);
  app.use(jobRoutes);

  app.use((_req, res) => {
    res.status(404).json({
      error: "Not Found",
    });
  });

  // Must be registered after routes and the 404 handler.
  app.use(errorHandler);

  return app;
}
