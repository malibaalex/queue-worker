import type { Request } from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// tests/setup.ts replaces this module with a pass-through, so load the real one
type RateLimitModule = typeof import("../../src/core/base/base-rate-limit.js");
const { default: RateLimit } = await vi.importActual<RateLimitModule>(
  "../../src/core/base/base-rate-limit.js",
);   

type Limiter = ReturnType<typeof RateLimit.create>;

const limiters: Limiter[] = [];

function create(options: Parameters<typeof RateLimit.create>[0]): Limiter {
  const limiter = RateLimit.create(options);
  limiters.push(limiter);
  return limiter;
}

function makeReq(ip = "1.1.1.1", email?: string): Request {
  return { ip, body: email ? { email } : {} } as unknown as Request;
}

function hit(limiter: Limiter, req: Request) {
  const res = {
    setHeader: vi.fn(),
    getHeader: vi.fn(),
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  };
  const next = vi.fn();

  limiter.middleware(req, res as never, next);

  return { res, next };
}

describe("RateLimit", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  });

  afterEach(() => {
    limiters.splice(0).forEach((limiter) => limiter.destroy());
    vi.useRealTimers();
  });

  it("allows requests up to the limit and reports remaining quota", () => {
    const limiter = create({ limit: 2, minutes: 1 });

    const first = hit(limiter, makeReq());
    const second = hit(limiter, makeReq());

    expect(first.next).toHaveBeenCalledOnce();
    expect(second.next).toHaveBeenCalledOnce();
    expect(first.res.setHeader).toHaveBeenCalledWith("RateLimit-Limit", 2);
    expect(first.res.setHeader).toHaveBeenCalledWith("RateLimit-Remaining", 1);
    expect(second.res.setHeader).toHaveBeenCalledWith("RateLimit-Remaining", 0);
  });

  it("blocks the request over the limit with 429 and Retry-After", () => {
    const limiter = create({ limit: 2, minutes: 1 });
    hit(limiter, makeReq());
    hit(limiter, makeReq());

    const blocked = hit(limiter, makeReq());

    expect(blocked.next).not.toHaveBeenCalled();
    expect(blocked.res.status).toHaveBeenCalledWith(429);
    expect(blocked.res.setHeader).toHaveBeenCalledWith("Retry-After", 60);
    expect(blocked.res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 429,
        message: expect.stringContaining("Too many requests"),
      }),
    );
  });

  it("shrinks Retry-After as the window elapses", () => {
    const limiter = create({ limit: 1, minutes: 1 });
    hit(limiter, makeReq());

    vi.advanceTimersByTime(30_000);
    const blocked = hit(limiter, makeReq());

    expect(blocked.res.setHeader).toHaveBeenCalledWith("Retry-After", 30);
  });

  it("allows requests again once the window has passed", () => {
    const limiter = create({ limit: 1, minutes: 1 });
    hit(limiter, makeReq());
    expect(hit(limiter, makeReq()).next).not.toHaveBeenCalled();

    vi.advanceTimersByTime(61_000);

    expect(hit(limiter, makeReq()).next).toHaveBeenCalledOnce();
  });

  it("does not count blocked requests against the window", () => {
    const limiter = create({ limit: 1, minutes: 1 });
    hit(limiter, makeReq());

    vi.advanceTimersByTime(30_000);
    hit(limiter, makeReq()); // blocked, must not extend the window
    vi.advanceTimersByTime(31_000);

    expect(hit(limiter, makeReq()).next).toHaveBeenCalledOnce();
  });

  it("tracks each IP separately", () => {
    const limiter = create({ limit: 1, minutes: 1 });
    hit(limiter, makeReq("1.1.1.1"));

    expect(hit(limiter, makeReq("1.1.1.1")).next).not.toHaveBeenCalled();
    expect(hit(limiter, makeReq("2.2.2.2")).next).toHaveBeenCalledOnce();
  });

  it("tracks each email separately on the same IP", () => {
    const limiter = create({ limit: 1, minutes: 1 });
    hit(limiter, makeReq("1.1.1.1", "a@example.com"));

    expect(
      hit(limiter, makeReq("1.1.1.1", "a@example.com")).next,
    ).not.toHaveBeenCalled();
    expect(
      hit(limiter, makeReq("1.1.1.1", "b@example.com")).next,
    ).toHaveBeenCalledOnce();
  });

  it("supports a custom key generator and message", () => {
    const limiter = create({
      limit: 1,
      minutes: 1,
      keyGenerator: () => "shared-key",
      message: "slow down",
    });
    hit(limiter, makeReq("1.1.1.1"));

    const blocked = hit(limiter, makeReq("2.2.2.2"));

    expect(blocked.next).not.toHaveBeenCalled();
    expect(blocked.res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "slow down" }),
    );
  });

  it("treats a small windowMs as minutes", () => {
    const limiter = create({ limit: 1, windowMs: 2 });
    hit(limiter, makeReq());

    const blocked = hit(limiter, makeReq());

    expect(blocked.res.setHeader).toHaveBeenCalledWith("Retry-After", 120);
  });

  it("rejects an invalid configuration", () => {
    expect(() => RateLimit.create({ limit: 0 })).toThrow(
      "Invalid rate limiter configuration",
    );
  });
});
