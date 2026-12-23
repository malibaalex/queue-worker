import type { Job } from "bullmq";

import { DemoJobData, DemoJobResult } from "@/jobs/job-type.js";

const processDemoJob = async (
  job: Job<DemoJobData>,
): Promise<DemoJobResult> => {
  console.info(`Processing job ${job.id}: ${job.data.message}`);

  if (job.data.shouldFail) {
    throw new Error("Poison message: processing failed");
  }

  return {
    message: `Successfully processed: ${job.data.message}`,
  };
};

export default processDemoJob;
