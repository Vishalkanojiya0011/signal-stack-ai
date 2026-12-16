# Test Evidence & Verification Report

**Project:** Signal Stack AI — Company Intelligence & Executive Briefing Engine  
**Developer:** Vishal Kanojiya (`Vishalkanojiya0011`)  
**Verification Date:** 2026-12-15

---

## 1. Automated TypeScript, Build & Unit Tests

### TypeScript & Production Build
- Command: `npx tsc --noEmit` -> **Exited 0 (0 errors)**
- Command: `npm run build` -> **Exited 0** (`next build` compiled `/` and all 16 `/api/...` routes cleanly).

### Unit Tests (`npm run test` -> `tsx --test tests/*.test.ts`)
All **4 / 4** tests passed:
1. `computeSignalRanking enforces separate measures and caps unverified evidence` — **PASS**
2. `canonicalizeUrl strips tracking query params and trailing slashes` — **PASS**
3. `parseInternalDocumentBuffer parses CSV, Excel (.xlsx), and TXT accurately` — **PASS**
4. `GeminiAIProvider refuses to fabricate outputs when GEMINI_API_KEY is missing` — **PASS**

---

## 2. Live Next.js Server & SQLite Database API Verification

Started production server (`node_modules\next\dist\bin\next start -p 3011 -H 127.0.0.1`) and verified live HTTP + SQLite persistence:
- `GET /api/health` -> `200 OK`: `{"ok":true,"database":{"connected":true,"provider":"sqlite"},"ai":{"provider":"gemini","model":"gemini-2.5-flash","configured":false},"scheduler":{"active":true,"tasksCount":1}}`
- `POST /api/companies` (`MeetUniversity`, `https://www.meetuniversity.com`) -> `201 Created`, domain normalized to `meetuniversity.com`.
- `POST /api/companies/[id]/sources` -> `201 Created`, persisted source in SQLite.
- `GET /api/companies/[id]` -> `200 OK`, returned relational `sources` count `1`.
- `DELETE /api/companies/[id]` -> `200 OK`, cleaned up test record cleanly.

---

## 3. Live Public Website & RSS Crawl Smoke Test (`npm run smoke:crawl`)

Verified live `robots.txt` check + HTTP fetching + Cheerio HTML extraction + Google News RSS parsing:
- `https://www.meetuniversity.com` -> `robotsAllowed: true`, `httpStatus: 200`, `title: "Meet University"`, `textLength: 5483`, `internalLinksCount: 13`, `error: null`
- `https://linear.app` -> `robotsAllowed: true`, `httpStatus: 200`, `title: "Linear – Plan, build, and review software"`, `textLength: 4691`, `internalLinksCount: 40`, `error: null`
- `https://stripe.com` -> `robotsAllowed: true`, `httpStatus: 200`, `title: "Stripe | Financial Infrastructure to Grow Your Revenue"`, `textLength: 12000`, `internalLinksCount: 40`, `error: null`
- Google News RSS (`MeetUniversity OR study abroad India visa`) -> Returned **3** live news articles.

---

## 4. Pending Live AI Demonstration Runs (Requires `GEMINI_API_KEY`)

Because no `GEMINI_API_KEY` was configured in `.env` during automated verification, and per assignment rules **fabricated AI results are strictly prohibited**, the live Gemini-powered execution (`npm run demo`) for:
- MeetUniversity (10-question interview, >=20 sources, 5–10 competitors, Monday Brief, context-change reassessment),
- Linear & Stripe (2 additional industries), and
- Saving the 3 generated sample reports to `docs/reports/`

is ready to execute as soon as you add a free Google AI Studio key to `C:\Users\HP\signal-stack-ai\.env` and run:

```powershell
cd C:\Users\HP\signal-stack-ai
npm run demo
```

---

**Developed by Vishal Kanojiya**
