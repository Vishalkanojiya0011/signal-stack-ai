import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAIProvider } from "@/lib/ai/provider";
import { SignalAnalysisSchema } from "@/lib/ai/types";
import { sha256 } from "@/lib/crawler/fetcher";
import { parseInternalDocumentBuffer } from "@/lib/parsers/internalDocs";
import { computeSignalRanking } from "./ranking";

const InternalExtractionSchema = z.object({
  summary: z.string(),
  recurringObjections: z.array(z.string()),
  lostDealReasons: z.array(z.string()),
  productRequests: z.array(z.string()),
  salesPatterns: z.array(z.string()),
  emergingRisks: z.array(z.string()),
  signals: z.array(SignalAnalysisSchema).max(6),
});

export async function processInternalUpload(params: {
  companyId: string;
  fileName: string;
  buffer: Buffer;
  sourceLabel?: string;
}) {
  const company = await prisma.company.findUniqueOrThrow({ where: { id: params.companyId } });
  const parsed = await parseInternalDocumentBuffer(params.fileName, params.buffer);

  if (!parsed.extractedText || parsed.extractedText.length < 10) {
    throw new Error("Uploaded document contained no readable text.");
  }

  const doc = await prisma.internalDocument.create({
    data: {
      companyId: params.companyId,
      fileName: params.fileName,
      fileType: parsed.fileType,
      sourceLabel: params.sourceLabel || "Internal Upload",
      rowCount: parsed.rowCount,
      extractedText: parsed.extractedText,
    },
  });

  // Ensure an INTERNAL SignalSource entry exists for this uploaded artifact
  const docUrl = `internal://document/${doc.id}`;
  const source = await prisma.signalSource.create({
    data: {
      companyId: params.companyId,
      category: "INTERNAL",
      sourceType: "internal_upload",
      name: `${params.sourceLabel || "Internal"}: ${params.fileName}`,
      url: docUrl,
      urlCanonical: docUrl,
      reasonForInclusion: `Internal ${parsed.fileType.toUpperCase()} intelligence uploaded by founder/team (${parsed.rowCount} rows/pages).`,
      specificityNote: "Direct first-party customer, sales, or operational evidence.",
      recencyNote: "Uploaded snapshot",
      credibilityNote: "First-party internal record",
      credibilityScore: 95,
      approvalStatus: "approved",
      healthStatus: "healthy",
      isActive: true,
      contextVersionAdded: company.businessContextVersion,
      lastCrawledAt: new Date(),
    },
  });

  const ai = getAIProvider();
  if (!ai.isConfigured()) {
    return { doc, source, signalsCreated: 0, aiConfigured: false };
  }

  const extracted = await ai.generateStructured({
    systemPrompt: `Analyze this internal company document (CRM export, customer feedback, sales transcript, support log, or report).
Identify recurring customer objections, lost-deal reasons, product requests, sales patterns, and emerging risks.
Generate up to 5 high-signal INTERNAL IntelligenceSignal items grounded ONLY in the uploaded text.
Every evidenceSnippet must be quoted or closely paraphrased from the document.`,
    userPrompt: `Company: ${company.name} (${company.industry})
Company Profile: ${company.profileJson}
File Name: ${params.fileName} (${parsed.fileType})
Label: ${params.sourceLabel || "Internal Upload"}

DOCUMENT CONTENT:
${parsed.extractedText.slice(0, 20000)}`,
    schema: InternalExtractionSchema,
    temperature: 0.15,
  });

  await prisma.internalDocument.update({
    where: { id: doc.id },
    data: {
      analysisSummaryJson: JSON.stringify({
        summary: extracted.summary,
        recurringObjections: extracted.recurringObjections,
        lostDealReasons: extracted.lostDealReasons,
        productRequests: extracted.productRequests,
        salesPatterns: extracted.salesPatterns,
        emergingRisks: extracted.emergingRisks,
      }),
    },
  });

  let signalsCreated = 0;
  for (const sig of extracted.signals) {
    if (!sig.isMeaningfulDevelopment) continue;
    const hash = sha256(`${doc.id}:${sig.title}`);
    const ranked = computeSignalRanking({
      relevanceScore: sig.relevanceScore,
      businessImpactScore: sig.businessImpactScore,
      urgencyScore: sig.urgencyScore,
      sourceReliabilityScore: 95,
      evidenceStrengthScore: sig.evidenceStrengthScore,
      noveltyScore: sig.noveltyScore,
      eventDate: sig.eventDate || new Date().toISOString().slice(0, 10),
      discoveredAt: new Date(),
      verificationStatus: "internal_record",
    });

    await prisma.intelligenceSignal.create({
      data: {
        companyId: params.companyId,
        sourceId: source.id,
        internalDocId: doc.id,
        category: "INTERNAL",
        title: sig.title,
        contentHash: hash,
        whatHappened: sig.whatHappened,
        eventDate: sig.eventDate || new Date().toISOString().slice(0, 10),
        sourceName: `${params.fileName} (${params.sourceLabel || "Internal"})`,
        evidenceUrl: docUrl,
        evidenceSnippet: sig.evidenceSnippet,
        verificationStatus: "internal_record",
        whyItMatters: sig.whyItMatters,
        affectedBusinessArea: sig.affectedBusinessArea,
        classification: sig.classification,
        urgency: sig.urgency,
        recommendedAction: sig.recommendedAction,
        strategicInterpretation: sig.strategicInterpretation,
        relevanceScore: ranked.relevanceScore,
        businessImpactScore: ranked.businessImpactScore,
        urgencyScore: ranked.urgencyScore,
        sourceReliabilityScore: ranked.sourceReliabilityScore,
        evidenceStrengthScore: ranked.evidenceStrengthScore,
        recencyScore: ranked.recencyScore,
        noveltyScore: ranked.noveltyScore,
        compositeImportanceScore: ranked.compositeImportanceScore,
        rankingExplanation: `${sig.rankingExplanation} (${ranked.summaryNote})`,
      },
    });
    signalsCreated += 1;
  }

  return { doc, source, signalsCreated, aiConfigured: true };
}
