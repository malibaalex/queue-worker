import { Worker } from "bullmq";
import { DemoJobData, DemoJobResult } from "@/jobs/job-type.js";
import { QUEUE_NAME } from "@/queue/job-queue.js";
import processDemoJob from "@/jobs/job-processor.js";
import redis from "@/config/redis.js";

export const jobWorker = new Worker<DemoJobData, DemoJobResult>(
  QUEUE_NAME,
  processDemoJob,
  {
    connection: redis,

    // Process one job at a time so the lifecycle is easier to observe.
    concurrency: 1,
  },
);

jobWorker.on("completed", (job, result) => {
  console.info("Job completed:", {
    id: job.id,
    result,
  });
});

jobWorker.on("failed", (job, error) => {
  console.error("Job failed:", {
    id: job?.id,
    attemptsMade: job?.attemptsMade,
    error: error.message,
  });
});

jobWorker.on("error", (error) => {
  console.error("Worker error:", error);
});

jobWorker.on("ready", () => {
  console.info(`Worker listening on queue: ${QUEUE_NAME}`);
});
