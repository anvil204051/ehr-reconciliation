import OpenAI from "openai";
import { config } from "../config";

type CacheEntry = { value: string; expiresAt: number };

// Minimal LRU cache to avoid ESM import issues with quick-lru
class SimpleLRU {
  private store = new Map<string, CacheEntry>();
  constructor(private maxSize: number) {}
  get(key: string): CacheEntry | undefined {
    const value = this.store.get(key);
    if (!value) return undefined;
    // Refresh recency
    this.store.delete(key);
    this.store.set(key, value);
    return value;
  }
  set(key: string, value: CacheEntry) {
    if (this.store.has(key)) this.store.delete(key);
    this.store.set(key, value);
    if (this.store.size > this.maxSize) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
  }
  delete(key: string) {
    this.store.delete(key);
  }
}

const cache = new SimpleLRU(50);

let openaiClient: OpenAI | null = null;
if (config.openAiApiKey && config.llmModel) {
  openaiClient = new OpenAI({
    apiKey: config.openAiApiKey,
    baseURL: config.openAiBaseUrl ?? undefined,
  } as any);
}

function getCached(key: string): string | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

function setCached(key: string, value: string) {
  cache.set(key, { value, expiresAt: Date.now() + config.cacheTtlMs });
}

export async function generateClinicalReasoning(prompt: string): Promise<string> {
  const cacheKey = prompt.slice(0, 2000);
  const cached = getCached(cacheKey);
  if (cached) return cached;

  if (!openaiClient) {
    const fallback =
      "LLM unavailable in this environment. Applied rule-based reasoning and safety checks instead.";
    setCached(cacheKey, fallback);
    return fallback;
  }

  try {
    const completion = await openaiClient.chat.completions.create({
      model: config.llmModel,
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content:
            "You are a clinical data reconciliation assistant. Be concise (<= 120 words).",
        },
        { role: "user", content: prompt },
      ],
    });
    const text = completion.choices[0]?.message?.content?.trim() ?? "";
    const result =
      text || "LLM returned empty response; defaulting to deterministic reasoning.";
    setCached(cacheKey, result);
    return result;
  } catch (err) {
    console.error("LLM error", err);
    const fallback =
      "LLM call failed; using deterministic reasoning and rule-based safety checks.";
    setCached(cacheKey, fallback);
    return fallback;
  }
}
