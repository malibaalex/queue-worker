import type { ErrorRequestHandler } from "express";

type HttpError = Error & {
  status?: number;
  statusCode?: number;
  type?: string;
};

const errorHandler: ErrorRequestHandler = (
  error: HttpError,
  _req,
  res,
  next,
) => {
  if (res.headersSent) {
    return next(error);
  }

  const status = error.status ?? error.statusCode;

  // Request body exceeds express.json() limit.
  if (status === 413 || error.type === "entity.too.large") {
    return res.status(413).json({
      error: "Payload Too Large",
    });
  }

  // Invalid JSON or malformed request.
  if (status === 400 || error.type === "entity.parse.failed") {
    return res.status(400).json({
      error: "Bad Request",
      message: "Invalid request body",
    });
  }

  console.error("Unhandled error:", error);

  return res.status(500).json({
    error: "Internal Server Error",
  });
};

export default errorHandler;
