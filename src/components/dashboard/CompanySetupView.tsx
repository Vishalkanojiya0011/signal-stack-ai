"use client";

import React, { useState } from "react";
import { Building2, CheckCircle2, ExternalLink, HelpCircle, Loader2, Search, Sparkles } from "lucide-react";
import { CompanyDetail, safeJsonParse } from "@/lib/frontendTypes";
import { InitialResearchResult } from "@/lib/ai/types";

interface Props {
  company: CompanyDetail | null;
  onCompanyCreated: (id: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
  onGoToTab: (tab: "interview" | "stack") => void;
}

export function CompanySetupView({
  company,
  onCompanyCreated,
  onRefresh,
  onNotify,
  onGoToTab,
}: Props) {
  const [name, setName] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [creating, setCreating] = useState(false);
  const [researching, setResearching] = useState(false);

  const research = company
    ? safeJsonParse<Partial<InitialResearchResult>>(company.initialResearchJson, {})
    : {};

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !websiteUrl.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/companies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, websiteUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create company");
      setName("");
      setWebsiteUrl("");
      await onCompanyCreated(data.company.id);
      onNotify(`Created workspace for ${data.company.name}. Now run Initial Research.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to create company", true);
    } finally {
      setCreating(false);
    }
  }

  async function handleRunResearch() {
    if (!company) return;
    setResearching(true);
    try {
      const res = await fetch(`/api/companies/${company.id}/research`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Initial research failed");
      await onRefresh();
      onNotify(
        `Initial Research complete (${data.pagesCrawled} pages crawled, ${data.searchHitsCount} web hits).`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Research failed", true);
    } finally {
      setResearching(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <Building2 className="h-5 w-5 text-indigo-600" />
              Company Setup
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Enter any company name and website URL to initialize an independent Signal Stack workspace.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setName("MeetUniversity");
              setWebsiteUrl("https://www.meetuniversity.com");
            }}
            className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
          >
            Fill MeetUniversity
          </button>
        </div>

        <form onSubmit={handleCreate} className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-slate-700">Company Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. MeetUniversity"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Website URL</label>
            <input
              type="text"
              required
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              placeholder="https://www.meetuniversity.com"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={creating}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              Create Company Workspace
            </button>
          </div>
        </form>
      </div>

      {company && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-semibold text-slate-900">{company.name}</h3>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                  {company.industry || "Industry pending"}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    company.researchStatus === "completed"
                      ? "bg-emerald-50 text-emerald-700"
                      : company.researchStatus === "failed"
                      ? "bg-rose-50 text-rose-700"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  Research: {company.researchStatus}
                </span>
              </div>
              <a
                href={company.websiteUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-xs text-indigo-600 hover:underline"
              >
                {company.websiteUrl} <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRunResearch}
                disabled={researching}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 flex items-center gap-2"
              >
                {researching ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                {company.researchStatus === "completed" ? "Re-run Live Research" : "Run Initial Research"}
              </button>
              {company.researchStatus === "completed" && (
                <button
                  type="button"
                  onClick={() => onGoToTab("interview")}
                  className="rounded-lg border border-indigo-600 px-4 py-2 text-sm font-medium text-indigo-600 hover:bg-indigo-50"
                >
                  Proceed to AI Interview →
                </button>
              )}
            </div>
          </div>

          {research.summary ? (
            <div className="space-y-5">
              <div className="rounded-lg bg-slate-50 p-4">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Company Overview & Positioning
                </h4>
                <p className="mt-1.5 text-sm text-slate-800">{research.summary}</p>
                {research.positioning && (
                  <p className="mt-2 text-xs text-slate-600">
                    <strong>Positioning:</strong> {research.positioning}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-lg border border-slate-200 p-4">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Products & Services
                  </h4>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-slate-700">
                    {(research.productsServices || []).map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-lg border border-slate-200 p-4">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Customer Segments
                  </h4>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-slate-700">
                    {(research.customerSegments || []).map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-4">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-800">
                    <CheckCircle2 className="h-4 w-4" />
                    Verified Facts (Source-Backed)
                  </h4>
                  <div className="mt-3 space-y-3">
                    {(research.verifiedFacts || []).map((fact, idx) => (
                      <div key={idx} className="rounded-md bg-white p-3 border border-emerald-100">
                        <p className="text-sm font-medium text-slate-900">{fact.claim}</p>
                        <p className="mt-1 text-xs text-slate-600 italic">&ldquo;{fact.snippet}&rdquo;</p>
                        <a
                          href={fact.evidenceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-xs text-emerald-700 hover:underline break-all"
                        >
                          {fact.evidenceUrl} <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-4">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-800">
                    <HelpCircle className="h-4 w-4" />
                    Assumptions & Hypotheses (To Verify in Interview)
                  </h4>
                  <div className="mt-3 space-y-3">
                    {(research.assumptions || []).map((assump, idx) => (
                      <div key={idx} className="rounded-md bg-white p-3 border border-amber-100">
                        <p className="text-sm font-medium text-slate-900">{assump.hypothesis}</p>
                        <p className="mt-1 text-xs text-slate-600">{assump.rationale}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              Click <strong>Run Initial Research</strong> to crawl {company.websiteUrl}, gather live public search context, and separate verified facts from assumptions.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
