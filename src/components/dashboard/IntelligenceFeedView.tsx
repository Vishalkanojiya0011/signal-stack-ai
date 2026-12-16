"use client";

import React, { useMemo, useState } from "react";
import { ExternalLink, Filter, Search, ShieldCheck, Sparkles } from "lucide-react";
import { CompanyDetail } from "@/lib/frontendTypes";

interface Props {
  company: CompanyDetail;
}

export function IntelligenceFeedView({ company }: Props) {
  const [category, setCategory] = useState("ALL");
  const [competitorId, setCompetitorId] = useState("ALL");
  const [classification, setClassification] = useState("ALL");
  const [verification, setVerification] = useState("ALL");
  const [minRelevance, setMinRelevance] = useState(0);
  const [fromDate, setFromDate] = useState("");
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    return company.signals.filter((s) => {
      if (category !== "ALL" && s.category !== category) return false;
      if (competitorId !== "ALL" && s.competitorId !== competitorId) return false;
      if (classification !== "ALL" && s.classification !== classification) return false;
      if (verification !== "ALL" && s.verificationStatus !== verification) return false;
      if (s.relevanceScore < minRelevance) return false;
      if (fromDate && new Date(s.discoveredAt) < new Date(fromDate)) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${s.title} ${s.whatHappened} ${s.whyItMatters} ${s.evidenceSnippet}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [company.signals, category, competitorId, classification, verification, minRelevance, fromDate, search]);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <Filter className="h-5 w-5 text-indigo-600" />
              Intelligence Feed ({filtered.length} / {company.signals.length})
            </h2>
            <p className="text-sm text-slate-600">
              Ranked signals with separate measures for source reliability, evidence strength, and strategic relevance.
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-6">
          <div className="relative md:col-span-2">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search developments, evidence..."
              className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-xs"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          >
            <option value="ALL">All Categories</option>
            <option value="CUSTOMERS">CUSTOMERS</option>
            <option value="COMPETITORS">COMPETITORS</option>
            <option value="MARKET">MARKET</option>
            <option value="INTERNAL">INTERNAL</option>
          </select>
          <select
            value={competitorId}
            onChange={(e) => setCompetitorId(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          >
            <option value="ALL">All Competitors</option>
            {company.competitors.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <select
            value={classification}
            onChange={(e) => setClassification(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          >
            <option value="ALL">All Impact Types</option>
            <option value="opportunity">Opportunity</option>
            <option value="threat">Threat</option>
            <option value="neutral">Neutral</option>
          </select>
          <select
            value={verification}
            onChange={(e) => setVerification(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          >
            <option value="ALL">All Verification</option>
            <option value="verified_fact">Verified Fact</option>
            <option value="corroborated">Corroborated</option>
            <option value="internal_record">Internal Record</option>
            <option value="unverified_claim">Unverified Claim</option>
          </select>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-600">
          <label className="flex items-center gap-2">
            Min Relevance ({minRelevance}):
            <input
              type="range"
              min={0}
              max={90}
              step={10}
              value={minRelevance}
              onChange={(e) => setMinRelevance(Number(e.target.value))}
            />
          </label>
          <label className="flex items-center gap-2">
            Discovered After:
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="rounded border border-slate-300 px-2 py-1"
            />
          </label>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No intelligence signals match these filters yet. Crawl approved sources or upload internal documents.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((sig) => (
            <div key={sig.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-white">
                      {sig.category}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ${
                        sig.classification === "opportunity"
                          ? "bg-emerald-50 text-emerald-700"
                          : sig.classification === "threat"
                          ? "bg-rose-50 text-rose-700"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {sig.classification}
                    </span>
                    <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 uppercase">
                      Urgency: {sig.urgency}
                    </span>
                    <span className="rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                      {sig.verificationStatus}
                    </span>
                  </div>
                  <h3 className="mt-2 text-base font-semibold text-slate-900">{sig.title}</h3>
                  <p className="text-xs text-slate-500">
                    Source: {sig.sourceName} • Affected Area: {sig.affectedBusinessArea} • Event Date: {sig.eventDate || "Recent"} • Discovered: {new Date(sig.discoveredAt).toLocaleDateString()}
                  </p>
                </div>

                <div className="rounded-lg bg-slate-50 px-3 py-2 text-right border border-slate-200">
                  <div className="text-[11px] uppercase text-slate-500">Composite Rank</div>
                  <div className="text-lg font-bold text-indigo-600">{sig.compositeImportanceScore}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/30 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800 flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5" /> Verified Observation & Evidence
                  </p>
                  <p className="mt-1 text-xs text-slate-800">{sig.whatHappened}</p>
                  <p className="mt-1.5 text-xs italic text-slate-600">&ldquo;{sig.evidenceSnippet}&rdquo;</p>
                  {sig.evidenceUrl.startsWith("http") ? (
                    <a
                      href={sig.evidenceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1 text-xs text-emerald-700 hover:underline break-all"
                    >
                      {sig.evidenceUrl} <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  ) : (
                    <span className="mt-1.5 block text-xs text-slate-500">{sig.evidenceUrl}</span>
                  )}
                </div>

                <div className="rounded-lg border border-indigo-200 bg-indigo-50/30 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-800 flex items-center gap-1">
                    <Sparkles className="h-3.5 w-3.5" /> Strategic Interpretation & Action
                  </p>
                  <p className="mt-1 text-xs text-slate-800">
                    <strong>Why it matters:</strong> {sig.whyItMatters}
                  </p>
                  <p className="mt-1 text-xs text-slate-700">
                    <strong>Interpretation:</strong> {sig.strategicInterpretation}
                  </p>
                  <p className="mt-1.5 text-xs font-medium text-indigo-900">
                    <strong>Recommended Action:</strong> {sig.recommendedAction}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-600">
                <div className="flex flex-wrap gap-3">
                  <span>Strategic Relevance: <strong>{sig.relevanceScore}/100</strong></span>
                  <span>Source Reliability: <strong>{sig.sourceReliabilityScore}/100</strong></span>
                  <span>Evidence Strength: <strong>{sig.evidenceStrengthScore}/100</strong></span>
                  <span>Business Impact: <strong>{sig.businessImpactScore}/100</strong></span>
                  <span>Recency: <strong>{sig.recencyScore}/100</strong></span>
                  <span>Novelty: <strong>{sig.noveltyScore}/100</strong></span>
                </div>
              </div>
              {sig.rankingExplanation && (
                <p className="text-[11px] text-slate-500">
                  <strong>Why ranked here:</strong> {sig.rankingExplanation}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
