import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/apiUtils";
import { synthesizeCompanyProfileFromInterview } from "@/lib/engines/interview";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const profile = await synthesizeCompanyProfileFromInterview(id);
    return NextResponse.json({ profile });
  } catch (err) {
    return handleApiError(err);
  }
}
