import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/apiUtils";
import { reassessSignalStackOnContextChange } from "@/lib/engines/signalStack";
import { invalidateScheduledCompanies } from "@/lib/scheduler/cron";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const company = await prisma.company.findUnique({
      where: { id },
      include: {
        interviewQuestions: { orderBy: [{ questionIndex: "asc" }, { createdAt: "asc" }] },
        competitors: { orderBy: { createdAt: "asc" } },
        sources: {
          orderBy: [{ category: "asc" }, { credibilityScore: "desc" }],
          include: {
            competitor: { select: { name: true } },
            _count: { select: { snapshots: true, signals: true } },
          },
        },
        crawlRuns: { orderBy: { startedAt: "desc" }, take: 15 },
        internalDocs: { orderBy: { uploadedAt: "desc" } },
        signals: {
          orderBy: [{ compositeImportanceScore: "desc" }, { discoveredAt: "desc" }],
          take: 100,
        },
        briefs: { orderBy: { createdAt: "desc" }, take: 15 },
        actionItems: { orderBy: [{ status: "asc" }, { priority: "asc" }] },
        auditReports: { orderBy: { createdAt: "desc" }, take: 10 },
        automationLogs: { orderBy: { startedAt: "desc" }, take: 25 },
        contextChanges: { orderBy: { createdAt: "desc" }, take: 10 },
      },
    });

    if (!company) {
      return NextResponse.json({ error: "Company not found" }, { status: 404 });
    }
    return NextResponse.json({ company });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const existing = await prisma.company.findUniqueOrThrow({ where: { id } });
    const body = (await req.json()) as Record<string, unknown>;

    const updateData: Record<string, unknown> = {};
    const allowedSettings = [
      "briefingDay",
      "briefingTime",
      "timeZone",
      "monitoringFreq",
      "sourceRefreshFreq",
      "monthlyAuditDay",
      "monthlyAuditTime",
      "industry",
      "description",
    ];

    for (const key of allowedSettings) {
      if (body[key] !== undefined) {
        updateData[key] = body[key];
      }
    }

    let reassessmentResult = null;
    if (body.profileJson !== undefined) {
      const nextProfileStr =
        typeof body.profileJson === "string"
          ? body.profileJson
          : JSON.stringify(body.profileJson);
      updateData.profileJson = nextProfileStr;
      updateData.businessContextVersion = existing.businessContextVersion + 1;

      await prisma.company.update({ where: { id }, data: updateData });

      if (body.reassessSources) {
        reassessmentResult = await reassessSignalStackOnContextChange({
          companyId: id,
          previousContextSummary: existing.profileJson || existing.description,
          newContextSummary: nextProfileStr,
        });
      }
    } else {
      await prisma.company.update({ where: { id }, data: updateData });
    }

    invalidateScheduledCompanies();
    const updated = await prisma.company.findUnique({ where: { id } });
    return NextResponse.json({ company: updated, reassessmentResult });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await prisma.company.delete({ where: { id } });
    invalidateScheduledCompanies();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
