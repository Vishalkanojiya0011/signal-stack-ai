import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { computeRecencyScore, computeSignalRanking } from "../src/lib/engines/ranking";
import { canonicalizeUrl, sha256 } from "../src/lib/crawler/fetcher";
import { parseInternalDocumentBuffer } from "../src/lib/parsers/internalDocs";
import { GeminiAIProvider } from "../src/lib/ai/gemini";
import { zodToGeminiJsonSchema } from "../src/lib/ai/jsonSchema";
import { InterviewQuestionBatchSchema, SignalAnalysisSchema } from "../src/lib/ai/types";
import { AIProviderNotConfiguredError, AIProviderUnavailableError, InitialResearchSchema } from "../src/lib/ai/types";

test("computeSignalRanking enforces separate measures and caps unverified evidence", () => {
  const verified = computeSignalRanking({
    relevanceScore: 90,
    businessImpactScore: 85,
    urgencyScore: 80,
    sourceReliabilityScore: 90,
    evidenceStrengthScore: 95,
    noveltyScore: 80,
    eventDate: new Date().toISOString().slice(0, 10),
    verificationStatus: "verified_fact",
  });

  const unverified = computeSignalRanking({
    relevanceScore: 90,
    businessImpactScore: 85,
    urgencyScore: 80,
    sourceReliabilityScore: 90,
    evidenceStrengthScore: 95,
    noveltyScore: 80,
    eventDate: new Date().toISOString().slice(0, 10),
    verificationStatus: "unverified_claim",
  });

  assert.equal(verified.evidenceStrengthScore, 95);
  assert.equal(unverified.evidenceStrengthScore, 58);
  assert.ok(verified.compositeImportanceScore > unverified.compositeImportanceScore);
  assert.equal(computeRecencyScore(new Date().toISOString().slice(0, 10)), 100);
});

test("canonicalizeUrl strips tracking query params and trailing slashes", () => {
  const a = canonicalizeUrl("https://www.meetuniversity.com/blog/?utm_source=x&utm_medium=y#top");
  const b = canonicalizeUrl("https://www.meetuniversity.com/blog");
  assert.equal(a, b);
  assert.equal(sha256(a), sha256(b));
});

test("parseInternalDocumentBuffer parses CSV, Excel (.xlsx), and TXT accurately", async () => {
  const csvBuf = Buffer.from("Company,Objection,Status\nAcme,Pricing too high,Lost\nBeta,Need SSO,Open", "utf-8");
  const csvParsed = await parseInternalDocumentBuffer("crm_export.csv", csvBuf);
  assert.equal(csvParsed.fileType, "csv");
  assert.equal(csvParsed.rowCount, 2);
  assert.match(csvParsed.extractedText, /Pricing too high/);

  const txtBuf = Buffer.from("Customer called asking for UK visa timeline updates.", "utf-8");
  const txtParsed = await parseInternalDocumentBuffer("call_notes.txt", txtBuf);
  assert.equal(txtParsed.fileType, "txt");
  assert.match(txtParsed.extractedText, /UK visa timeline/);

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Feedback");
  ws.addRow(["Student", "Complaint"]);
  ws.addRow(["Riya", "Scholarship filter confusing"]);
  const xlsxBuf = Buffer.from(await wb.xlsx.writeBuffer());
  const xlsxParsed = await parseInternalDocumentBuffer("feedback.xlsx", xlsxBuf);
  assert.equal(xlsxParsed.fileType, "xlsx");
  assert.match(xlsxParsed.extractedText, /Scholarship filter confusing/);
});

test("GeminiAIProvider refuses to fabricate outputs when GEMINI_API_KEY is missing", async () => {
  const prev = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "";
  const provider = new GeminiAIProvider();
  assert.equal(provider.isConfigured(), false);
  await assert.rejects(
    () =>
      provider.generateStructured({
        systemPrompt: "test",
        userPrompt: "test",
        schema: InitialResearchSchema,
      }),
    AIProviderNotConfiguredError
  );
  process.env.GEMINI_API_KEY = prev;
});

function geminiStub(responses: Array<() => { text?: string }>) {
  const calls: string[] = [];
  let i = 0;
  return {
    calls,
    client: {
      models: {
        async generateContent(req: { model: string }) {
          calls.push(req.model);
          const next = responses[Math.min(i++, responses.length - 1)];
          return next();
        },
      },
    },
  };
}

function gemini503(): never {
  const err = new Error(
    '{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}'
  ) as Error & { status: number };
  err.status = 503;
  throw err;
}

const validResearch = JSON.stringify({
  summary: "s", industry: "i", productsServices: [], customerSegments: [], positioning: "p",
  verifiedFacts: [], assumptions: [],
});

async function withFakeKey<T>(fn: () => Promise<T>): Promise<T> {
  const prev = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-secret-key-1234567890";
  try {
    return await fn();
  } finally {
    process.env.GEMINI_API_KEY = prev;
  }
}

const researchParams = { systemPrompt: "sys", userPrompt: "user", schema: InitialResearchSchema };

test("GeminiAIProvider retries 503 with backoff and returns the successful response", async () => {
  await withFakeKey(async () => {
    const stub = geminiStub([gemini503, gemini503, () => ({ text: validResearch })]);
    const provider = new GeminiAIProvider("primary-model", { fallbackModel: "", retryBaseDelayMs: 1, client: stub.client });
    const result = await provider.generateStructured(researchParams);
    assert.equal(result.summary, "s");
    assert.deepEqual(stub.calls, ["primary-model", "primary-model", "primary-model"]);
  });
});

