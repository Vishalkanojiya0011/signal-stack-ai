import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import {
  AIProvider,
  AIProviderNotConfiguredError,
  AIProviderUnavailableError,
} from "./types";
import { zodToGeminiJsonSchema } from "./jsonSchema";

/** Retries after the first attempt, per model (so up to 4 calls per model). */
const MAX_RETRIES = 3;
const DEFAULT_RETRY_BASE_DELAY_MS = 1000;
const MAX_RETRY_DELAY_MS = 10_000;
/** A single Gemini call that takes longer than this is aborted and treated as a temporary failure. */
const DEFAULT_REQUEST_TIMEOUT_MS = 90_000;
/** Overall budget for one generation (all retries + fallback), so a user action never hangs for many minutes. */
const DEFAULT_TOTAL_TIMEOUT_MS = 240_000;

class GeminiTimeoutError extends Error {
  constructor(ms: number) {
    super(`Gemini request timed out after ${ms}ms`);
    this.name = "GeminiTimeoutError";
  }
}

function readPositiveIntEnv(name: string): number | undefined {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

/** Runs a request with an AbortSignal and a hard timeout, so a stalled connection cannot block forever. */
async function withTimeout<T>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new GeminiTimeoutError(ms));
    }, ms);
  });
  try {
    return await Promise.race([run(controller.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** HTTP statuses that indicate a temporary Gemini-side problem worth retrying. */
const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);

const EMPTY_RESPONSE_MESSAGE = "Gemini returned an empty response body.";

function getCleanApiKey(): string {
  return (process.env.GEMINI_API_KEY || "").trim();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function stripMarkdownJsonFence(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

/** Removes the API key (and any `key=` query parameter) from text before it is logged or returned. */
function redactSecrets(text: string): string {
  let out = text.replace(/([?&]key=)[^&\s"']+/gi, "$1[REDACTED]");
  const key = getCleanApiKey();
  if (key.length > 0) out = out.split(key).join("[REDACTED]");
  return out;
}

/** Extracts an HTTP status from an SDK ApiError, or from the JSON error body in its message. */
function getErrorStatus(err: unknown): number | undefined {
  if (err && typeof err === "object" && "status" in err) {
    const status = Number((err as { status: unknown }).status);
    if (Number.isFinite(status) && status > 0) return status;
  }
  const msg = err instanceof Error ? err.message : String(err);
  const match = msg.match(/"code"\s*:\s*(\d{3})/) || msg.match(/\b(429|500|502|503|504)\b/);
  return match ? Number(match[1]) : undefined;
}

type FailureKind = "retryable" | "model_unavailable" | "invalid_output" | "fatal";

function classifyError(err: unknown): FailureKind {
  if (err instanceof GeminiTimeoutError) return "retryable";
  if (err instanceof Error && (err.name === "AbortError" || err.name === "TimeoutError")) return "retryable";
  if (err instanceof SyntaxError || err instanceof z.ZodError) return "invalid_output";
  if (err instanceof Error && err.message === EMPTY_RESPONSE_MESSAGE) return "invalid_output";
  const status = getErrorStatus(err);
  if (status !== undefined && RETRYABLE_STATUSES.has(status)) return "retryable";
  if (status === 404) return "model_unavailable";
  const msg = err instanceof Error ? err.message : String(err);
  if (/UNAVAILABLE|RESOURCE_EXHAUSTED|DEADLINE_EXCEEDED|fetch failed|ECONNRESET|ETIMEDOUT/i.test(msg)) {
    return "retryable";
  }
  return "fatal";
}

/** Minimal surface of the SDK client used here, so tests can inject a stub. */
export interface GeminiClientLike {
  models: {
    generateContent(request: {
      model: string;
      contents: string;
      config: Record<string, unknown> & { abortSignal?: AbortSignal };
    }): Promise<{ text?: string | undefined }>;
  };
}

export interface GeminiProviderOptions {
  /** Optional fallback model, defaults to GEMINI_FALLBACK_MODEL. Used only after the primary model fails temporarily. */
  fallbackModel?: string;
  /** Base delay for exponential backoff (delay = base * 2^(retry-1) + jitter). */
  retryBaseDelayMs?: number;
  /** Per-request timeout (defaults to GEMINI_REQUEST_TIMEOUT_MS, then 90s). */
  requestTimeoutMs?: number;
  /** Overall time budget for one generation (defaults to GEMINI_TOTAL_TIMEOUT_MS, then 240s). */
  totalTimeoutMs?: number;
  /** Injected client (tests). Defaults to a real GoogleGenAI client. */
  client?: GeminiClientLike;
}

export class GeminiAIProvider implements AIProvider {
  readonly name = "gemini";
  readonly model: string;
  readonly fallbackModel: string | undefined;
  private readonly retryBaseDelayMs: number;
  private readonly requestTimeoutMs: number;
  private readonly totalTimeoutMs: number;
  private readonly injectedClient: GeminiClientLike | undefined;

  constructor(model?: string, options: GeminiProviderOptions = {}) {
    this.model = (model || process.env.GEMINI_MODEL || "gemini-2.5-flash").trim();
    const fallback = (options.fallbackModel ?? process.env.GEMINI_FALLBACK_MODEL ?? "").trim();
    this.fallbackModel = fallback && fallback !== this.model ? fallback : undefined;
    const envDelay = Number(process.env.GEMINI_RETRY_BASE_DELAY_MS);
    this.retryBaseDelayMs =
      options.retryBaseDelayMs ??
      (Number.isFinite(envDelay) && envDelay >= 0 ? envDelay : DEFAULT_RETRY_BASE_DELAY_MS);
    this.requestTimeoutMs =
      options.requestTimeoutMs ?? readPositiveIntEnv("GEMINI_REQUEST_TIMEOUT_MS") ?? DEFAULT_REQUEST_TIMEOUT_MS;
    this.totalTimeoutMs =
      options.totalTimeoutMs ?? readPositiveIntEnv("GEMINI_TOTAL_TIMEOUT_MS") ?? DEFAULT_TOTAL_TIMEOUT_MS;
    this.injectedClient = options.client;
  }

  isConfigured(): boolean {
    const key = getCleanApiKey();
    return key.length > 10 && !key.includes("your_") && !key.includes("YOUR_");
  }

  private backoffDelay(retry: number): number {
    const exponential = this.retryBaseDelayMs * 2 ** (retry - 1);
    const jitter = Math.random() * this.retryBaseDelayMs * 0.25;
    return Math.min(exponential + jitter, MAX_RETRY_DELAY_MS);
  }

  async generateStructured<T>(params: {
    systemPrompt: string;
    userPrompt: string;
    schema: z.ZodType<T, z.ZodTypeDef, unknown>;
    temperature?: number;
  }): Promise<T> {
    if (!this.isConfigured()) {
      throw new AIProviderNotConfiguredError();
    }

    const client: GeminiClientLike =
      this.injectedClient ?? (new GoogleGenAI({ apiKey: getCleanApiKey() }) as unknown as GeminiClientLike);

    // Tell Gemini the exact JSON structure the app validates against, so field names match.
    const responseJsonSchema = zodToGeminiJsonSchema(params.schema as z.ZodTypeAny);
    const models = this.fallbackModel ? [this.model, this.fallbackModel] : [this.model];
    let lastError: unknown;
    let lastKind: FailureKind = "fatal";
    const deadline = Date.now() + this.totalTimeoutMs;
    let budgetExhausted = false;

    for (const model of models) {
      for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        if (attempt > 0) {
          const delay = this.backoffDelay(attempt);
          if (Date.now() + delay >= deadline) {
            budgetExhausted = true;
            break;
          }
          console.warn(
            `[gemini] ${model}: temporary failure (status ${getErrorStatus(lastError) ?? "n/a"}); ` +
              `retry ${attempt}/${MAX_RETRIES} in ${Math.round(delay)}ms`
          );
          await sleep(delay);
        }
        const remaining = deadline - Date.now();
        if (remaining <= 0) {
          budgetExhausted = true;
          break;
        }
        try {
          const timeoutMs = Math.min(this.requestTimeoutMs, remaining);
          const response = await withTimeout(timeoutMs, (abortSignal) =>
            client.models.generateContent({
              model,
              contents: params.userPrompt,
              config: {
                systemInstruction: params.systemPrompt,
                responseMimeType: "application/json",
                responseJsonSchema,
                temperature: params.temperature ?? 0.2,
                abortSignal,
              },
            })
          );

          const text = response.text;
          if (!text) {
            throw new Error(EMPTY_RESPONSE_MESSAGE);
          }

          const parsedJson = JSON.parse(stripMarkdownJsonFence(text));
          return params.schema.parse(parsedJson);
        } catch (err) {
          lastError = err;
          lastKind = classifyError(err);
          // Malformed output and temporary outages are retried; anything else (bad request,
          // auth, model not found) will not improve by retrying the same model.
          if (lastKind !== "retryable" && lastKind !== "invalid_output") break;
        }
      }

      if (budgetExhausted) {
        console.warn(`[gemini] time budget of ${this.totalTimeoutMs}ms used up; giving up`);
        break;
      }
      // Move on to the fallback model only when the primary failed for an availability reason
      // or kept returning unreadable output; bad requests or auth errors would fail there too.
      if (lastKind === "fatal") break;
      if (model !== models[models.length - 1]) {
        console.warn(`[gemini] ${model} unavailable after retries; switching to fallback model ${models[models.length - 1]}`);
      }
    }

    const status = getErrorStatus(lastError);
    const detail = redactSecrets(lastError instanceof Error ? lastError.message : String(lastError));
    console.error(`[gemini] generation failed (models: ${models.join(", ")}; status ${status ?? "n/a"}): ${detail}`);

    if (lastKind === "retryable" || lastKind === "model_unavailable") {
      throw new AIProviderUnavailableError(
        lastKind === "model_unavailable"
          ? `The configured Gemini model is not available. Check GEMINI_MODEL / GEMINI_FALLBACK_MODEL in .env.`
          : undefined,
        status
      );
    }
    if (lastKind === "invalid_output") {
      throw new Error("Gemini AI returned a response that could not be read after several attempts. Please try again.");
    }
    throw new Error(`Gemini AI generation failed: ${detail}`);
  }
}
