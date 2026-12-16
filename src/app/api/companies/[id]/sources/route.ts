import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/apiUtils";
import { canonicalizeUrl } from "@/lib/crawler/fetcher";

const AddSourceSchema = z.object({
  category: z.enum(["CUSTOMERS", "COMPETITORS", "MARKET", "INTERNAL"]),
  sourceType: z.string().default("webpage"),
  name: z.string().min(2),
  url: z.string().min(4),
  reasonForInclusion: z.string().min(5),
  specificityNote: z.string().optional().default(""),
  recencyNote: z.string().optional().default(""),
  credibilityNote: z.string().optional().default(""),
  credibilityScore: z.number().int().min(1).max(100).optional().default(75),
  competitorId: z.string().optional(),
});

const PatchSourceSchema = z.object({
  sourceId: z.string().min(1),
  approvalStatus: z.enum(["approved", "discovered", "rejected", "removed"]).optional(),
  isActive: z.boolean().optional(),
  reasonForInclusion: z.string().optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const company = await prisma.company.findUniqueOrThrow({ where: { id } });
    const body = await req.json();
    const input = AddSourceSchema.parse(body);
    const urlCanonical = canonicalizeUrl(input.url);

    const dup = await prisma.signalSource.findFirst({
      where: { companyId: id, urlCanonical },
    });
    if (dup) {
      return NextResponse.json(
        { error: `Duplicate source URL already exists: ${dup.name}` },
        { status: 409 }
      );
    }

    const source = await prisma.signalSource.create({
      data: {
        companyId: id,
        competitorId: input.competitorId || null,
        category: input.category,
        sourceType: input.sourceType,
        name: input.name.trim(),
        url: input.url.trim(),
        urlCanonical,
        reasonForInclusion: input.reasonForInclusion.trim(),
        specificityNote: input.specificityNote,
        recencyNote: input.recencyNote,
        credibilityNote: input.credibilityNote,
        credibilityScore: input.credibilityScore,
        approvalStatus: "approved",
        healthStatus: "pending",
        isActive: true,
        contextVersionAdded: company.businessContextVersion,
      },
    });

    return NextResponse.json({ source }, { status: 201 });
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
    const body = await req.json();
    const input = PatchSourceSchema.parse(body);

    const existing = await prisma.signalSource.findFirstOrThrow({
      where: { id: input.sourceId, companyId: id },
    });

    const updated = await prisma.signalSource.update({
      where: { id: existing.id },
      data: {
        approvalStatus: input.approvalStatus ?? existing.approvalStatus,
        isActive:
          input.approvalStatus === "removed" || input.approvalStatus === "rejected"
            ? false
            : input.approvalStatus === "approved"
            ? true
            : input.isActive ?? existing.isActive,
        reasonForInclusion: input.reasonForInclusion ?? existing.reasonForInclusion,
      },
    });

    return NextResponse.json({ source: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
