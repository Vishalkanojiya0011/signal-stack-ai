import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/apiUtils";

const ActionUpdateSchema = z.object({
  actionId: z.string().min(1),
  status: z.enum(["open", "in_progress", "done", "dismissed"]),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const { actionId, status } = ActionUpdateSchema.parse(body);

    const existing = await prisma.briefActionItem.findFirstOrThrow({
      where: { id: actionId, companyId: id },
    });

    const updated = await prisma.briefActionItem.update({
      where: { id: existing.id },
      data: { status },
    });

    return NextResponse.json({ actionItem: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
