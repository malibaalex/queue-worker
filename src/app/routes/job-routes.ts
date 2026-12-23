import { DemoJobData } from "@/jobs/job-type.js";
import jobQueue from "@/queue/job-queue.js";
import { NextFunction, Request, Response, Router } from "express";

const router = Router();

router.post(
  "/jobs",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { message, shouldFail } = req.body;

      if (
        typeof message !== "string" ||
        message.trim().length === 0 ||
        typeof shouldFail !== "boolean"
      ) {
        return res.status(400).json({
          error: "Invalid request body",
          expected: {
            message: "string",
            shouldFail: "boolean",
          },
        });
      }

      const data: DemoJobData = {
        message: message.trim(),
        shouldFail,
      };

      const job = await jobQueue.add("demo-job", data);
      return res.status(200).json({
        id: job.id,
        state: "waiting",
        message: "Job accepted",
      });
    } catch (error) {
      next(error);
    }
  },
);

router.get(
  "/jobs/:id",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const job = await jobQueue.getJob(req.params.id as string);

      if (!job) {
        return res.status(404).json({
          error: "Job not found",
        });
      }

      const state = await job.getState();

      return res.status(200).json({
        id: job.id,
        state,
        attemptsMade: job.attemptsMade,
        data: job.data,
        result: job.returnvalue,
        failedReason: job.failedReason,
      });
    } catch (error) {
      next(error);
    }
  },
);

export default router;
