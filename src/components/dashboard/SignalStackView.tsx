"use client";

import React, { useState } from "react";
import { ExternalLink, FileSpreadsheet, Globe, Layers, Loader2, Radar, ShieldAlert, Upload, Users } from "lucide-react";
import { CompanyDetail, safeJsonParse } from "@/lib/frontendTypes";

interface Props {
  company: CompanyDetail;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function SignalStackView({ company, onRefresh, onNotify }: Props) {
  const [discovering, setDiscovering] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [activeCategory, setActiveCategory] = useState<"CUSTOMERS" | "COMPETITORS" | "MARKET" | "INTERNAL">("CUSTOMERS");
  const [sourceLabel, setSourceLabel] = useState("CRM / Sales Call Transcript");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const approvedSources = company.sources.filter((s) => s.approvalStatus === "approved");
  const categoryCounts = {
    CUSTOMERS: approvedSources.filter((s) => s.category === "CUSTOMERS").length,
    COMPETITORS: approvedSources.filter((s) => s.category === "COMPETITORS").length,
    MARKET: approvedSources.filter((s) => s.category === "MARKET").length,
    INTERNAL: approvedSources.filter((s) => s.category === "INTERNAL").length,
  };

  async function handleDiscoverSignalStack() {
    setDiscovering(true);
    try {
      const res = await fetch(`/api/companies/${company.id}/signal-stack/discover`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Discovery failed");
      await onRefresh();
      onNotify(
        `Discovered ${data.competitorsCount} competitors and added ${data.sourcesAdded} justified intelligence sources.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Discovery failed", true);
    } finally {
      setDiscovering(false);
    }
  }

  async function handleFileUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("sourceLabel", sourceLabel);
      const res = await fetch(`/api/companies/${company.id}/internal-upload`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      setSelectedFile(null);
      await onRefresh();
      onNotify(
        data.aiConfigured
          ? `Uploaded ${data.doc.fileName} and extracted ${data.signalsCreated} internal intelligence signals.`
          : `Uploaded ${data.doc.fileName} (${data.doc.rowCount} rows/pages parsed). Configure GEMINI_API_KEY to run AI extraction.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Upload failed", true);
    } finally {
      setUploading(false);
    }
  }

  const filteredSources = company.sources.filter(
    (s) => s.category === activeCategory && s.approvalStatus !== "removed" && s.approvalStatus !== "rejected"
  );

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <Layers className="h-5 w-5 text-indigo-600" />
              Signal Stack — 4 Intelligence Pillars
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Every selected source is justified by specificity, recency, credibility, and business relevance.
            </p>
          </div>
          <button
            type="button"
            disabled={discovering}
            onClick={handleDiscoverSignalStack}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {discovering ? <Loader2 className="h-4 w-4 animate-spin" /> : <Radar className="h-4 w-4" />}
            Discover & Build Signal Stack
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          {(
            [
              { key: "CUSTOMERS", label: "Customers", icon: Users, desc: "Complaints, needs & language" },
              { key: "COMPETITORS", label: "Competitors", icon: ShieldAlert, desc: `${company.competitors.length} tracked rivals` },
              { key: "MARKET", label: "Market", icon: Globe, desc: "Policy, tech & industry" },
              { key: "INTERNAL", label: "Internal", icon: FileSpreadsheet, desc: "CRM, calls, PDF/CSV/Excel" },
            ] as const
          ).map((cat) => {
            const Icon = cat.icon;
            const active = activeCategory === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setActiveCategory(cat.key)}
                className={`rounded-xl border p-4 text-left transition ${
                  active
                    ? "border-indigo-500 bg-indigo-50/60 ring-1 ring-indigo-500"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center justify-between">
                  <Icon className={`h-5 w-5 ${active ? "text-indigo-600" : "text-slate-500"}`} />
                  <span className="rounded-full bg-slate-900 px-2 py-0.5 text-xs font-semibold text-white">
                    {categoryCounts[cat.key]}
                  </span>
                </div>
                <p className="mt-2 font-semibold text-sm text-slate-900">{cat.label}</p>
                <p className="text-xs text-slate-500">{cat.desc}</p>
              </button>
            );
          })}
        </div>
      </div>

      {activeCategory === "COMPETITORS" && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="text-base font-semibold text-slate-900">
            Identified Competitors & Substitutes ({company.competitors.length})
          </h3>
          {company.competitors.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">
              No competitors discovered yet. Click <strong>Discover & Build Signal Stack</strong> above.
            </p>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              {company.competitors.map((comp) => (
                <div key={comp.id} className="rounded-lg border border-slate-200 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-semibold text-slate-900">{comp.name}</h4>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 capitalize">
                      {comp.category}
                    </span>
                  </div>
                  <a
                    href={comp.websiteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-xs text-indigo-600 hover:underline break-all"
                  >
                    {comp.websiteUrl} <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                  <p className="mt-2 text-xs text-slate-700">
                    <strong>Why it matters:</strong> {comp.whyRelevant}
                  </p>
                  {comp.monitoringFocus && (
                    <p className="mt-1 text-xs text-slate-500">
                      <strong>Monitoring focus:</strong> {comp.monitoringFocus}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeCategory === "INTERNAL" && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Upload Internal Intelligence (CSV, Excel .xlsx, PDF, TXT)
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              Upload CRM exports, sales call transcripts, support tickets, or product feedback to detect recurring objections, lost-deal reasons, product requests, and emerging risks.
            </p>
          </div>
          <form onSubmit={handleFileUpload} className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <input
              type="text"
              value={sourceLabel}
              onChange={(e) => setSourceLabel(e.target.value)}
              placeholder="Label (e.g., Q4 Lost Deals CRM Export)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="file"
              accept=".csv,.xlsx,.xls,.pdf,.txt,.md"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm file:mr-3 file:rounded file:border-0 file:bg-indigo-50 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-indigo-700"
            />
            <button
              type="submit"
              disabled={uploading || !selectedFile}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              Parse & Analyze Document
            </button>
          </form>

          {company.internalDocs.length > 0 && (
            <div className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Uploaded Internal Documents ({company.internalDocs.length})
              </h4>
              {company.internalDocs.map((doc) => {
                const summary = safeJsonParse<{
                  summary?: string;
                  recurringObjections?: string[];
                  lostDealReasons?: string[];
                  productRequests?: string[];
                }>(doc.analysisSummaryJson, {});
                return (
                  <div key={doc.id} className="rounded-lg border border-slate-200 p-4 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">
                        {doc.fileName} <span className="text-xs font-normal text-slate-500">({doc.sourceLabel})</span>
                      </span>
                      <span className="text-xs text-slate-500">
                        {doc.fileType.toUpperCase()} • {doc.rowCount} rows/pages
                      </span>
                    </div>
                    {summary.summary && <p className="mt-2 text-xs text-slate-700">{summary.summary}</p>}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h3 className="text-base font-semibold text-slate-900">
          {activeCategory} Sources ({filteredSources.length})
        </h3>
        {filteredSources.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">
            No sources in {activeCategory} yet.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {filteredSources.map((src) => (
              <div key={src.id} className="rounded-lg border border-slate-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-semibold text-sm text-slate-900">{src.name}</h4>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {src.sourceType}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                          src.approvalStatus === "approved"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {src.approvalStatus}
                      </span>
                      <span className="rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                        Credibility {src.credibilityScore}/100
                      </span>
                    </div>
                    {src.url.startsWith("http") ? (
                      <a
                        href={src.url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-xs text-indigo-600 hover:underline break-all"
                      >
                        {src.url} <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    ) : (
                      <p className="mt-1 text-xs text-slate-500">{src.url}</p>
                    )}
                  </div>
                  <span className="text-xs text-slate-500">
                    Health: <strong className="text-slate-700">{src.healthStatus}</strong>
                  </span>
                </div>

                <p className="mt-2 text-xs text-slate-700">
                  <strong>Reason for inclusion:</strong> {src.reasonForInclusion}
                </p>
                <div className="mt-2 grid grid-cols-1 gap-2 text-[11px] text-slate-500 md:grid-cols-3">
                  {src.specificityNote && <span><strong>Specificity:</strong> {src.specificityNote}</span>}
                  {src.recencyNote && <span><strong>Recency:</strong> {src.recencyNote}</span>}
                  {src.credibilityNote && <span><strong>Credibility:</strong> {src.credibilityNote}</span>}
                </div>
                {src.reassessmentNote && (
                  <p className="mt-2 rounded bg-amber-50 px-2.5 py-1 text-xs text-amber-800">
                    {src.reassessmentNote}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
