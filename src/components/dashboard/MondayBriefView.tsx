"use client";

import React, { useState } from "react";
import { CheckSquare, Copy, Download, ExternalLink, FileText, Loader2, Mail, PlayCircle } from "lucide-react";
import { CompanyDetail, safeJsonParse } from "@/lib/frontendTypes";
import { MondayBriefReport } from "@/lib/ai/types";

interface Props {
  company: CompanyDetail;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function MondayBriefView({ company, onRefresh, onNotify }: Props) {
  const [generating, setGenerating] = useState(false);
  const [selectedBriefId, setSelectedBriefId] = useState<string>(company.briefs[0]?.id || "");

  const activeBrief =
    company.briefs.find((b) => b.id === selectedBriefId) || company.briefs[0] || null;
  const report = activeBrief
    ? safeJsonParse<MondayBriefReport | null>(activeBrief.reportJson, null)
    : null;

  async function handleGenerateBrief(fullRun: boolean) {
    setGenerating(true);
    try {
      const res = await fetch(`/api/companies/${company.id}/brief`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullRun }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate brief");
      await onRefresh();
      const newId = data.brief?.id || "";
      if (newId) setSelectedBriefId(newId);
      onNotify(
        fullRun
          ? "Completed full crawl + analysis + Monday Morning Brief."
          : "Generated Monday Morning Brief from collected signals."
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Brief generation failed", true);
    } finally {
      setGenerating(false);
    }
  }

  async function handleActionStatus(actionId: string, status: "open" | "in_progress" | "done" | "dismissed") {
    try {
      const res = await fetch(`/api/companies/${company.id}/actions`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actionId, status }),
      });
      if (!res.ok) throw new Error("Failed to update action");
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Action update failed", true);
    }
  }

  function handleDownloadMarkdown() {
    if (!activeBrief) return;
    const blob = new Blob([activeBrief.markdownOutput], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${company.domain || company.name}-monday-brief-${activeBrief.weekLabel.slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCopyEmailHtml() {
    if (!activeBrief) return;
    await navigator.clipboard.writeText(activeBrief.emailHtmlOutput);
    onNotify("Copied email-ready HTML brief to clipboard.");
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <FileText className="h-5 w-5 text-indigo-600" />
              Monday Morning Intelligence Brief
            </h2>
            <p className="text-sm text-slate-600">
              Decision-relevant executive briefing with full evidence links, action tracking, and export/email-ready output.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={generating}
              onClick={() => handleGenerateBrief(false)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              {generating && <Loader2 className="h-4 w-4 animate-spin" />}
              Generate Brief Now
            </button>
            <button
              type="button"
              disabled={generating}
              onClick={() => handleGenerateBrief(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlayCircle className="h-4 w-4" />}
              Run Full Crawl + Weekly Brief
            </button>
          </div>
        </div>

        {company.briefs.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-500">Brief History:</span>
              <select
                value={activeBrief?.id || ""}
                onChange={(e) => setSelectedBriefId(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              >
                {company.briefs.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.weekLabel} ({b.triggerType}) — {new Date(b.createdAt).toLocaleString()}
                  </option>
                ))}
              </select>
            </div>
            {activeBrief && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleDownloadMarkdown}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" /> Export Markdown
                </button>
                <button
                  type="button"
                  onClick={handleCopyEmailHtml}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Mail className="h-3.5 w-3.5" /> <Copy className="h-3 w-3" /> Copy Email-Ready HTML
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {report ? (
        <div className="space-y-5">
          {/* 1. Executive Summary */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900">1. Executive Summary (Top 5 Developments)</h3>
            <div className="mt-3 space-y-3">
              {report.executiveSummary.map((item, idx) => (
                <div key={idx} className="rounded-lg bg-slate-50 p-4 border border-slate-200">
                  <p className="font-semibold text-sm text-slate-900">
                    {idx + 1}. {item.headline}
                  </p>
                  <p className="mt-1 text-xs text-slate-700">{item.whyItMatters}</p>
                  <p className="mt-1 text-xs text-indigo-700">{item.verifiedVsInterpretation}</p>
                  <a
                    href={item.evidenceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-xs text-emerald-700 hover:underline break-all"
                  >
                    {item.evidenceUrl} <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              ))}
            </div>
          </div>

          {/* 2-5 Category Intelligence */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900">2. Customer Signals</h3>
              <p className="mt-2 text-xs text-slate-700">{report.customerSignals.summary}</p>
              <ul className="mt-3 space-y-2 text-xs">
                {report.customerSignals.highlights.map((h, i) => (
                  <li key={i} className="rounded bg-slate-50 p-2.5">
                    <strong>{h.theme}</strong> — &ldquo;{h.customerLanguage}&rdquo;
                    <div className="text-slate-600 mt-0.5">{h.implication}</div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900">3. Competitor Intelligence</h3>
              <p className="mt-2 text-xs text-slate-700">{report.competitorIntelligence.summary}</p>
              <ul className="mt-3 space-y-2 text-xs">
                {report.competitorIntelligence.items.map((c, i) => (
                  <li key={i} className="rounded bg-slate-50 p-2.5">
                    <strong>{c.competitor}:</strong> {c.whatChanged}
                    <div className="text-slate-600 mt-0.5">{c.whyItMatters}</div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900">4. Market Intelligence</h3>
              <p className="mt-2 text-xs text-slate-700">{report.marketIntelligence.summary}</p>
              <ul className="mt-3 space-y-2 text-xs">
                {report.marketIntelligence.items.map((m, i) => (
                  <li key={i} className="rounded bg-slate-50 p-2.5">
                    <strong>[{m.type}] {m.development}</strong>
                    <div className="text-slate-600 mt-0.5">{m.impact}</div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900">5. Internal Business Intelligence</h3>
              <p className="mt-2 text-xs text-slate-700">{report.internalBusinessIntelligence.summary}</p>
              <ul className="mt-3 space-y-2 text-xs">
                {report.internalBusinessIntelligence.items.map((x, i) => (
                  <li key={i} className="rounded bg-slate-50 p-2.5">
                    <strong>{x.theme}:</strong> {x.evidence}
                    <div className="text-slate-600 mt-0.5">{x.operationalImpact}</div>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* 6 & 7 Opportunities & Risks */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="rounded-xl border border-emerald-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-bold text-emerald-900">6. Opportunities Identified</h3>
              <div className="mt-3 space-y-2.5">
                {report.opportunitiesIdentified.map((o, i) => (
                  <div key={i} className="rounded-lg bg-emerald-50/40 p-3 text-xs border border-emerald-100">
                    <div className="font-semibold text-slate-900">[{o.priority}] {o.title}</div>
                    <p className="mt-1 text-slate-700">{o.impact}</p>
                    <p className="mt-1 text-emerald-800"><strong>Next step:</strong> {o.nextStep}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-rose-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-bold text-rose-900">7. Risks & Threats</h3>
              <div className="mt-3 space-y-2.5">
                {report.risksAndThreats.map((r, i) => (
                  <div key={i} className="rounded-lg bg-rose-50/40 p-3 text-xs border border-rose-100">
                    <div className="font-semibold text-slate-900">[{r.urgency.toUpperCase()}] {r.title}</div>
                    <p className="mt-1 text-slate-700">{r.possibleImpact}</p>
                    <p className="mt-1 text-slate-500">Evidence: {r.evidence}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 8. Action Tracking */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <CheckSquare className="h-4 w-4 text-indigo-600" />
              8. Recommended Actions for This Week (Interactive Action Tracking)
            </h3>
            <div className="mt-3 space-y-2.5">
              {company.actionItems
                .filter((a) => a.briefId === activeBrief?.id)
                .map((act) => (
                  <div key={act.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-xs">
                    <div>
                      <span className="font-semibold text-slate-900">
                        [{act.priority}] {act.title}
                      </span>
                      <span className="ml-2 text-slate-500">Owner: {act.suggestedOwner}</span>
                      <p className="mt-1 text-slate-600">{act.reason}</p>
                    </div>
                    <select
                      value={act.status}
                      onChange={(e) =>
                        handleActionStatus(
                          act.id,
                          e.target.value as "open" | "in_progress" | "done" | "dismissed"
                        )
                      }
                      className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium"
                    >
                      <option value="open">Open</option>
                      <option value="in_progress">In Progress</option>
                      <option value="done">Done</option>
                      <option value="dismissed">Dismissed</option>
                    </select>
                  </div>
                ))}
            </div>
          </div>

          {/* 9 & 10 Watchlist & Source Appendix */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <h3 className="text-base font-bold text-slate-900">9. What We Should Watch</h3>
            <ul className="space-y-2 text-xs text-slate-700">
              {report.whatWeShouldWatch.map((w, i) => (
                <li key={i}>
                  <strong>{w.signal}</strong> — {w.whyMonitor}{" "}
                  <a href={w.evidenceUrl} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">
                    [Link]
                  </a>
                </li>
              ))}
            </ul>

            <h3 className="text-base font-bold text-slate-900 pt-3 border-t border-slate-100">
              10. Source Appendix
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Source</th>
                    <th className="py-2 pr-3">Published</th>
                    <th className="py-2 pr-3">Discovered</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Evidence Snippet & Link</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.sourceAppendix.map((s, i) => (
                    <tr key={i}>
                      <td className="py-2 pr-3 font-medium text-slate-900">{s.sourceName}</td>
                      <td className="py-2 pr-3">{s.publicationDate || "N/A"}</td>
                      <td className="py-2 pr-3">{s.discoveryDate}</td>
                      <td className="py-2 pr-3">{s.verificationStatus}</td>
                      <td className="py-2">
                        <div>{s.evidenceSnippet}</div>
                        <a href={s.directLink} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline break-all">
                          {s.directLink}
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {report.limitationsAndGaps && (
              <div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
                <strong>Data Coverage & Limitations:</strong> {report.limitationsAndGaps}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No Monday Morning Brief generated for {company.name} yet. Click <strong>Run Full Crawl + Weekly Brief</strong> above.
        </div>
      )}
    </div>
  );
}
