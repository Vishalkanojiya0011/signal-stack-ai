"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Building2,
  FileText,
  Filter,
  Layers,
  MessageSquare,
  Radar,
  Settings,
  UserCheck,
} from "lucide-react";
import {
  CompanyDetail,
  CompanySummary,
  HealthStatus,
  TabKey,
} from "@/lib/frontendTypes";
import { CompanySetupView } from "./dashboard/CompanySetupView";
import { AIInterviewView, CompanyProfileView } from "./dashboard/ProfileAndInterviewView";
import { SignalStackView } from "./dashboard/SignalStackView";
import { SourceManagerView } from "./dashboard/SourceManagerView";
import { IntelligenceFeedView } from "./dashboard/IntelligenceFeedView";
import { MondayBriefView } from "./dashboard/MondayBriefView";
import { SettingsView } from "./dashboard/SettingsView";

const NAV_ITEMS: Array<{ key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: "setup", label: "Company Setup", icon: Building2 },
  { key: "profile", label: "Intelligence Profile", icon: UserCheck },
  { key: "interview", label: "AI Interview", icon: MessageSquare },
  { key: "stack", label: "Signal Stack", icon: Layers },
  { key: "sources", label: "Source Manager", icon: Radar },
  { key: "feed", label: "Intelligence Feed", icon: Filter },
  { key: "brief", label: "Monday Brief", icon: FileText },
  { key: "settings", label: "Settings", icon: Settings },
];

