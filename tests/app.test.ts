import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";

import { app } from "@tests/lib/app.js";
import { closeDb } from "@tests/lib/db.js";

describe("App (Express)", () => {
  afterAll(closeDb);

  it("responds with 200 and attaches x-request-id on GET /", async () => {
    const res = await request(app).get("/");

    expect(res.status).toBe(200);
    expect(res.headers["x-request-id"]).toEqual(expect.any(String));
    expect(res.headers["x-request-id"].length).toBeGreaterThan(0);
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("responds with 200 on GET /health", async () => {
    const res = await request(app).get("/health");

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ status: "ok" });
  });

  it.each(["POST", "PUT", "PATCH", "DELETE"] as const)(
    "rejects %s / with 405 method not allowed",
    async (method) => {
      const res = await request(app)[
        method.toLowerCase() as "post" | "put" | "patch" | "delete"
      ]("/");

      expect(res.status).toBe(405);
    },
  );

  it("returns 404 for unknown routes", async () => {
    const res = await request(app).get("/does-not-exist");

    expect(res.status).toBe(404);
  });

  it("registers feature routes under /api", async () => {
    const res = await request(app).get("/api/v1/auth/me");

    expect(res.status).toBe(401);
  });

  it("rejects JSON payloads larger than 100kb", async () => {
    const oversizedPayload = { data: "x".repeat(120 * 1024) };

    const res = await request(app)
      .post("/api/v1/auth/signin")
      .send(oversizedPayload);

    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(600);
  });
});