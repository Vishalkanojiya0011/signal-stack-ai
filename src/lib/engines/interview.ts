import { prisma } from "@/lib/db";
import { getAIProvider } from "@/lib/ai/provider";
import {
  CompanyProfileSchema,
  CompanyProfileStructured,
  FollowUpDecisionSchema,
  InterviewQuestionBatchSchema,
} from "@/lib/ai/types";

export async function generateInterviewQuestions(companyId: string) {
  const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const ai = getAIProvider();

  const existing = await prisma.interviewQA.findMany({
    where: { companyId, isFollowUp: false },
    orderBy: { questionIndex: "asc" },
  });
  if (existing.length >= 10) {
    return existing;
  }

  const batch = await ai.generateStructured({
    systemPrompt: `You are conducting a structured 10-question founder intelligence interview.
RULES:
1. Generate EXACTLY 10 company-specific questions grounded in this company's actual business model, industry, products, segments, and initial research.
2. NEVER output generic template questions that could apply unchanged to any company — reference the company's specific domain, offerings, and competitive context.
3. Cover strategic areas across the 10 questions: primary business lines & revenue streams, highest-value customer segments, customer pain points & unmet needs, why customers choose them over alternatives, key competitors/substitutes, major market/regulatory shifts, material risks/opportunities, 6-12 month growth priorities, internal business signals (CRM/support/sales), and key founder decisions this intelligence stack should inform.`,
    userPrompt: `Company: ${company.name} (${company.websiteUrl})
Industry: ${company.industry}
Initial Research JSON:
${company.initialResearchJson}

Generate 10 tailored, non-repetitive interview questions.`,
    schema: InterviewQuestionBatchSchema,
    temperature: 0.25,
  });

  await prisma.interviewQA.deleteMany({ where: { companyId } });

  const created = [];
  for (let i = 0; i < batch.questions.length; i++) {
    const q = batch.questions[i];
    const row = await prisma.interviewQA.create({
      data: {
        companyId,
        questionIndex: i + 1,
        isFollowUp: false,
        topicArea: q.topicArea,
        questionText: q.questionText,
        rationale: q.rationale,
        status: "pending",
      },
    });
    created.push(row);
  }

  return created;
}

export async function synthesizeCompanyProfileFromInterview(
  companyId: string
): Promise<CompanyProfileStructured> {
  const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const qas = await prisma.interviewQA.findMany({
    where: { companyId },
    orderBy: [{ questionIndex: "asc" }, { createdAt: "asc" }],
  });

  const qaTranscript = qas
    .map(
      (q) =>
        `Q${q.questionIndex}${q.isFollowUp ? " (Follow-up)" : ""} [${q.topicArea}] (${q.status}): ${q.questionText}\nAnswer: ${
          q.status === "skipped" ? "[SKIPPED BY FOUNDER - CONFIDENTIAL]" : q.answerText || "[Pending]"
        }`
    )
    .join("\n\n");

  const ai = getAIProvider();
  const profile = await ai.generateStructured({
    systemPrompt: `Synthesize the company's initial research and founder interview answers into a structured Company Intelligence Profile.
Only include facts grounded in the research or founder's explicit answers. If an area was skipped or unanswered, state "Not yet provided" rather than inventing details.`,
    userPrompt: `Company: ${company.name} (${company.websiteUrl})
Initial Research:
${company.initialResearchJson}

Existing Profile JSON:
${company.profileJson}

Interview Q&A Transcript:
${qaTranscript}`,
    schema: CompanyProfileSchema,
    temperature: 0.15,
  });

  await prisma.company.update({
    where: { id: companyId },
    data: {
      profileJson: JSON.stringify(profile),
    },
  });

  return profile;
}

export async function submitInterviewAnswer(params: {
  companyId: string;
  questionId: string;
  answerText?: string;
  skip?: boolean;
  isConfidential?: boolean;
}) {
  const currentQ = await prisma.interviewQA.findFirstOrThrow({
    where: { id: params.questionId, companyId: params.companyId },
  });

  const updated = await prisma.interviewQA.update({
    where: { id: currentQ.id },
    data: {
      answerText: params.skip ? null : (params.answerText ?? "").trim(),
      status: params.skip ? "skipped" : "answered",
      isConfidential: Boolean(params.isConfidential || params.skip),
    },
  });

  const allQAs = await prisma.interviewQA.findMany({
    where: { companyId: params.companyId },
    orderBy: [{ questionIndex: "asc" }, { createdAt: "asc" }],
  });

  let followUpCreated = null;

  // Generate an adaptive follow-up only on primary questions when answered thoughtfully and total follow-ups < 3
  const followUpCount = allQAs.filter((q) => q.isFollowUp).length;
  if (!params.skip && !currentQ.isFollowUp && (params.answerText || "").trim().length >= 25 && followUpCount < 3) {
    try {
      const company = await prisma.company.findUniqueOrThrow({ where: { id: params.companyId } });
      const ai = getAIProvider();
      const decision = await ai.generateStructured({
        systemPrompt: `Decide if ONE concise, high-value follow-up question is warranted based on the founder's answer.
CRITICAL: Remember all previous questions and answers and NEVER repeat anything already asked or answered.`,
        userPrompt: `Company: ${company.name}
Previous Q&A History:
${allQAs.map((q) => `- [${q.topicArea}] ${q.questionText} => ${q.answerText || q.status}`).join("\n")}

Just answered question: ${currentQ.questionText}
Founder's answer: ${params.answerText}

Should we ask one follow-up right now? Set shouldAskFollowUp=true only if it uncovers critical competitor, customer, or strategic decision context.`,
        schema: FollowUpDecisionSchema,
        temperature: 0.2,
      });

      if (decision.shouldAskFollowUp && decision.followUpQuestion.trim().length > 10) {
        followUpCreated = await prisma.interviewQA.create({
          data: {
            companyId: params.companyId,
            questionIndex: currentQ.questionIndex,
            isFollowUp: true,
            parentQuestionId: currentQ.id,
            topicArea: decision.topicArea || `${currentQ.topicArea} (Follow-up)`,
            questionText: decision.followUpQuestion.trim(),
            rationale: decision.rationale || "Adaptive follow-up from previous answer",
            status: "pending",
          },
        });
      }
    } catch {
      // Do not fail answer submission if optional follow-up check hits transient issue
    }
  }

  // Refresh structured profile once at least 3 questions are answered or all 10 are addressed
  const answeredOrSkipped = allQAs.filter((q) => q.status !== "pending").length;
  let profile: CompanyProfileStructured | null = null;
  if (answeredOrSkipped >= 3) {
    try {
      profile = await synthesizeCompanyProfileFromInterview(params.companyId);
    } catch {
      profile = null;
    }
  }

  return { updated, followUpCreated, profile };
}
