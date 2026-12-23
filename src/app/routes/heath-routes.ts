import redis from "@/config/redis.js";
import { Request, Response, Router } from "express";

const router = Router();

router.get("/health", async (_req: Request, res: Response) => {
  try {
    await redis.ping();

    return res.status(200).json({
      status: "ok",
      redis: "connected",
    });
  } catch {
    return res.status(503).json({
      status: "error",
      redis: "disconnected",
    });
  }
});

export default router;
