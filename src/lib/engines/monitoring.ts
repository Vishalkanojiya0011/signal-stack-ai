import { prisma } from "@/lib/db";
import { getAIProvider } from "@/lib/ai/provider";
import { SignalAnalysisSchema } from "@/lib/ai/types";
import { canonicalizeUrl, crawlUrl, sha256 } from "@/lib/crawler/fetcher";
import { computeSignalRanking } from "./ranking";

export async function runCrawlAndAnalyze(
  companyId: string,
  triggerType: "manual" | "weekly_cron" | "setup" = "manual",
  options: { maxSources?: number } = {}
) {
  const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const sources = await prisma.signalSource.findMany({
    where: {
      companyId,
      approvalStatus: "approved",
      isActive: true,
      category: { in: ["CUSTOMERS", "COMPETITORS", "MARKET"] },
    },
    orderBy: [{ lastCrawledAt: "asc" }, { credibilityScore: "desc" }],
    take: options.maxSources ?? 25,
  });

  const crawlRun = await prisma.crawlRun.create({
    data: {
      companyId,
      triggerType,
      status: "running",
    },
  });

  let sourcesChecked = 0;
  let newItemsFound = 0;
  let duplicatesSkipped = 0;
  const errors: string[] = [];

  const ai = getAIProvider();
  const aiAvailable = ai.isConfigured();

  for (const source of sources) {
    sourcesChecked += 1;
    const crawl = await crawlUrl(source.url, { allowPlaywrightFallback: true });

    const isChanged =
      Boolean(crawl.contentHash) && crawl.contentHash !== (source.lastContentHash || "");

    await prisma.sourceSnapshot.create({
      data: {
        sourceId: source.id,
        crawlRunId: crawlRun.id,
        fetchedUrl: crawl.canonicalUrl,
        httpStatus: crawl.httpStatus,
        contentHash: crawl.contentHash,
        title: crawl.title,
        rawTextExcerpt: crawl.textContent.slice(0, 4000),
        isChanged,
        robotsAllowed: crawl.robotsAllowed,
        errorMessage: crawl.error || "",
      },
    });

    if (crawl.error || !crawl.robotsAllowed) {
      const consecutiveFailures = source.consecutiveFailures + 1;
      const healthStatus =
        crawl.httpStatus === 404 || crawl.httpStatus === 410 || consecutiveFailures >= 3
          ? "dead"
          : "degraded";
      await prisma.signalSource.update({
        where: { id: source.id },
        data: {
          lastCrawledAt: new Date(),
          lastHttpStatus: crawl.httpStatus,
          consecutiveFailures,
          healthStatus,
        },
      });
      errors.push(`${source.name}: ${crawl.error || "robots.txt disallowed"}`);
      continue;
    }

    await prisma.signalSource.update({
      where: { id: source.id },
      data: {
        lastCrawledAt: new Date(),
        lastHttpStatus: crawl.httpStatus,
        lastContentHash: crawl.contentHash,
        consecutiveFailures: 0,
        healthStatus: source.healthStatus === "declining_relevance" ? "declining_relevance" : "healthy",
      },
    });

    // Build candidate items: for RSS/Atom feeds inspect top 3 items; for webpages inspect the page itself
    const candidates =
      crawl.isFeed && crawl.feedItems.length > 0
        ? crawl.feedItems.slice(0, 3).map((item) => ({
            title: item.title,
            url: canonicalizeUrl(item.url || crawl.canonicalUrl),
            publishedAt: item.publishedAt,
            text: `${item.title}\nPublished: ${item.publishedAt}\n${item.snippet}`,
            hash: sha256(`${canonicalizeUrl(item.url)}::${item.title}`),
          }))
        : [
            {
              title: crawl.title,
              url: crawl.canonicalUrl,
              publishedAt: crawl.publishedAt,
              text: crawl.textContent.slice(0, 5000),
              hash: crawl.contentHash,
            },
          ];

    for (const candidate of candidates) {
      if (!candidate.text || candidate.text.length < 40) continue;

      const duplicate = await prisma.intelligenceSignal.findFirst({
        where: { companyId, contentHash: candidate.hash },
      });
      if (duplicate) {
        duplicatesSkipped += 1;
        continue;
      }

      if (!aiAvailable) {
        // Without an AI key, we do NOT fabricate AI analysis; snapshots are still stored cleanly.
        continue;
      }

      try {
        const analysis = await ai.generateStructured({
          systemPrompt: `You are an Intelligence Analysis Engine.
Evaluate the crawled evidence for ${company.name} (${company.industry}).
CRITICAL RULES:
1. Only mark isMeaningfulDevelopment=true if there is real, concrete information relevant to customers, competitors, or market/regulatory dynamics.
2. Strictly separate factual observations ("whatHappened" & verbatim "evidenceSnippet") from "strategicInterpretation".
3. Do NOT fabricate dates, numbers, or claims not present in the crawled text.`,
          userPrompt: `Company Context: ${company.name} (${company.websiteUrl})
Company Profile: ${company.profileJson}
Source Category: ${source.category}
Source Name: ${source.name}
Source Reason: ${source.reasonForInclusion}
Source Credibility: ${source.credibilityScore}/100
Evidence URL: ${candidate.url}
Published Date (if known): ${candidate.publishedAt}

CRAWLED CONTENT:
${candidate.text}`,
          schema: SignalAnalysisSchema,
          temperature: 0.15,
        });

        if (!analysis.isMeaningfulDevelopment) {
          continue;
        }

        const ranked = computeSignalRanking({
          relevanceScore: analysis.relevanceScore,
          businessImpactScore: analysis.businessImpactScore,
          urgencyScore: analysis.urgencyScore,
          sourceReliabilityScore: source.credibilityScore,
          evidenceStrengthScore: analysis.evidenceStrengthScore,
          noveltyScore: analysis.noveltyScore,
          eventDate: analysis.eventDate || candidate.publishedAt,
          discoveredAt: new Date(),
          verificationStatus: analysis.verificationStatus,
        });

        await prisma.intelligenceSignal.create({
          data: {
            companyId,
            sourceId: source.id,
            competitorId: source.competitorId,
            category: source.category,
            title: analysis.title,
            contentHash: candidate.hash,
            whatHappened: analysis.whatHappened,
            eventDate: analysis.eventDate || candidate.publishedAt,
            sourceName: source.name,
            evidenceUrl: candidate.url,
            evidenceSnippet: analysis.evidenceSnippet,
            verificationStatus: analysis.verificationStatus,
            whyItMatters: analysis.whyItMatters,
            affectedBusinessArea: analysis.affectedBusinessArea,
            classification: analysis.classification,
            urgency: analysis.urgency,
            recommendedAction: analysis.recommendedAction,
            strategicInterpretation: analysis.strategicInterpretation,
            relevanceScore: ranked.relevanceScore,
            businessImpactScore: ranked.businessImpactScore,
            urgencyScore: ranked.urgencyScore,
            sourceReliabilityScore: ranked.sourceReliabilityScore,
            evidenceStrengthScore: ranked.evidenceStrengthScore,
            recencyScore: ranked.recencyScore,
            noveltyScore: ranked.noveltyScore,
            compositeImportanceScore: ranked.compositeImportanceScore,
            rankingExplanation: `${analysis.rankingExplanation} (${ranked.summaryNote})`,
          },
        });
        newItemsFound += 1;
      } catch (err) {
        errors.push(`AI analysis on ${source.name}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  const finalStatus =
    errors.length === 0
      ? "completed"
      : errors.length < sourcesChecked
      ? "partial_failed"
      : "failed";

  const finishedRun = await prisma.crawlRun.update({
    where: { id: crawlRun.id },
    data: {
      status: finalStatus,
      sourcesChecked,
      newItemsFound,
      duplicatesSkipped,
      errorSummary: errors.slice(0, 10).join(" | "),
      finishedAt: new Date(),
    },
  });

  return {
    crawlRun: finishedRun,
    aiConfigured: aiAvailable,
    errors,
  };
}
