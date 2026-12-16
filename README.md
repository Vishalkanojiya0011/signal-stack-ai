# Signal Stack AI — Company Intelligence & Executive Briefing Engine

**Project Owner & Developer:** Vishal Kanojiya  
**GitHub:** [Vishalkanojiya0011](https://github.com/Vishalkanojiya0011)  
**Assignment:** EDXSO AI Engineer Intern — Assignment 1 (Signal Stack)

---

## Overview

**Signal Stack AI** turns any company into a continuously monitored, decision-ready intelligence workspace. Given a company name and website URL, the platform:

1. **Researches the Company Live** — Crawls public pages (respecting `robots.txt` and rate limits) and searches public web/news indices, clearly separating **Verified Facts** (with source snippets and URLs) from **Assumptions**.
2. **Conducts an Adaptive 10-Question Founder Interview** — Generates 10 company-specific questions grounded in initial research, asks one question at a time, remembers previous answers, generates relevant follow-ups, supports skipping confidential questions, and allows editing any answer later.
3. **Builds a 4-Pillar Signal Stack** —
   - **Customers:** Forums, communities, reviews, and problem-space discussions capturing actual customer language and unmet needs.
   - **Competitors:** 5–10 relevant direct and substitute competitors with monitoring focus and business impact rationale.
   - **Market:** Regulatory, industry, economic, and technology developments.
   - **Internal Intelligence:** File upload pipeline supporting **CSV, Excel (`.xlsx`/`.xls`), PDF, and TXT** (CRM exports, sales call transcripts, support tickets, product feedback).
4. **Monitors Sources with Deduplication & History** — Polite `robots.txt`-compliant crawler (`fetch` + `Cheerio` + `fast-xml-parser` RSS/Atom + `Playwright` JS fallback) with SHA-256 content hashing, URL canonicalization, and full `CrawlRun` / `SourceSnapshot` history in SQLite.
5. **Analyses & Ranks Intelligence Signals** — Separates **verified observations & evidence** from **strategic interpretation** and scores signals across separate dimensions: **Source Reliability**, **Evidence Strength**, **Strategic Relevance**, **Business Impact**, **Urgency**, **Recency**, and **Novelty**.
6. **Generates 10-Section Monday Morning Intelligence Briefs** — Includes Executive Summary, Customer Signals, Competitor Intelligence, Market Intelligence, Internal Business Intelligence, Opportunities Identified, Risks & Threats, Recommended Actions (with interactive tracking), Watchlist, and Source Appendix, plus Markdown download and Email-ready HTML export.
7. **Runs Automated Weekly Briefs & Monthly Source-Health Audits** — Powered by `node-cron` with timezone-aware per-company scheduling and full dashboard failure visibility.

---

## Technology Stack (100% Free & Open-Source / Free Tier)

- **Framework:** Next.js 15 (App Router), React 19, TypeScript 5
- **Styling & UI:** Tailwind CSS v4, Lucide React
- **Database & ORM:** SQLite (`prisma/dev.db`) with Prisma ORM v6
- **AI Provider (Modular):** Google Gemini Free Tier (`@google/genai`, default `gemini-2.5-flash`)
- **Crawling & Parsing:** `cheerio`, `playwright`, `robots-parser`, `fast-xml-parser`
- **Internal Document Parsers:** `papaparse` (CSV), `exceljs` (Excel), `pdf-parse` (PDF)
- **Scheduling:** `node-cron`
- **Validation:** `zod`

---

## Windows Setup Instructions

### Prerequisites
- **Node.js v24.20.0+** and **npm 11+** (already installed at `C:\Program Files\nodejs`)
- **Git** (optional, for version control)
- A **free Google Gemini API Key** from [Google AI Studio](https://aistudio.google.com/apikey)

### Step-by-Step Installation (PowerShell)

```powershell
# 1. Navigate to the project folder
cd C:\Users\HP\signal-stack-ai

# 2. Install local project dependencies (no global installs required)
npm install

# 3. (Optional) Install Playwright Chromium browser for JS-heavy SPA crawling
npx playwright install chromium

# 4. Configure environment variables
Copy-Item .env.example .env
# Edit .env and set your free GEMINI_API_KEY:
# GEMINI_API_KEY="your_free_google_ai_studio_key"

# 5. Generate Prisma client and initialize SQLite database
npx prisma generate
npx prisma db push

# 6. Start the development server (or production build)
npm run dev
```

Open **http://localhost:3000** in your browser.

For production mode:
```powershell
npm run build
npm run start
```

---

## Reproducing the Mandatory Demonstration (MeetUniversity + 2 Companies)

Once `GEMINI_API_KEY` is configured in `.env`, run the automated end-to-end demonstration script:

```powershell
npm run demo
```

This script executes the full workflow against **MeetUniversity** (`https://www.meetuniversity.com`), **Linear** (`https://linear.app`), and **Stripe** (`https://stripe.com`):
1. Runs live initial research & verified-vs-assumption classification.
2. Completes the 10-question company-specific interview and synthesizes the Company Intelligence Profile.
3. Discovers 5–10 competitors and 20+ justified sources across Customers, Competitors, and Market.
4. Uploads and analyzes Internal CSV CRM/objection data.
5. Crawls approved sources, deduplicates content, and ranks collected intelligence signals.
6. Generates 10-section Monday Morning Briefs and exports them to `docs/reports/`.
7. Runs the Monthly Signal Stack Health Audit.
8. Executes a Business Context Change reassessment on MeetUniversity to verify dynamic source deprecation and recommendation.

---

## Testing Commands

```powershell
# TypeScript type-check
npx tsc --noEmit

# Unit & parser/ranking/AI-guard tests
npm run test

# Live web crawler smoke test (no AI key required)
npm run smoke:crawl

# Production build check
npm run build
```

---

## Project Structure

```text
signal-stack-ai/
├── prisma/
│   └── schema.prisma              # SQLite schema (11 relational models)
├── scripts/
│   ├── run-demo.ts                # End-to-end MeetUniversity + 2 companies demo
│   └── smoke-crawl.ts             # Live crawler verification script
├── src/
│   ├── app/
│   │   ├── api/                   # REST API routes (health, companies, research, interview, stack, crawl, upload, brief, audit)
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── components/
│   │   ├── SignalStackApp.tsx     # Main shell, navigation, footer ("Developed by Vishal Kanojiya")
│   │   └── dashboard/             # 8 complete dashboard views
│   ├── instrumentation.ts         # Auto-starts node-cron scheduler on Node boot
│   └── lib/
│       ├── ai/                    # Modular AIProvider interface & Gemini implementation
│       ├── crawler/               # robots.txt guard, rate limiter, Cheerio/Playwright/RSS fetcher, public search
│       ├── engines/               # Research, Interview, Signal Stack, Monitoring, Internal Analysis, Ranking, Brief, Audit
│       ├── parsers/               # CSV, Excel, PDF, TXT parsers
│       └── scheduler/             # node-cron weekly & monthly job dispatcher
├── tests/
│   └── core.test.ts               # Automated unit tests
├── docs/
│   ├── TECHNICAL_DOCUMENTATION.md # <=5-page architecture & engineering doc
│   ├── COST_STATEMENT.md          # Free/open-source cost & limit disclosure
│   └── TEST_EVIDENCE.md           # Observed verification results
├── .env.example
└── package.json
```

---

**Developed by Vishal Kanojiya** | GitHub: `Vishalkanojiya0011`
