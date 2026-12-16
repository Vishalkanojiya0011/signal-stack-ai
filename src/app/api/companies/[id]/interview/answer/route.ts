import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/apiUtils";
import { submitInterviewAnswer } from "@/lib/engines/interview";

const AnswerSchema = z.object({
  questionId: z.string().min(1),
  answerText: z.string().optional(),
  skip: z.boolean().optional().default(false),
  isConfidential: z.boolean().optional().default(false),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = AnswerSchema.parse(body);
    const result = await submitInterviewAnswer({
      companyId: id,
      questionId: parsed.questionId,
      answerText: parsed.answerText,
      skip: parsed.skip,
      isConfidential: parsed.isConfidential,
    });
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