test("GeminiAIProvider stops after 3 retries and throws a friendly, key-free error", async () => {
  await withFakeKey(async () => {
    const stub = geminiStub([gemini503]);
    const provider = new GeminiAIProvider("primary-model", { fallbackModel: "", retryBaseDelayMs: 1, client: stub.client });
    await assert.rejects(
      () => provider.generateStructured(researchParams),
      (err: unknown) => {
        assert.ok(err instanceof AIProviderUnavailableError);
        assert.equal(err.upstreamStatus, 503);
        assert.match(err.message, /temporarily busy/);
        assert.doesNotMatch(err.message, /test-secret-key/);
        return true;
      }
    );
    assert.equal(stub.calls.length, 4); // 1 attempt + 3 retries
  });
});

test("GeminiAIProvider switches to the configured fallback model after the primary stays unavailable", async () => {
  await withFakeKey(async () => {
    const stub = geminiStub([gemini503, gemini503, gemini503, gemini503, () => ({ text: validResearch })]);
    const provider = new GeminiAIProvider("primary-model", { fallbackModel: "fallback-model", retryBaseDelayMs: 1, client: stub.client });
    const result = await provider.generateStructured(researchParams);
    assert.equal(result.industry, "i");
    assert.deepEqual(stub.calls, ["primary-model", "primary-model", "primary-model", "primary-model", "fallback-model"]);
  });
});

test("GeminiAIProvider does not retry non-transient errors and redacts the API key", async () => {
  await withFakeKey(async () => {
    const stub = geminiStub([
      () => {
        const err = new Error("API key not valid: test-secret-key-1234567890 (url ?key=test-secret-key-1234567890)") as Error & { status: number };
        err.status = 400;
        throw err;
      },
    ]);
    const provider = new GeminiAIProvider("primary-model", { fallbackModel: "fallback-model", retryBaseDelayMs: 1, client: stub.client });
    await assert.rejects(
      () => provider.generateStructured(researchParams),
      (err: unknown) => {
        assert.ok(err instanceof Error && !(err instanceof AIProviderUnavailableError));
        assert.doesNotMatch(err.message, /test-secret-key/);
        return true;
      }
    );
    assert.deepEqual(stub.calls, ["primary-model"]);
  });
});

test("GeminiAIProvider aborts a hung request, retries it, and respects the overall time budget", async () => {
  await withFakeKey(async () => {
    let signalAborted = false;
    const calls: string[] = [];
    const hangThenSucceed = {
      models: {
        async generateContent(req: { model: string; config: { abortSignal?: AbortSignal } }) {
          calls.push(req.model);
          if (calls.length === 1) {
            return new Promise<{ text?: string }>((_, reject) => {
              req.config.abortSignal?.addEventListener("abort", () => {
                signalAborted = true;
                reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
              });
            });
          }
          return { text: validResearch };
        },
      },
    };
    const provider = new GeminiAIProvider("primary-model", {
      fallbackModel: "", retryBaseDelayMs: 1, requestTimeoutMs: 30, client: hangThenSucceed,
    });
    const result = await provider.generateStructured(researchParams);
    assert.equal(result.summary, "s");
    assert.equal(signalAborted, true);
    assert.equal(calls.length, 2);

    const alwaysHang = { models: { generateContent: () => new Promise<{ text?: string }>(() => {}) } };
    const budgeted = new GeminiAIProvider("primary-model", {
      fallbackModel: "fallback-model", retryBaseDelayMs: 1, requestTimeoutMs: 1000, totalTimeoutMs: 80, client: alwaysHang,
    });
    const started = Date.now();
    await assert.rejects(() => budgeted.generateStructured(researchParams), AIProviderUnavailableError);
    assert.ok(Date.now() - started < 1000, "overall budget should stop retries early");
  });
});

test("zodToGeminiJsonSchema describes the exact fields, types and limits the app validates", () => {
  const research = zodToGeminiJsonSchema(InitialResearchSchema) as any;
  assert.equal(research.type, "object");
  assert.deepEqual(research.properties.assumptions.items.required, ["hypothesis", "rationale"]);
  assert.deepEqual(research.properties.verifiedFacts.items.properties.evidenceUrl, { type: "string" });

  const signal = zodToGeminiJsonSchema(SignalAnalysisSchema) as any;
  assert.deepEqual(signal.properties.relevanceScore, { type: "integer", minimum: 0, maximum: 100 });
  assert.deepEqual(signal.properties.classification.enum, ["opportunity", "threat", "neutral"]);
  assert.ok(!signal.required.includes("skipReason"), "fields with defaults are optional");

  const batch = zodToGeminiJsonSchema(InterviewQuestionBatchSchema) as any;
  assert.equal(batch.properties.questions.minItems, 10);
  assert.equal(batch.properties.questions.maxItems, 10);
});

test("GeminiAIProvider sends the response JSON schema and falls back after unreadable output", async () => {
  await withFakeKey(async () => {
    const seen: Array<{ model: string; hasSchema: boolean }> = [];
    let n = 0;
    const client = {
      models: {
        async generateContent(req: { model: string; config: Record<string, unknown> }) {
          seen.push({ model: req.model, hasSchema: !!req.config.responseJsonSchema });
          n++;
          return { text: n <= 4 ? JSON.stringify({ assumptions: [{ wrong: "shape" }] }) : validResearch };
        },
      },
    };
    const provider = new GeminiAIProvider("primary-model", { fallbackModel: "fallback-model", retryBaseDelayMs: 1, client });
    const result = await provider.generateStructured(researchParams);
    assert.equal(result.summary, "s");
    assert.ok(seen.every((c) => c.hasSchema));
    assert.equal(seen.at(-1)?.model, "fallback-model");
  });
});
