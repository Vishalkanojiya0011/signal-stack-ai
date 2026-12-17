# Signal Stack AI: Deployment Report

Date: 2026-12-17

## 1. GitHub repository

- Intended URL: https://github.com/Vishalkanojiya0011/signal-stack-ai
- Status: **not created yet**. The GitHub API returns 404 for this repository. Creating it needs the owner's own sign-in at https://github.com/new (public, no README).

## 2. Git push status

- **Not pushed.** The project now has its own local Git repository on branch `main`, separate from the one covering the whole home folder. It has 3 commits:
  - `889a9ce` Initial commit
  - `f5ef3f5` Postgres/Render deployment preparation
  - `e6c56be` Revert of `f5ef3f5` (local hosting keeps SQLite)
- Before committing, every file was checked for secrets. `.env` and `prisma/dev.db` are excluded by `.gitignore`, and no API key is in any committed file.
- To push once the repository exists: `git remote add origin https://github.com/Vishalkanojiya0011/signal-stack-ai.git` then `git push -u origin main`. Git Credential Manager opens the official GitHub sign-in in the browser.

## 3. Live website URL

**https://accommodate-saskatchewan-horses-pasta.trycloudflare.com**

This is a temporary Cloudflare Quick Tunnel to the app running on the owner's PC. See section 10 for its limits.

## 4. Hosting platform

| Option | Result |
|---|---|
| Cloudflare Pages (`signal-stack-ai.pages.dev`) | **Not compatible.** The app needs a local SQLite file, an in-process `node-cron` scheduler and requests lasting up to several minutes. Cloudflare Pages/Workers would need a rewrite (D1 database, Cron Triggers), which was out of scope. |
| Render + Neon, free | Prepared (`render.yaml`, Postgres schema), then set aside because it needs Render, Neon and GitHub sign-ins. Preserved in commit `f5ef3f5`. |
| **Cloudflare Quick Tunnel (chosen)** | Free, no account. `cloudflared` 2026.12.0 (official, installed with winget) forwards the public URL to `http://localhost:3000`. |

## 5. Frontend and backend status

The app is one Next.js 15 server: the frontend pages and the `/api/*` backend run in the same process. It is running and reachable through the public URL, in Next.js development mode (`npm run dev`).

## 6. Database and environment

- Database: SQLite file `prisma/dev.db` on the PC. Data persists on disk and survives restarts.
- Uploaded internal documents are stored as extracted text in the database, not as files.
- Scheduler: `node-cron` runs inside the server while it is running.
- Environment: local `.env`, not committed. For the tunnel, two settings were added so AI retries finish before Cloudflare's 100-second limit: `GEMINI_REQUEST_TIMEOUT_MS="55000"` and `GEMINI_TOTAL_TIMEOUT_MS="70000"`.

## 7. Files modified for deployment

- `.env.example`: the real Gemini API key was replaced with a placeholder.
- `.env` (local only, not in Git): added the two timeout settings above.
- `DEPLOYMENT_REPORT.md`: this file.
- The Postgres/Render changes (`prisma/schema.prisma`, `render.yaml`, `src/lib/scheduler/cron.ts`, three API routes, `.env.example`) were committed and then reverted. The working tree matches the original app.

## 8. Errors fixed

- A real API key in `.env.example` would have been published to GitHub. It was replaced with a placeholder.
- Over the tunnel, slow AI calls could hit Cloudflare's 100-second cut-off and show a Cloudflare error page. The shorter AI timeouts make the app show its own "AI service is busy, try again" message instead.
- The first Quick Tunnel address never became reachable: Cloudflare's DNS still returned "does not exist" after 5 minutes. A new tunnel was requested and became reachable after about 5 minutes.

## 9. Testing results (real requests through the public URL, 2026-12-16 ~19:00 UTC)

| Check | Result |
|---|---|
| Home page | HTTP 200; title "Signal Stack AI — Company Intelligence & Executive Briefing Engine" |
| Page scripts (5 checked) | All HTTP 200 |
| `GET /api/health` | HTTP 200; database connected (7 companies), Gemini configured, scheduler active |
| `GET /api/companies` | HTTP 200; all 7 existing companies returned |
| Company detail (HCLTech) | 3 sources, 1 brief, 10 interview questions returned |
| `GET /api/companies/:id/signals` | HTTP 200 |
| Live AI company research (Gemini) | HTTP 200 in 69s; result saved (industry "EdTech / Online Education", 3 verified facts) |

Not tested through the public URL: creating a new company, answering interview questions, adding a source, and generating a new brief. They weren't run so as not to add test records to real data. They use the same server, database and Gemini setup as the steps tested above.

Earlier local tests (same app): 11 of 11 automated tests pass, the type check and production build pass, and live research and interview generation work against Gemini.

## 10. Remaining issues and manual steps

1. **The link is temporary.** It only works while the PC is on and both the dev server and `cloudflared` are running. It stops when the PC sleeps or the Claude Code session that started it ends. To start it again, run `npm run dev` in the project folder, then `"C:\Program Files (x86)\cloudflared\cloudflared.exe" tunnel --url http://localhost:3000` in a second terminal. Each run gives a **new** address, which can take about 5 minutes to become reachable.
2. **No login.** Anyone with the link can view and change data and use the Gemini quota. Share it only with people you trust.
3. **Long actions may time out over the link.** Brief generation crawls many sources and makes several AI calls. If it takes over 100 seconds, the browser shows a Cloudflare 524 error, but the server finishes the work; reload the page to see the result.
4. **Permanent hosting** needs one of these:
   - Render + Neon, free: create the GitHub repo and push, create a Neon database, revert commit `e6c56be`, then create a Render Blueprint and enter `DATABASE_URL` and `GEMINI_API_KEY` in Render.
   - A paid host such as Railway, about $5/month, which can keep SQLite on a volume.
5. **Rotate the Gemini API key** if `.env.example` was ever shared or committed elsewhere while it contained the real key.
