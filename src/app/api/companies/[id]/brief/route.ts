import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/apiUtils";
import { generateMondayMorningBrief } from "@/lib/engines/briefing";
import { executeWeeklyBriefForCompany } from "@/lib/scheduler/cron";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    if (body?.fullRun) {
      const result = await executeWeeklyBriefForCompany(id, "manual");
      return NextResponse.json(result);
    }
    const brief = await generateMondayMorningBrief(id, "manual");
    return NextResponse.json({ brief });
  } catch (err) {
    return handleApiError(err);
  }
}
