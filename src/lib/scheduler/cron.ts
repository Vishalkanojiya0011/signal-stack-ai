import cron, { ScheduledTask } from "node-cron";
import type { Company } from "@prisma/client";
import { prisma } from "@/lib/db";
import { runCrawlAndAnalyze } from "@/lib/engines/monitoring";
import { generateMondayMorningBrief } from "@/lib/engines/briefing";
import { runMonthlySignalStackAudit } from "@/lib/engines/audit";

const globalForCron = globalThis as unknown as {
  __signalStackCronInitialized?: boolean;
  __signalStackTasks?: ScheduledTask[];
  __signalStackCompanyCache?: { companies: Company[]; loadedAt: number };
};

/**
 * How often the per-minute dispatcher reloads company schedules from the database.
 * Defaults to every minute; hosted deployments can raise it (CRON_COMPANY_REFRESH_MINUTES)
 * so a serverless database such as Neon is allowed to scale to zero between checks.
 * Creating, updating or deleting a company refreshes the list immediately.
 */
function getCompanyRefreshMs(): number {
  const minutes = Number(process.env.CRON_COMPANY_REFRESH_MINUTES);
  return (Number.isFinite(minutes) && minutes > 0 ? minutes : 1) * 60 * 1000;
}

async function getScheduledCompanies(): Promise<Company[]> {
  const cache = globalForCron.__signalStackCompanyCache;
  if (cache && Date.now() - cache.loadedAt < getCompanyRefreshMs()) return cache.companies;
  const companies = await prisma.company.findMany();
  globalForCron.__signalStackCompanyCache = { companies, loadedAt: Date.now() };
  return companies;
}

/** Call after a company is created, updated or deleted so the scheduler sees the change on its next tick. */
export function invalidateScheduledCompanies() {
  globalForCron.__signalStackCompanyCache = undefined;
}

const DAY_MAP: Record<string, number> = {
  SUN: 0,
  MON: 1,
  TUE: 2,
  WED: 3,
  THU: 4,
  FRI: 5,
  SAT: 6,
};

function getLocalClockParts(timeZone: string): {
  dayIndex: number;
  dayOfMonth: number;
  hhmm: string;
} {
  try {
    const now = new Date();
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      weekday: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);

    const get = (type: string) => parts.find((p) => p.type === type)?.value || "";
    const wk = get("weekday").toUpperCase().slice(0, 3);
    const dayIndex = DAY_MAP[wk] ?? now.getDay();
    const dayOfMonth = Number(get("day")) || now.getDate();
    const hour = get("hour").padStart(2, "0");
    const minute = get("minute").padStart(2, "0");
    return { dayIndex, dayOfMonth, hhmm: `${hour}:${minute}` };
  } catch {
    const now = new Date();
    return {
      dayIndex: now.getDay(),
      dayOfMonth: now.getDate(),
      hhmm: `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
    };
  }
}

export async function executeWeeklyBriefForCompany(companyId: string, triggerType: "manual" | "weekly_cron") {
  const startedAt = new Date();
  const log = await prisma.automationLog.create({
    data: {
      companyId,
      jobType: "weekly_brief",
      status: "running",
      message: `Starting ${triggerType} intelligence crawl and Monday Morning Brief.`,
      startedAt,
    },
  });

  try {
    const crawl = await runCrawlAndAnalyze(companyId, triggerType);
    const brief = await generateMondayMorningBrief(companyId, triggerType);

    await prisma.automationLog.update({
      where: { id: log.id },
      data: {
        status: "success",
        message: `Weekly brief generated (${brief.weekLabel}). Checked ${crawl.crawlRun.sourcesChecked} sources, found ${crawl.crawlRun.newItemsFound} new signals.`,
        detailsJson: JSON.stringify({ crawlRunId: crawl.crawlRun.id, briefId: brief.id }),
        finishedAt: new Date(),
      },
    });
    return { ok: true, crawl, brief };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await prisma.automationLog.update({
      where: { id: log.id },
      data: {
        status: "failed",
        message: `Scheduled weekly brief failed: ${msg}`,
        finishedAt: new Date(),
      },
    });
    throw err;
  }
}

export function ensureCronSchedulerStarted() {
  if (globalForCron.__signalStackCronInitialized) return;
  if (process.env.ENABLE_CRON_SCHEDULER === "false") return;

  globalForCron.__signalStackCronInitialized = true;

  // Tick every minute and check per-company timezone-aware schedules for Weekly Brief & Monthly Audit
  const dispatcherTask = cron.schedule("* * * * *", async () => {
    try {
      const companies = await getScheduledCompanies();
      for (const company of companies) {
        const clock = getLocalClockParts(company.timeZone || "Asia/Kolkata");
        const targetDay = DAY_MAP[company.briefingDay] ?? 1;

        // 1. Weekly Intelligence Brief Check
        if (clock.dayIndex === targetDay && clock.hhmm === company.briefingTime) {
          const tenMinsAgo = new Date(Date.now() - 10 * 60 * 1000);
          const alreadyRan = await prisma.automationLog.findFirst({
            where: {
              companyId: company.id,
              jobType: "weekly_brief",
              startedAt: { gte: tenMinsAgo },
            },
          });
          if (!alreadyRan) {
            executeWeeklyBriefForCompany(company.id, "weekly_cron").catch(() => {
              // Error already logged in AutomationLog for dashboard visibility
            });
          }
        }

        // 2. Monthly Signal Stack Audit Check
        if (clock.dayOfMonth === company.monthlyAuditDay && clock.hhmm === company.monthlyAuditTime) {
          const tenMinsAgo = new Date(Date.now() - 10 * 60 * 1000);
          const alreadyRan = await prisma.automationLog.findFirst({
            where: {
              companyId: company.id,
              jobType: "monthly_audit",
              startedAt: { gte: tenMinsAgo },
            },
          });
          if (!alreadyRan) {
            runMonthlySignalStackAudit(company.id, "monthly_cron").catch(async (err) => {
              await prisma.automationLog.create({
                data: {
                  companyId: company.id,
                  jobType: "monthly_audit",
                  status: "failed",
                  message: `Scheduled monthly audit failed: ${err instanceof Error ? err.message : String(err)}`,
                  finishedAt: new Date(),
                },
              });
            });
          }
        }
      }
    } catch {
      // Prevent scheduler loop crash
    }
  });

  globalForCron.__signalStackTasks = [dispatcherTask];
}

export function getSchedulerSummary() {
  return {
    active: Boolean(globalForCron.__signalStackCronInitialized),
    tasksCount: globalForCron.__signalStackTasks?.length ?? 0,
  };
}
