import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/apiUtils";
import { generateInterviewQuestions } from "@/lib/engines/interview";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const questions = await generateInterviewQuestions(id);
    return NextResponse.json({ questions });
  } catch (err) {
    return handleApiError(err);
  }
}
