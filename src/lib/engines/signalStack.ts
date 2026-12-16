import { prisma } from "@/lib/db";
import { getAIProvider } from "@/lib/ai/provider";
import {
  ContextReassessmentSchema,
  SignalStackPlanSchema,
} from "@/lib/ai/types";
import { canonicalizeUrl, crawlUrl } from "@/lib/crawler/fetcher";
import {
  searchDuckDuckGoHtml,
  searchGoogleNewsRss,
  searchHackerNews,
  WebSearchHit,
} from "@/lib/crawler/search";

export async function discoverSignalStackForCompany(companyId: string) {
  const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const qas = await prisma.interviewQA.findMany({
    where: { companyId },
    orderBy: { questionIndex: "asc" },
  });

  // 1. Live public search across customer discussions, competitors, and industry/regulatory market news
  const industryTerm = company.industry || company.name;
  const [homepageCrawl, compHits, customerHits, marketHits, hnHits] = await Promise.all([
    crawlUrl(company.websiteUrl, { allowPlaywrightFallback: false }),
    searchDuckDuckGoHtml(`${company.name} competitors OR alternatives "${industryTerm}"`, 10),
    searchDuckDuckGoHtml(`"${industryTerm}" customer complaints OR forum OR reddit OR reviews`, 10),
    searchGoogleNewsRss(`${industryTerm} regulation OR market OR trend`, 10),
    searchHackerNews(industryTerm, 5),
  ]);

  const allHits: WebSearchHit[] = [...compHits, ...customerHits, ...marketHits, ...hnHits];
  const candidateFeeds = homepageCrawl.discoveredFeedUrls;

  const qaContext = qas
    .filter((q) => q.answerText)
    .map((q) => `[${q.topicArea}] ${q.questionText}\nAnswer: ${q.answerText}`)
    .join("\n\n");

  const ai = getAIProvider();
  const plan = await ai.generateStructured({
    systemPrompt: `You are building a company-specific Signal Stack across 3 external categories: CUSTOMERS, COMPETITORS, and MARKET.
(Internal Intelligence is handled separately via document uploads.)

CRITICAL REQUIREMENTS:
1. Identify 5 to 10 real, relevant competitors or substitutes for THIS specific company (never generic placeholders). Explain why each competitor matters to this company.
2. Select ~20-26 high-signal, specific, recently updated, credible public sources across CUSTOMERS, COMPETITORS, and MARKET.
   - CUSTOMERS: forums, Reddit/community discussions, review sites (G2, Trustpilot, Reddit, Quora, industry boards), and problem-space threads where customers discuss unmet needs & complaints.
   - COMPETITORS: competitor official websites, blogs/changelogs, pricing pages, news feeds, or Google News RSS search URLs for key competitors.
   - MARKET: regulatory bodies, industry associations, trade publications, technology/policy trackers, and Google News RSS queries tailored to this industry & geography.
3. Use real URLs from the live search results below OR verified official competitor/regulatory domains and standard public RSS/search URLs (e.g. https://news.google.com/rss/search?q=... or official site URLs). NEVER invent fake URL paths like example.com/fake-post.
4. Every single source MUST have:
   - reasonForInclusion (why it matters for this company)
   - specificityNote (how it maps to their problem space)
   - recencyNote (how frequently it updates)
   - credibilityNote + credibilityScore (1-100).`,
    userPrompt: `Company: ${company.name} (${company.websiteUrl})
Industry: ${company.industry}
Initial Research:
${company.initialResearchJson}

Company Profile:
${company.profileJson}

Founder Interview Answers:
${qaContext || "(No answers yet)"}

Discovered Homepage RSS Feeds: ${JSON.stringify(candidateFeeds)}
Homepage Internal Links: ${JSON.stringify(homepageCrawl.internalLinks.slice(0, 15))}

LIVE PUBLIC SEARCH RESULTS:
${allHits.map((h) => `- [${h.source}] ${h.title} | ${h.url} | ${h.snippet}`).join("\n")}`,
    schema: SignalStackPlanSchema,
    temperature: 0.2,
  });

  // Upsert competitors
  const competitorMap = new Map<string, string>();
  for (const comp of plan.competitors) {
    const existingComp = await prisma.competitor.findFirst({
      where: { companyId, name: comp.name },
    });
    if (existingComp) {
      const updated = await prisma.competitor.update({
        where: { id: existingComp.id },
        data: {
          websiteUrl: canonicalizeUrl(comp.websiteUrl),
          category: comp.category,
          whyRelevant: comp.whyRelevant,
          monitoringFocus: comp.monitoringFocus,
        },
      });
      competitorMap.set(comp.name.toLowerCase(), updated.id);
    } else {
      const created = await prisma.competitor.create({
        data: {
          companyId,
          name: comp.name,
          websiteUrl: canonicalizeUrl(comp.websiteUrl),
          category: comp.category,
          whyRelevant: comp.whyRelevant,
          monitoringFocus: comp.monitoringFocus,
        },
      });
      competitorMap.set(comp.name.toLowerCase(), created.id);
    }
  }

  // Insert deduplicated SignalSources
  let addedCount = 0;
  let skippedDuplicates = 0;

  for (const src of plan.sources) {
    const urlCanonical = canonicalizeUrl(src.url);
    if (!urlCanonical.startsWith("http")) continue;

    const existing = await prisma.signalSource.findFirst({
      where: { companyId, urlCanonical },
    });
    if (existing) {
      skippedDuplicates += 1;
      continue;
    }

    const matchedCompetitorId = src.competitorName
      ? competitorMap.get(src.competitorName.toLowerCase()) ?? null
      : null;

    await prisma.signalSource.create({
      data: {
        companyId,
        competitorId: matchedCompetitorId,
        category: src.category,
        sourceType: src.sourceType,
        name: src.name,
        url: src.url,
        urlCanonical,
        reasonForInclusion: src.reasonForInclusion,
        specificityNote: src.specificityNote,
        recencyNote: src.recencyNote,
        credibilityNote: src.credibilityNote,
        credibilityScore: src.credibilityScore,
        approvalStatus: "approved",
        healthStatus: "pending",
        isActive: true,
        contextVersionAdded: company.businessContextVersion,
      },
    });
    addedCount += 1;
  }

  return {
    competitorsCount: plan.competitors.length,
    sourcesAdded: addedCount,
    skippedDuplicates,
  };
}

