import { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  const status = err instanceof ZodError ? 400 : (err as any).statusCode || 500;
  if (status >= 500) {
    console.error("Unhandled error", err);
  }
  res.status(status).json({
    error: err.message || "Internal Server Error",
    details: err instanceof ZodError ? err.issues : undefined,
  });
}
