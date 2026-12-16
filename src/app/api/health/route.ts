import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAIStatus } from "@/lib/ai/provider";
import { ensureCronSchedulerStarted, getSchedulerSummary } from "@/lib/scheduler/cron";

export async function GET() {
  ensureCronSchedulerStarted();
  let dbConnected = false;
  let companyCount = 0;

  try {
    companyCount = await prisma.company.count();
    dbConnected = true;
  } catch {
    dbConnected = false;
  }

  return NextResponse.json({
    ok: dbConnected,
    database: { connected: dbConnected, provider: "sqlite", companyCount },
    ai: getAIStatus(),
    scheduler: getSchedulerSummary(),
    timestamp: new Date().toISOString(),
  });
}
