import { Queue } from "bullmq";
import redis from "@/config/redis.js";
import type { DemoJobData, DemoJobResult } from "@/jobs/job-type.js";

export const QUEUE_NAME = "demo-jobs";

const jobQueue = new Queue<DemoJobData, DemoJobResult>(QUEUE_NAME, {
  connection: redis,

  defaultJobOptions: {
    attempts: 4,

    backoff: {
      type: "fixed",
      delay: 1000,
    },

    // Keep failed jobs so we can inspect them.
    removeOnFail: false,
  },
});

export default jobQueue;
