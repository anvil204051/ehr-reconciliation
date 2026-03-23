import dotenv from "dotenv";

dotenv.config();

export const config = {
  port: Number(process.env.PORT) || 4000,
  apiKey: process.env.API_KEY || "dev-api-key",
  openAiApiKey: process.env.OPENAI_API_KEY,
  openAiBaseUrl: process.env.OPENAI_BASE_URL,
  llmModel: process.env.LLM_MODEL || "gpt-4o-mini",
  cacheTtlMs: Number(process.env.CACHE_TTL_MS) || 5 * 60 * 1000,
};

export const isProd = process.env.NODE_ENV === "production";
