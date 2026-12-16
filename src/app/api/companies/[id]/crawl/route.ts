import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/apiUtils";
import { runCrawlAndAnalyze } from "@/lib/engines/monitoring";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const maxSources = typeof body?.maxSources === "number" ? body.maxSources : 25;
    const result = await runCrawlAndAnalyze(id, "manual", { maxSources });
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
