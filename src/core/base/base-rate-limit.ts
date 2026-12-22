import { RequestHandler } from "express";
import Base from "@/core/base/base.js";
import { RateLimitOptions } from "@/types/app.js";
import logger from "@/core/utils/utils-logger.js";
import RateLimitUtils from "@/core/utils/utils-rate-limit.js";

type RateLimitParams = Parameters<RateLimitUtils["configure"]>[0];

class RateLimiter extends Base {
  private readonly requests = new Map<string, number[]>();
  private readonly cleanupTimer: NodeJS.Timeout;
  private readonly rateLimitHelper = new RateLimitUtils();

  protected readonly options: RateLimitOptions;

  constructor(params: RateLimitParams) {
    super();

    this.options = this.rateLimitHelper.configure(params);

    if (this.options.limit < 1 || this.options.windowMs <= 0) {
      throw new Error("Invalid rate limiter configuration");
    }

    this.cleanupTimer = setInterval(
      () => {
        const now = Date.now();

        for (const [key, timestamps] of this.requests.entries()) {
          const validTimestamps = timestamps.filter(
            (time) => time > now - this.options.windowMs,
          );

          if (validTimestamps.length === 0) {
            this.requests.delete(key);
          } else {
            this.requests.set(key, validTimestamps);
          }
        }
      },
      Math.max(this.options.windowMs, 60_000),
    );

    this.cleanupTimer.unref();
  }

  public middleware: RequestHandler = (req, res, next): void => {
    try {
      const now = Date.now();
      const key = this.options.keyGenerator?.(req) ?? req.ip ?? "unknown";
      const windowStart = now - this.options.windowMs;

      const timestamps = (this.requests.get(key) ?? []).filter(
        (time) => time > windowStart,
      );

      if (timestamps.length >= this.options.limit) {
        const retryAfter = Math.max(
          1,
          Math.ceil((timestamps[0] + this.options.windowMs - now) / 1000),
        );

        res.setHeader("Retry-After", retryAfter);

        this.respond(res, "TOO_MANY_REQUESTS", {
          message: this.options.message,
        });

        return;
      }

      timestamps.push(now);
      this.requests.set(key, timestamps);

      res.setHeader("RateLimit-Limit", this.options.limit);
      res.setHeader(
        "RateLimit-Remaining",
        this.options.limit - timestamps.length,
      );

      next();
    } catch (error) {
      logger.error({ err: error }, "Rate limiter execution failed");
      next(error);
    }
  };

  public destroy(): void {
    clearInterval(this.cleanupTimer);
    this.requests.clear();
  }
}

const RateLimit = {
  /**
   * Creates a rate limiting middleware.
   *
   * @param options - Configuration options:
   *   - `limit`: Max requests (default: 20)
   *   - `windowMs`: Time window in ms, or minutes if passed as a small number (default: 5 mins)
   *   - `message`: Custom error message
   *   - `keyGenerator`: Custom key generator function
   */
  create: (options: RateLimitParams) => {
    const limiter = new RateLimiter(options);

    return {
      middleware: limiter.middleware,
      destroy: () => limiter.destroy(),
    };
  },
};

export default RateLimit;
