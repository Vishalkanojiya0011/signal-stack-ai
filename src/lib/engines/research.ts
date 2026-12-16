import { prisma } from "@/lib/db";
import { getAIProvider } from "@/lib/ai/provider";
import { InitialResearchResult, InitialResearchSchema } from "@/lib/ai/types";
import { gatherCompanyPublicContext } from "@/lib/crawler/search";

export async function runCompanyInitialResearch(companyId: string): Promise<{
  research: InitialResearchResult;
  pagesCrawled: number;
  searchHitsCount: number;
}> {
  const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const context = await gatherCompanyPublicContext(company.name, company.websiteUrl);

  const crawledPagesSummary = [context.homepage, ...context.subpages]
    .filter((p) => !p.error && p.textContent)
    .map(
      (p) =>
        `URL: ${p.canonicalUrl}\nTitle: ${p.title}\nDescription: ${p.description}\nExcerpt: ${p.textContent.slice(0, 3500)}`
    )
    .join("\n\n---\n\n");

  const searchSummary = context.webSearchHits
    .map((h) => `[${h.source}] ${h.title} | ${h.url} | ${h.snippet}`)
    .join("\n");

  if (!crawledPagesSummary && context.webSearchHits.length === 0) {
    await prisma.company.update({
      where: { id: companyId },
      data: { researchStatus: "failed" },
    });
    throw new Error(
      `Could not retrieve live public content from ${company.websiteUrl} or public search indices.`
    );
  }

  const ai = getAIProvider();
  const research = await ai.generateStructured({
    systemPrompt: `You are an elite company intelligence analyst.
Analyze ONLY the real crawled website content and search snippets provided below.
CRITICAL RULES:
1. Clearly distinguish VERIFIED FACTS (directly supported by an observed URL and text snippet) from ASSUMPTIONS (reasonable strategic hypotheses not explicitly proven in the fetched pages).
2. Every verifiedFact MUST cite one of the exact URLs present in the evidence below and include a concise supporting snippet.
3. Never invent metrics, pricing, customers, or events that are not in the evidence.`,
    userPrompt: `Company Name: ${company.name}
Website: ${company.websiteUrl}

=== REAL CRAWLED WEBSITE CONTENT ===
${crawledPagesSummary || "(Homepage could not be parsed; rely only on search hits below and state limitations.)"}

=== PUBLIC WEB SEARCH HITS ===
${searchSummary || "(No search hits returned.)"}

Return a structured initial company research profile.`,
    schema: InitialResearchSchema,
    temperature: 0.15,
  });

  await prisma.company.update({
    where: { id: companyId },
    data: {
      industry: research.industry,
      description: research.summary,
      researchStatus: "completed",
      initialResearchJson: JSON.stringify(research),
    },
  });

  return {
    research,
    pagesCrawled: 1 + context.subpages.length,
    searchHitsCount: context.webSearchHits.length,
  };
}
