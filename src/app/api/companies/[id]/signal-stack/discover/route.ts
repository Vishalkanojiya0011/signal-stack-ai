import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/apiUtils";
import { discoverSignalStackForCompany } from "@/lib/engines/signalStack";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const result = await discoverSignalStackForCompany(id);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