export async function reassessSignalStackOnContextChange(params: {
  companyId: string;
  previousContextSummary: string;
  newContextSummary: string;
}) {
  const company = await prisma.company.findUniqueOrThrow({ where: { id: params.companyId } });
  const existingSources = await prisma.signalSource.findMany({
    where: { companyId: params.companyId, approvalStatus: { in: ["approved", "discovered"] } },
  });

  // Run fresh web search for the updated business context
  const [marketHits, customerHits] = await Promise.all([
    searchGoogleNewsRss(`${company.name} ${params.newContextSummary.slice(0, 80)}`, 8),
    searchDuckDuckGoHtml(`${params.newContextSummary.slice(0, 90)} community OR competitors OR regulation`, 8),
  ]);

  const ai = getAIProvider();
  const reassessment = await ai.generateStructured({
    systemPrompt: `The company's business context changed after initial setup.
Reassess ALL existing sources against the new business context:
1. Identify existing source IDs that are no longer useful or have declining relevance under the new context.
2. Provide short reassessment notes for sources that remain valuable.
3. Recommend 3-6 new sources aligned with the new strategic direction (grounded in the live search hits or real official/RSS URLs).
4. Clearly explain what changed and why the Signal Stack was updated.`,
    userPrompt: `Company: ${company.name} (${company.websiteUrl})
Previous Business Context:
${params.previousContextSummary}

New Business Context:
${params.newContextSummary}

Existing Sources:
${existingSources
  .map((s) => `- ID: ${s.id} | [${s.category}] ${s.name} (${s.url}) | Reason: ${s.reasonForInclusion}`)
  .join("\n")}

Live Search Hits for New Context:
${[...marketHits, ...customerHits].map((h) => `- ${h.title} | ${h.url} | ${h.snippet}`).join("\n")}`,
    schema: ContextReassessmentSchema,
    temperature: 0.2,
  });

  // Mark deprecated sources
  for (const dep of reassessment.sourcesToDeprecate) {
    await prisma.signalSource.updateMany({
      where: { id: dep.sourceId, companyId: params.companyId },
      data: {
        healthStatus: "declining_relevance",
        reassessmentNote: `Deprecated on context shift: ${dep.reason}`,
      },
    });
  }

  for (const keep of reassessment.sourcesToKeepNotes) {
    await prisma.signalSource.updateMany({
      where: { id: keep.sourceId, companyId: params.companyId },
      data: { reassessmentNote: keep.note },
    });
  }

  const addedRecommendations: Array<{ name: string; url: string; category: string }> = [];
  for (const rec of reassessment.newRecommendedSources) {
    const urlCanonical = canonicalizeUrl(rec.url);
    if (!urlCanonical.startsWith("http")) continue;
    const dup = await prisma.signalSource.findFirst({
      where: { companyId: params.companyId, urlCanonical },
    });
    if (dup) continue;

    await prisma.signalSource.create({
      data: {
        companyId: params.companyId,
        category: rec.category,
        sourceType: rec.sourceType,
        name: rec.name,
        url: rec.url,
        urlCanonical,
        reasonForInclusion: rec.reasonForInclusion,
        specificityNote: rec.specificityNote,
        recencyNote: rec.recencyNote,
        credibilityNote: rec.credibilityNote,
        credibilityScore: rec.credibilityScore,
        approvalStatus: "discovered",
        healthStatus: "pending",
        isActive: false,
        contextVersionAdded: company.businessContextVersion,
        reassessmentNote: "Recommended after business context change",
      },
    });
    addedRecommendations.push({ name: rec.name, url: rec.url, category: rec.category });
  }

  const log = await prisma.contextReassessmentLog.create({
    data: {
      companyId: params.companyId,
      previousContextSummary: params.previousContextSummary,
      newContextSummary: params.newContextSummary,
      deprecatedSourcesJson: JSON.stringify(reassessment.sourcesToDeprecate),
      recommendedSourcesJson: JSON.stringify(addedRecommendations),
      explanation: reassessment.explanation,
    },
  });

  return { reassessment, log, addedRecommendations };
}
