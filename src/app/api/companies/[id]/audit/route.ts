import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/apiUtils";
import { runMonthlySignalStackAudit } from "@/lib/engines/audit";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const report = await runMonthlySignalStackAudit(id, "manual");
    return NextResponse.json({ report });
  } catch (err) {
    return handleApiError(err);
  }
}
