import { prisma } from "@/lib/db";
import { checkUrlHeadOrGet, canonicalizeUrl } from "@/lib/crawler/fetcher";
import { searchGoogleNewsRss } from "@/lib/crawler/search";

export async function runMonthlySignalStackAudit(
  companyId: string,
  triggerType: "manual" | "monthly_cron" = "manual"
) {
  const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const sources = await prisma.signalSource.findMany({
    where: { companyId, approvalStatus: { in: ["approved", "discovered"] } },
    include: {
      _count: { select: { signals: true, snapshots: true } },
    },
  });

  const deadSources: Array<{ id: string; name: string; url: string; reason: string }> = [];
  const duplicateSources: Array<{ id: string; name: string; url: string; duplicateOf: string }> = [];
  const decliningSources: Array<{ id: string; name: string; url: string; reason: string }> = [];
  const newlyDiscovered: Array<{ name: string; url: string; category: string; reason: string }> = [];

  const seenCanonical = new Map<string, { id: string; name: string }>();

  for (const src of sources) {
    if (src.category === "INTERNAL") continue;

    // 1. Duplicate check
    const canonical = canonicalizeUrl(src.url);
    const existingFirst = seenCanonical.get(canonical);
    if (existingFirst) {
      duplicateSources.push({
        id: src.id,
        name: src.name,
        url: src.url,
        duplicateOf: existingFirst.name,
      });
      await prisma.signalSource.update({
        where: { id: src.id },
        data: { healthStatus: "duplicate" },
      });
    } else {
      seenCanonical.set(canonical, { id: src.id, name: src.name });
    }

    // 2. Dead URL check (live HTTP check)
    const check = await checkUrlHeadOrGet(src.url);
    if (!check.ok) {
      deadSources.push({
        id: src.id,
        name: src.name,
        url: src.url,
        reason: check.error || `HTTP ${check.status}`,
      });
      await prisma.signalSource.update({
        where: { id: src.id },
        data: {
          healthStatus: "dead",
          lastHttpStatus: check.status,
          consecutiveFailures: src.consecutiveFailures + 1,
        },
      });
      continue;
    }

    // 3. Inactive / declining relevance check
    if (
      src.healthStatus === "declining_relevance" ||
      (src._count.snapshots >= 3 && src._count.signals === 0)
    ) {
      decliningSources.push({
        id: src.id,
        name: src.name,
        url: src.url,
        reason:
          src.reassessmentNote ||
          `${src._count.snapshots} snapshots crawled with 0 meaningful signals`,
      });
      await prisma.signalSource.update({
        where: { id: src.id },
        data: { healthStatus: "declining_relevance" },
      });
    } else {
      await prisma.signalSource.update({
        where: { id: src.id },
        data: { healthStatus: "healthy", lastHttpStatus: check.status, consecutiveFailures: 0 },
      });
    }
  }

  // 4. Discover fresh candidate sources from live Google News RSS for the company/industry
  const freshHits = await searchGoogleNewsRss(`${company.name} OR "${company.industry}"`, 5);
  for (const hit of freshHits) {
    const can = canonicalizeUrl(hit.url);
    if (!seenCanonical.has(can) && can.startsWith("http")) {
      newlyDiscovered.push({
        name: hit.title.slice(0, 90),
        url: can,
        category: "MARKET",
        reason: `Newly discovered in monthly source audit: ${hit.snippet.slice(0, 120)}`,
      });
    }
  }

  const recommendations = [
    ...deadSources.map((d) => ({
      action: "REMOVE",
      target: d.name,
      reason: `Dead URL (${d.reason})`,
    })),
    ...duplicateSources.map((d) => ({
      action: "REMOVE",
      target: d.name,
      reason: `Duplicate of ${d.duplicateOf}`,
    })),
    ...decliningSources.map((d) => ({
      action: "REVIEW_OR_REPLACE",
      target: d.name,
      reason: d.reason,
    })),
    ...newlyDiscovered.slice(0, 3).map((n) => ({
      action: "ADD",
      target: n.name,
      reason: n.reason,
    })),
  ];

  const summaryMarkdown = [
    `# Monthly Signal Stack Health Audit — ${company.name}`,
    `**Audit Date:** ${new Date().toISOString().slice(0, 10)} | **Total Sources Checked:** ${sources.length}`,
    "",
    `- **Dead URLs:** ${deadSources.length}`,
    `- **Duplicate Sources:** ${duplicateSources.length}`,
    `- **Declining Relevance / Inactive:** ${decliningSources.length}`,
    `- **Newly Discovered Candidates:** ${newlyDiscovered.length}`,
    "",
    "## Recommendations",
    ...(recommendations.length > 0
      ? recommendations.map((r) => `- **[${r.action}]** ${r.target} — ${r.reason}`)
      : ["- All approved sources are healthy and unique. No removals required."]),
  ].join("\n");

  const report = await prisma.sourceAuditReport.create({
    data: {
      companyId,
      triggerType,
      deadSourceIdsJson: JSON.stringify(deadSources),
      duplicateSourceIdsJson: JSON.stringify(duplicateSources),
      decliningSourceIdsJson: JSON.stringify(decliningSources),
      discoveredSourceIdsJson: JSON.stringify(newlyDiscovered),
      recommendationsJson: JSON.stringify(recommendations),
      summaryMarkdown,
    },
  });

  await prisma.automationLog.create({
    data: {
      companyId,
      jobType: "monthly_audit",
      status: "success",
      message: `Monthly audit completed: ${deadSources.length} dead, ${duplicateSources.length} duplicate, ${decliningSources.length} declining, ${newlyDiscovered.length} newly discovered.`,
      detailsJson: JSON.stringify({ auditReportId: report.id }),
      finishedAt: new Date(),
    },
  });

  return report;
}
