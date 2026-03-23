import { Request, Response, NextFunction } from "express";
import { config } from "../config";

export function apiKeyAuth(req: Request, res: Response, next: NextFunction) {
  const headerKey = req.header("x-api-key");
  if (!headerKey || headerKey !== config.apiKey) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}
