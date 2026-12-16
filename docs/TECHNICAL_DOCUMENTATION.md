# Signal Stack AI — Technical Documentation

**Project Owner & Developer:** Vishal Kanojiya (`Vishalkanojiya0011`)  
**Version:** 1.0 | **Scope:** Architecture, Source Discovery, Crawling, Ranking, AI Analysis, Scheduling & Reliability

---

## 1. System Architecture

Signal Stack AI is implemented as a unified full-stack TypeScript application built on **Next.js 15 (App Router)**, **React 19**, **Prisma ORM**, and **SQLite** (`prisma/dev.db`). Keeping the frontend, REST API layer, AI orchestration, crawler, document parsers, and `node-cron` scheduler inside one TypeScript codebase eliminates cross-runtime deployment friction while maintaining strict separation of concerns across `src/lib/`:

- **`src/lib/db.ts` & `prisma/schema.prisma`**: Relational persistence for `Company`, `InterviewQA`, `Competitor`, `SignalSource`, `CrawlRun`, `SourceSnapshot`, `InternalDocument`, `IntelligenceSignal`, `MondayBrief`, `BriefActionItem`, `SourceAuditReport`, `AutomationLog`, and `ContextReassessmentLog`.
- **`src/lib/ai/`**: Provider-agnostic `AIProvider` interface (`types.ts`, `provider.ts`) backed by `GeminiAIProvider` (`gemini.ts`) using `@google/genai` with strict `Zod` schema validation.
- **`src/lib/crawler/`**: Polite HTTP/HTML/RSS/Playwright fetcher (`fetcher.ts`), `robots.txt` + per-domain rate limiter (`robots.ts`), and free public search discovery (`search.ts`).
- **`src/lib/engines/`**: Domain engines for Initial Research, Adaptive Interview, Signal Stack Discovery & Context Reassessment, Monitoring & Deduplication, Internal Document Analysis, Ranking, Monday Brief Generation, and Monthly Source Health Audit.
- **`src/lib/scheduler/cron.ts` & `src/instrumentation.ts`**: Background `node-cron` dispatcher initialized automatically when the Next.js Node server boots.

---

## 2. Source Discovery & Signal Stack Methodology

Source discovery avoids blind bulk scraping by combining **founder interview context** with **live public search**:

1. **Initial Public Context (`gatherCompanyPublicContext`)**: Fetches the company homepage (plus up to 4 high-signal internal links such as `/about`, `/pricing`, `/blog`, `/solutions`), extracts `<link rel="alternate">` RSS/Atom feeds, and queries DuckDuckGo HTML lite and Google News RSS for company mentions and reviews.
2. **4-Pillar Stack Generation (`discoverSignalStackForCompany`)**: Runs targeted queries for competitors/substitutes, customer pain discussions (forums, Reddit, reviews), and market/regulatory trends (Google News RSS + Hacker News Algolia). Gemini synthesizes 5–10 `Competitor` profiles and ~20+ justified `SignalSource` records, each storing `reasonForInclusion`, `specificityNote`, `recencyNote`, `credibilityNote`, and `credibilityScore`.
3. **Business Context Reassessment (`reassessSignalStackOnContextChange`)**: When the founder edits the Company Intelligence Profile or triggers a context shift, the engine increments `businessContextVersion`, marks stale sources as `declining_relevance` with a written `reassessmentNote`, proposes new `discovered` sources for approval, and records a `ContextReassessmentLog`.

---

## 3. Polite Crawling, Deduplication & Internal Ingestion

- **`robots.txt` & Rate Limiting (`src/lib/crawler/robots.ts`)**: Before every HTTP request, `checkRobotsAllowed()` fetches and caches `<origin>/robots.txt` (30-minute TTL) using `robots-parser`. Disallowed URLs are skipped and recorded with `robotsAllowed: false`. `waitForDomainRateLimit()` enforces a minimum 1,200ms delay (or higher if `Crawl-delay` is specified in `robots.txt`) per hostname. Authentication walls and paywalls are never bypassed.
- **Hybrid Extraction (`src/lib/crawler/fetcher.ts`)**:
  - XML/RSS/Atom feeds are parsed with `fast-xml-parser` into structured items (`title`, `url`, `publishedAt`, `snippet`).
  - HTML pages are parsed with `cheerio` after stripping `<script>`, `<style>`, and `<svg>`. If extracted text is below 250 characters (indicating a JS-rendered SPA), `fetchWithPlaywright()` optionally renders the DOM via headless Chromium.
- **Deduplication**: `canonicalizeUrl()` strips fragments and tracking parameters (`utm_*`, `fbclid`, `gclid`, `ref`), and `sha256()` hashes both page content (`lastContentHash`) and candidate signal identity (`canonicalUrl::title`) so unchanged pages and duplicate items are skipped and counted in `CrawlRun.duplicatesSkipped`.
- **Internal Documents (`src/lib/parsers/internalDocs.ts`)**: Parses `.csv` (`papaparse`), `.xlsx`/`.xls` (`exceljs`), `.pdf` (`pdf-parse`), and `.txt`/`.md` uploads into structured text for AI extraction of customer objections, lost-deal reasons, product requests, sales patterns, and emerging risks.

---

## 4. Intelligence Analysis & Multi-Dimensional Ranking

- **Evidence vs. Interpretation**: `SignalAnalysisSchema` enforces separate fields for factual observation (`whatHappened`, `evidenceSnippet`, `verificationStatus`) versus `strategicInterpretation` and `recommendedAction`. AI confidence is never treated as proof of truth.
- **Ranking Formula (`src/lib/engines/ranking.ts`)**: Maintains separate scores (`0–100`) for `sourceReliabilityScore`, `evidenceStrengthScore` (capped by `verificationStatus`: `verified_fact` <= 100, `corroborated` <= 92, `internal_record` <= 88, `unverified_claim` <= 58), `relevanceScore`, `businessImpactScore`, `urgencyScore`, `recencyScore` (age-decay curve), and `noveltyScore`. Weighted composite score:

$$\text{Composite} = 0.26(\text{Relevance}) + 0.24(\text{Impact}) + 0.16(\text{Urgency}) + 0.12(\text{Reliability}) + 0.10(\text{Capped Evidence}) + 0.06(\text{Recency}) + 0.06(\text{Novelty})$$

---

## 5. AI Integration, Scheduling & Reliability

- **Gemini Free Tier & Failure Handling**: `GeminiAIProvider` uses structured JSON mode (`responseMimeType: "application/json"`) validated by `Zod`. Transient 429/503 errors retry with exponential backoff (up to 3 attempts). When `GEMINI_API_KEY` is absent, the app throws `AIProviderNotConfiguredError` (HTTP `428`) and displays configuration instructions rather than fabricating AI outputs.
- **Dual Independent Automation (`src/lib/scheduler/cron.ts`)**: A `node-cron` minute dispatcher evaluates each company's `timeZone` via `Intl.DateTimeFormat` and triggers:
  1. **Weekly Intelligence Brief** (`briefingDay` + `briefingTime`): executes `runCrawlAndAnalyze` -> `generateMondayMorningBrief`.
  2. **Monthly Signal Stack Audit** (`monthlyAuditDay` + `monthlyAuditTime`): executes `checkUrlHeadOrGet` dead-link checks, duplicate canonical URL detection, declining-relevance flags, fresh news discovery, and generates a `SourceAuditReport`.
- **Observability**: Every scheduled and manual run writes an `AutomationLog` (`running` -> `success` | `failed`) surfaced directly in the Dashboard Settings tab.

---

**Developed by Vishal Kanojiya**
