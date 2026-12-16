import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/apiUtils";
import { reassessSignalStackOnContextChange } from "@/lib/engines/signalStack";

const ReassessSchema = z.object({
  newContextSummary: z.string().min(10),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const { newContextSummary } = ReassessSchema.parse(body);

    const company = await prisma.company.findUniqueOrThrow({ where: { id } });
    const prevSummary = company.profileJson || company.description;

    let updatedProfileObj: Record<string, unknown> = {};
    try {
      updatedProfileObj = JSON.parse(company.profileJson || "{}");
    } catch {
      updatedProfileObj = {};
    }
    updatedProfileObj.customNotes = newContextSummary;

    await prisma.company.update({
      where: { id },
      data: {
        profileJson: JSON.stringify(updatedProfileObj),
        businessContextVersion: company.businessContextVersion + 1,
      },
    });

    const result = await reassessSignalStackOnContextChange({
      companyId: id,
      previousContextSummary: prevSummary,
      newContextSummary,
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
