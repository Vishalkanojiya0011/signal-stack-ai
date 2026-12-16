# Cost Statement & Free-Tier Disclosure

**Project:** Signal Stack AI — Company Intelligence & Executive Briefing Engine  
**Owner & Developer:** Vishal Kanojiya (`Vishalkanojiya0011`)  
**Total Monetary Cost:** **$0.00 (100% Free & Open-Source / Free Tier)**

---

## 1. Software & Infrastructure Cost Breakdown

| Component | Technology Chosen | License / Tier | Cost |
| --- | --- | --- | --- |
| Web Framework & UI | Next.js 15, React 19, TypeScript, Tailwind CSS, Lucide | MIT Open-Source | $0 |
| Database & ORM | SQLite (local file `prisma/dev.db`) + Prisma ORM | Apache-2.0 / Public Domain | $0 |
| AI / LLM Engine | Google Gemini API (`gemini-2.5-flash` via `@google/genai`) | Google AI Studio Free Tier | $0 |
| Web Crawling & Feeds | `fetch`, `cheerio`, `playwright`, `robots-parser`, `fast-xml-parser` | MIT / Apache-2.0 | $0 |
| Internal File Parsing | `papaparse` (CSV), `exceljs` (Excel), `pdf-parse` (PDF) | MIT | $0 |
| Task Scheduling | `node-cron` (in-process Node scheduler) | ISC Open-Source | $0 |
| Validation & Testing | `zod`, `tsx`, `node:test` | MIT | $0 |
| Paid Scraping / Paid APIs | **None used** | N/A | $0 |

---

## 2. Free-Tier Service Limitations & Mitigations

1. **Google Gemini Free Tier (`GEMINI_API_KEY`):**
   - Subject to Google AI Studio free-tier rate limits (Requests Per Minute / Requests Per Day / Tokens Per Minute quotas) and standard Google AI Studio free-tier terms.
   - **Mitigation:** `GeminiAIProvider` includes bounded exponential backoff retries on `429 RESOURCE_EXHAUSTED` responses, caps crawled excerpts sent per prompt (`3,500–5,000` chars), and skips AI calls on unchanged/duplicate URLs via SHA-256 content hashing.
   - If `GEMINI_API_KEY` is not set, the system does **not** fall back to fabricated AI outputs; it preserves real crawled snapshots and displays an explicit configuration prompt.
2. **Public Web Crawling & Search Discovery:**
   - Free search endpoints (DuckDuckGo HTML lite, Google News RSS, Hacker News Algolia) may throttle high-frequency bursts or omit pages blocked by site `robots.txt` / Cloudflare / login gates.
   - **Mitigation:** Per-domain rate limiting (`1,200ms+` delay), strict `robots.txt` respect, and explicit limitation reporting in the Monday Morning Brief when live or historical data is unavailable.
3. **Local SQLite & In-Process `node-cron`:**
   - SQLite supports single-writer local persistence without external DB hosting fees.
   - In-process `node-cron` runs while the Next.js server process is active (for 24/7 cloud execution, free OS cron/Task Scheduler or a persistent Node host is required).

---

**Developed by Vishal Kanojiya**
