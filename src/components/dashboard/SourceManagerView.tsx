"use client";

import React, { useState } from "react";
import { Activity, CheckCircle, ExternalLink, Loader2, Play, Plus, ShieldCheck, Trash2, XCircle } from "lucide-react";
import { CompanyDetail } from "@/lib/frontendTypes";

interface Props {
  company: CompanyDetail;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function SourceManagerView({ company, onRefresh, onNotify }: Props) {
  const [crawling, setCrawling] = useState(false);
  const [auditing, setAuditing] = useState(false);
  const [adding, setAdding] = useState(false);

  const [category, setCategory] = useState<"CUSTOMERS" | "COMPETITORS" | "MARKET">("MARKET");
  const [sourceType, setSourceType] = useState("webpage");
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [reason, setReason] = useState("");
  const [credibilityScore, setCredibilityScore] = useState(80);

  async function handleAddSource(e: React.FormEvent) {
    e.preventDefault();
    setAdding(true);
    try {
      const res = await fetch(`/api/companies/${company.id}/sources`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          sourceType,
          name,
          url,
          reasonForInclusion: reason,
          credibilityScore,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add source");
      setName("");
      setUrl("");
      setReason("");
      await onRefresh();
      onNotify(`Added source ${data.source.name}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to add source", true);
    } finally {
      setAdding(false);
    }
  }

  async function handleUpdateSourceStatus(sourceId: string, approvalStatus: "approved" | "rejected" | "removed") {
    try {
      const res = await fetch(`/api/companies/${company.id}/sources`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceId, approvalStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      await onRefresh();
      onNotify(`Source marked as ${approvalStatus}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Update failed", true);
    }
  }

  async function handleRunCrawl() {
    setCrawling(true);
    try {
      const res = await fetch(`/api/companies/${company.id}/crawl`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maxSources: 25 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Crawl failed");
      await onRefresh();
      onNotify(
        `Crawl ${data.crawlRun.status}: checked ${data.crawlRun.sourcesChecked} sources, ${data.crawlRun.newItemsFound} new signals, ${data.crawlRun.duplicatesSkipped} duplicates skipped.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Crawl failed", true);
    } finally {
      setCrawling(false);
    }
  }

  async function handleRunAudit() {
    setAuditing(true);
    try {
      const res = await fetch(`/api/companies/${company.id}/audit`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Audit failed");
      await onRefresh();
      onNotify("Monthly Signal Stack health audit completed.");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Audit failed", true);
    } finally {
      setAuditing(false);
    }
  }

  const discoveredSources = company.sources.filter((s) => s.approvalStatus === "discovered");
  const activeOrApproved = company.sources.filter((s) => s.approvalStatus === "approved");

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Source Manager & Monitoring Engine</h2>
            <p className="text-sm text-slate-600">
              Add/remove sources, approve newly discovered sources, monitor health & duplicates, and run live crawls.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={auditing}
              onClick={handleRunAudit}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              {auditing ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              Run Monthly Health Audit
            </button>
            <button
              type="button"
              disabled={crawling}
              onClick={handleRunCrawl}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {crawling ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              Crawl Approved Sources Now
            </button>
          </div>
        </div>

        <form onSubmit={handleAddSource} className="mt-5 grid grid-cols-1 gap-3 rounded-lg bg-slate-50 p-4 md:grid-cols-6">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as "CUSTOMERS" | "COMPETITORS" | "MARKET")}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="CUSTOMERS">CUSTOMERS</option>
            <option value="COMPETITORS">COMPETITORS</option>
            <option value="MARKET">MARKET</option>
          </select>
          <select
            value={sourceType}
            onChange={(e) => setSourceType(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="webpage">Webpage</option>
            <option value="rss">RSS / Atom</option>
            <option value="community">Community</option>
            <option value="regulatory">Regulatory</option>
            <option value="review">Review Site</option>
          </select>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Source Name"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <input
            type="url"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://..."
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm md:col-span-2"
          />
          <input
            type="number"
            min={1}
            max={100}
            value={credibilityScore}
            onChange={(e) => setCredibilityScore(Number(e.target.value))}
            title="Credibility Score (1-100)"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason for inclusion (required: why monitor this source?)"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm md:col-span-5"
          />
          <button
            type="submit"
            disabled={adding}
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" /> Add Source
          </button>
        </form>
      </div>

      {discoveredSources.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-6 space-y-3">
          <h3 className="text-base font-semibold text-amber-900">
            Newly Discovered Sources Pending Approval ({discoveredSources.length})
          </h3>
          {discoveredSources.map((src) => (
            <div key={src.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-white p-4 border border-amber-200">
              <div>
                <p className="font-semibold text-sm text-slate-900">
                  [{src.category}] {src.name}
                </p>
                <p className="text-xs text-indigo-600 break-all">{src.url}</p>
                <p className="text-xs text-slate-600 mt-1">{src.reasonForInclusion}</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleUpdateSourceStatus(src.id, "approved")}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white"
                >
                  <CheckCircle className="h-3.5 w-3.5" /> Approve
                </button>
                <button
                  type="button"
                  onClick={() => handleUpdateSourceStatus(src.id, "rejected")}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-medium text-rose-700"
                >
                  <XCircle className="h-3.5 w-3.5" /> Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h3 className="text-base font-semibold text-slate-900">
          Approved Sources & Health Table ({activeOrApproved.length})
        </h3>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3">Source</th>
                <th className="py-2 pr-3">Category</th>
                <th className="py-2 pr-3">Health</th>
                <th className="py-2 pr-3">HTTP</th>
                <th className="py-2 pr-3">Credibility</th>
                <th className="py-2 pr-3">Last Crawled</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeOrApproved.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 pr-3">
                    <div className="font-medium text-slate-900">{s.name}</div>
                    {s.url.startsWith("http") ? (
                      <a href={s.url} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline inline-flex items-center gap-1">
                        {s.url.slice(0, 60)}{s.url.length > 60 ? "..." : ""} <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span className="text-slate-500">{s.url}</span>
                    )}
                  </td>
                  <td className="py-2.5 pr-3">{s.category}</td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`rounded-full px-2 py-0.5 font-medium ${
                        s.healthStatus === "healthy"
                          ? "bg-emerald-50 text-emerald-700"
                          : s.healthStatus === "dead"
                          ? "bg-rose-50 text-rose-700"
                          : s.healthStatus === "declining_relevance" || s.healthStatus === "duplicate"
                          ? "bg-amber-50 text-amber-700"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {s.healthStatus}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3">{s.lastHttpStatus ?? "—"}</td>
                  <td className="py-2.5 pr-3">{s.credibilityScore}/100</td>
                  <td className="py-2.5 pr-3">
                    {s.lastCrawledAt ? new Date(s.lastCrawledAt).toLocaleString() : "Never"}
                  </td>
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleUpdateSourceStatus(s.id, "removed")}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3 w-3" /> Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <Activity className="h-4 w-4 text-indigo-600" />
            Crawl History ({company.crawlRuns.length})
          </h3>
          <div className="mt-3 space-y-2.5">
            {company.crawlRuns.map((run) => (
              <div key={run.id} className="rounded-lg border border-slate-200 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">
                    {run.triggerType} • {run.status}
                  </span>
                  <span className="text-slate-500">{new Date(run.startedAt).toLocaleString()}</span>
                </div>
                <p className="mt-1 text-slate-600">
                  Checked: {run.sourcesChecked} | New Signals: {run.newItemsFound} | Duplicates Skipped: {run.duplicatesSkipped}
                </p>
                {run.errorSummary && <p className="mt-1 text-rose-600">{run.errorSummary}</p>}
              </div>
            ))}
            {company.crawlRuns.length === 0 && (
              <p className="text-xs text-slate-500">No crawl runs executed yet.</p>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="text-base font-semibold text-slate-900">
            Monthly Source-Health Audits ({company.auditReports.length})
          </h3>
          <div className="mt-3 space-y-3">
            {company.auditReports.map((rep) => (
              <div key={rep.id} className="rounded-lg border border-slate-200 p-3 text-xs whitespace-pre-wrap text-slate-700">
                {rep.summaryMarkdown}
              </div>
            ))}
            {company.auditReports.length === 0 && (
              <p className="text-xs text-slate-500">No monthly audit reports generated yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
