import { z } from "zod";
import Base from "@/core/base/base.js";
import type { Request, RequestHandler } from "express";
import { logger } from "@/core/utils/index.js";

export type Rule =
  | { source: "body"; schema: z.ZodType }
  | { source: "params"; schema: z.ZodType }
  | { source: "query"; schema: z.ZodType };

class Validator extends Base {
  /**
   * Reads the request property associated with a validation source.
   */
  private get(req: Request, source: Rule["source"]): unknown {
    switch (source) {
      case "body":
        return req.body;

      case "params":
        return req.params;

      case "query":
        return req.query;
    }
  }

  /**
   * Replaces the request property with its validated value.
   */
  private set(req: Request, source: Rule["source"], value: unknown): void {
    switch (source) {
      case "body":
        req.body = value;
        break;

      case "params":
        req.params = value as Request["params"];
        break;

      case "query":
        Object.defineProperty(req, "query", {
          value,
          writable: true,
          configurable: true,
        });
        break;
    }
  }

  /**
   * Validates one request source and replaces it with parsed data.
   * Returns an error message when validation fails.
   */
  private validate(
    req: Request,
    source: Rule["source"],
    schema: z.ZodType,
  ): string | undefined {
    const result = schema.safeParse(this.get(req, source));

    if (!result.success) {
      return result.error.issues[0]?.message ?? "Invalid request";
    }

    this.set(req, source, result.data);

    return undefined;
  }

  /**
   * Creates a middleware that validates multiple request sources sequentially.
   * Stops at the first validation failure.
   */
  public use = (...rules: Rule[]): RequestHandler => {
    return (req, res, next) => {
      let currentSource: Rule["source"] | undefined;

      try {
        for (const rule of rules) {
          currentSource = rule.source;

          const error = this.validate(req, rule.source, rule.schema);

          if (error) {
            this.respond(res, "BAD_REQUEST", {
              message: error,
            });
            return;
          }
        }

        next();
      } catch (error) {
        logger.error(
          {
            err: error,
            source: currentSource,
          },
          "Request validation failed",
        );

        next(error);
      }
    };
  };

  /**
   * Backward-compatible single-source middleware methods.
   */
  public body = (schema: z.ZodType): RequestHandler =>
    this.use({ source: "body", schema });

  public params = (schema: z.ZodType): RequestHandler =>
    this.use({ source: "params", schema });

  public query = (schema: z.ZodType): RequestHandler =>
    this.use({ source: "query", schema });
}

export default new Validator();