export function SignalStackApp() {
  const [companies, setCompanies] = useState<CompanySummary[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("");
  const [companyDetail, setCompanyDetail] = useState<CompanyDetail | null>(null);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("setup");
  const [toast, setToast] = useState<{ msg: string; isError: boolean } | null>(null);

  const notify = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
    setTimeout(() => setToast(null), 6500);
  }, []);

  const loadCompaniesAndHealth = useCallback(async (preferredId?: string) => {
    const [compRes, healthRes] = await Promise.all([
      fetch("/api/companies"),
      fetch("/api/health"),
    ]);
    const compData = await compRes.json();
    const healthData = await healthRes.json();
    setHealth(healthData);

    const list: CompanySummary[] = compData.companies || [];
    setCompanies(list);

    const nextId = preferredId || selectedCompanyId || list[0]?.id || "";
    if (nextId) {
      setSelectedCompanyId(nextId);
      const detailRes = await fetch(`/api/companies/${nextId}`);
      if (detailRes.ok) {
        const detailData = await detailRes.json();
        setCompanyDetail(detailData.company);
      }
    } else {
      setCompanyDetail(null);
    }
  }, [selectedCompanyId]);

  useEffect(() => {
    loadCompaniesAndHealth().catch(() => {});
  }, [loadCompaniesAndHealth]);

  async function handleSelectCompany(id: string) {
    setSelectedCompanyId(id);
    const res = await fetch(`/api/companies/${id}`);
    if (res.ok) {
      const data = await res.json();
      setCompanyDetail(data.company);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Top Header */}
      <header className="border-b border-slate-200 bg-white px-6 py-3.5">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white font-bold text-sm">
              SS
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900 leading-tight">
                Signal Stack AI
              </h1>
              <p className="text-xs text-slate-500">
                Company Intelligence & Executive Briefing Engine
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {companies.length > 0 && (
              <select
                value={selectedCompanyId}
                onChange={(e) => handleSelectCompany(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800"
              >
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.domain})
                  </option>
                ))}
              </select>
            )}

            <span
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                health?.ai.configured
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-amber-50 text-amber-800"
              }`}
            >
              {health?.ai.configured
                ? `Gemini Active (${health.ai.model})`
                : "Gemini Key Missing (.env)"}
            </span>
          </div>
        </div>
      </header>

      {/* AI Config Warning Banner if key not set */}
      {health && !health.ai.configured && (
        <div className="border-b border-amber-200 bg-amber-50 px-6 py-2.5 text-xs text-amber-900">
          <div className="mx-auto flex max-w-7xl items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              <strong>GEMINI_API_KEY is not configured in .env.</strong> Web crawling, SQLite storage, and file parsing work immediately. Add your free Google AI Studio key to <code>.env</code> and restart the server to run live AI research, interviews, analysis, and Monday Morning Brief generation.
            </span>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="mx-auto mt-4 w-full max-w-7xl px-6">
          <div
            className={`rounded-lg border px-4 py-3 text-sm font-medium ${
              toast.isError
                ? "border-rose-200 bg-rose-50 text-rose-800"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            {toast.msg}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-6 py-6 lg:flex-row">
        <aside className="w-full shrink-0 lg:w-60">
          <nav className="space-y-1 rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    active
                      ? "bg-indigo-600 text-white"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {companyDetail && (
            <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4 text-xs space-y-2 shadow-sm">
              <div className="font-semibold text-slate-900">{companyDetail.name}</div>
              <div className="flex justify-between text-slate-600">
                <span>Competitors</span>
                <strong>{companyDetail.competitors.length}</strong>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Approved Sources</span>
                <strong>{companyDetail.sources.filter((s) => s.approvalStatus === "approved").length}</strong>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Collected Signals</span>
                <strong>{companyDetail.signals.length}</strong>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Monday Briefs</span>
                <strong>{companyDetail.briefs.length}</strong>
              </div>
            </div>
          )}
        </aside>

        <main className="min-w-0 flex-1">
          {activeTab === "setup" && (
            <CompanySetupView
              company={companyDetail}
              onCompanyCreated={async (id) => {
                await loadCompaniesAndHealth(id);
              }}
              onRefresh={async () => {
                await loadCompaniesAndHealth(selectedCompanyId);
              }}
              onNotify={notify}
              onGoToTab={(t) => setActiveTab(t)}
            />
          )}

          {activeTab !== "setup" && !companyDetail && (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
              Create or select a company in <strong>Company Setup</strong> first.
            </div>
          )}

          {companyDetail && activeTab === "profile" && (
            <CompanyProfileView
              company={companyDetail}
              onRefresh={() => loadCompaniesAndHealth(selectedCompanyId)}
              onNotify={notify}
            />
          )}

          {companyDetail && activeTab === "interview" && (
            <AIInterviewView
              company={companyDetail}
              onRefresh={() => loadCompaniesAndHealth(selectedCompanyId)}
              onNotify={notify}
              onGoToStack={() => setActiveTab("stack")}
            />
          )}

          {companyDetail && activeTab === "stack" && (
            <SignalStackView
              company={companyDetail}
              onRefresh={() => loadCompaniesAndHealth(selectedCompanyId)}
              onNotify={notify}
            />
          )}

          {companyDetail && activeTab === "sources" && (
            <SourceManagerView
              company={companyDetail}
              onRefresh={() => loadCompaniesAndHealth(selectedCompanyId)}
              onNotify={notify}
            />
          )}

          {companyDetail && activeTab === "feed" && (
            <IntelligenceFeedView company={companyDetail} />
          )}

          {companyDetail && activeTab === "brief" && (
            <MondayBriefView
              company={companyDetail}
              onRefresh={() => loadCompaniesAndHealth(selectedCompanyId)}
              onNotify={notify}
            />
          )}

          {companyDetail && activeTab === "settings" && (
            <SettingsView
              company={companyDetail}
              health={health}
              onRefresh={() => loadCompaniesAndHealth(selectedCompanyId)}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Mandatory Application Footer */}
      <footer className="border-t border-slate-200 bg-white px-6 py-4 text-center text-xs text-slate-600">
        Signal Stack AI — Company Intelligence &amp; Executive Briefing Engine •{" "}
        <strong className="text-slate-900">Developed by Vishal Kanojiya</strong> • Free &amp; Open-Source Stack
      </footer>
    </div>
  );
}
