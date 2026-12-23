
import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

const { add, getJob } = vi.hoisted(() => ({
  add: vi.fn(),
  getJob: vi.fn(),
}));

vi.mock("../src/queue/job-queue.js", () => ({
  default: {
    add,
    getJob,
  },
}));

import { createApp } from "../src/app/app.js";

const app = createApp();

describe("POST /jobs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("accepts a valid job", async () => {
    add.mockResolvedValue({
      id: "job-123",
    });

    const response = await request(app)
      .post("/jobs")
      .send({
        message: "Send welcome email",
        shouldFail: false,
      });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: "job-123",
      state: "waiting",
      message: "Job accepted",
    });

    expect(add).toHaveBeenCalledWith("demo-job", {
      message: "Send welcome email",
      shouldFail: false,
    });
  });

  it("rejects an empty message", async () => {
    const response = await request(app)
      .post("/jobs")
      .send({
        message: " ",
        shouldFail: false,
      });

    expect(response.status).toBe(400);
    expect(add).not.toHaveBeenCalled();
  });

  it("rejects a missing shouldFail field", async () => {
    const response = await request(app)
      .post("/jobs")
      .send({
        message: "Send welcome email",
      });

    expect(response.status).toBe(400);
    expect(add).not.toHaveBeenCalled();
  });

  it("returns 500 if adding a job fails", async () => {
    add.mockRejectedValue(new Error("Redis unavailable"));

    const response = await request(app)
      .post("/jobs")
      .send({
        message: "Send welcome email",
        shouldFail: false,
      });

    expect(response.status).toBe(500);
  });
});

describe("GET /jobs/:id", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns a job and its current state", async () => {
    getJob.mockResolvedValue({
      id: "job-123",
      attemptsMade: 0,
      data: {
        message: "Send welcome email",
        shouldFail: false,
      },
      returnvalue: null,
      failedReason: "",
      getState: vi.fn().mockResolvedValue("waiting"),
    });

    const response = await request(app).get("/jobs/job-123");

    expect(response.status).toBe(200);
    expect(response.body.id).toBe("job-123");
    expect(response.body.state).toBe("waiting");
    expect(response.body.attemptsMade).toBe(0);
  });

  it("returns 404 when the job does not exist", async () => {
    getJob.mockResolvedValue(null);

    const response = await request(app).get("/jobs/missing");

    expect(response.status).toBe(404);
    expect(response.body.error).toBe("Job not found");
  });
});
