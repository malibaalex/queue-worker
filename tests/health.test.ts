
import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

const { ping } = vi.hoisted(() => ({
  ping: vi.fn(),
}));

vi.mock("../src/config/redis.js", () => ({
  default: {
    ping,
  },
}));

import { createApp } from "../src/app/app.js";

const app = createApp();

describe("GET /health", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns healthy when Redis responds", async () => {
    ping.mockResolvedValue("PONG");

    const response = await request(app).get("/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: "ok",
      redis: "connected",
    });
  });

  it("returns unavailable when Redis does not respond", async () => {
    ping.mockRejectedValue(new Error("Redis unavailable"));

    const response = await request(app).get("/health");

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      status: "error",
      redis: "disconnected",
    });
  });
});
