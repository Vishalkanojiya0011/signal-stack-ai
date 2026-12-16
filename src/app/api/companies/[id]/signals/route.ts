import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/apiUtils";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const sp = req.nextUrl.searchParams;

    const category = sp.get("category");
    const competitorId = sp.get("competitorId");
    const classification = sp.get("classification");
    const verificationStatus = sp.get("verificationStatus");
    const minRelevance = Number(sp.get("minRelevance") || 0);
    const search = (sp.get("search") || "").trim();
    const fromDate = sp.get("fromDate");
    const toDate = sp.get("toDate");

    const where: Record<string, unknown> = { companyId: id };
    if (category && category !== "ALL") where.category = category;
    if (competitorId && competitorId !== "ALL") where.competitorId = competitorId;
    if (classification && classification !== "ALL") where.classification = classification;
    if (verificationStatus && verificationStatus !== "ALL") where.verificationStatus = verificationStatus;
    if (minRelevance > 0) where.relevanceScore = { gte: minRelevance };

    if (fromDate || toDate) {
      where.discoveredAt = {
        ...(fromDate ? { gte: new Date(fromDate) } : {}),
        ...(toDate ? { lte: new Date(`${toDate}T23:59:59.999Z`) } : {}),
      };
    }

    if (search) {
      where.OR = [
        // Postgres "contains" is case-sensitive; keep the case-insensitive search SQLite gave.
        { title: { contains: search, mode: "insensitive" } },
        { whatHappened: { contains: search, mode: "insensitive" } },
        { whyItMatters: { contains: search, mode: "insensitive" } },
        { evidenceSnippet: { contains: search, mode: "insensitive" } },
      ];
    }

    const signals = await prisma.intelligenceSignal.findMany({
      where,
      orderBy: [{ compositeImportanceScore: "desc" }, { discoveredAt: "desc" }],
      take: 150,
    });

    return NextResponse.json({ signals });
  } catch (err) {
    return handleApiError(err);
  }
}
