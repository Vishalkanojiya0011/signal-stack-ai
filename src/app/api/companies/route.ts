import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, normalizeWebsiteUrl } from "@/lib/apiUtils";
import { invalidateScheduledCompanies } from "@/lib/scheduler/cron";

const CreateCompanySchema = z.object({
  name: z.string().min(2).max(120),
  websiteUrl: z.string().min(3).max(300),
  industry: z.string().optional().default(""),
  description: z.string().optional().default(""),
});

export async function GET() {
  try {
    const companies = await prisma.company.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: {
            sources: true,
            competitors: true,
            signals: true,
            briefs: true,
            interviewQuestions: true,
          },
        },
      },
    });
    return NextResponse.json({ companies });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const input = CreateCompanySchema.parse(body);
    const { websiteUrl, domain } = normalizeWebsiteUrl(input.websiteUrl);

    const company = await prisma.company.create({
      data: {
        name: input.name.trim(),
        websiteUrl,
        domain,
        industry: input.industry.trim(),
        description: input.description.trim(),
      },
    });

    invalidateScheduledCompanies();
    return NextResponse.json({ company }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
