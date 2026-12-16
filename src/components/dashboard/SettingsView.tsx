"use client";

import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, Loader2, Save, Settings } from "lucide-react";
import { CompanyDetail, HealthStatus } from "@/lib/frontendTypes";

interface Props {
  company: CompanyDetail;
  health: HealthStatus | null;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function SettingsView({ company, health, onRefresh, onNotify }: Props) {
  const [briefingDay, setBriefingDay] = useState(company.briefingDay);
  const [briefingTime, setBriefingTime] = useState(company.briefingTime);
  const [timeZone, setTimeZone] = useState(company.timeZone);
  const [monitoringFreq, setMonitoringFreq] = useState(company.monitoringFreq);
  const [sourceRefreshFreq, setSourceRefreshFreq] = useState(company.sourceRefreshFreq);
  const [monthlyAuditDay, setMonthlyAuditDay] = useState(company.monthlyAuditDay);
  const [monthlyAuditTime, setMonthlyAuditTime] = useState(company.monthlyAuditTime);
  const [saving, setSaving] = useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/companies/${company.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          briefingDay,
          briefingTime,
          timeZone,
          monitoringFreq,
          sourceRefreshFreq,
          monthlyAuditDay: Number(monthlyAuditDay),
          monthlyAuditTime,
        }),
      });
      if (!res.ok) throw new Error("Failed to save settings");
      await onRefresh();
      onNotify("Automation and briefing schedule saved.");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to save settings", true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
          <Settings className="h-5 w-5 text-indigo-600" />
          Briefing, Monitoring & Automation Settings
        </h2>
        <form onSubmit={handleSave} className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-slate-700">Weekly Brief Day</label>
            <select
              value={briefingDay}
              onChange={(e) => setBriefingDay(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="MON">Monday</option>
              <option value="TUE">Tuesday</option>
              <option value="WED">Wednesday</option>
              <option value="THU">Thursday</option>
              <option value="FRI">Friday</option>
              <option value="SAT">Saturday</option>
              <option value="SUN">Sunday</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Weekly Brief Time (24h)</label>
            <input
              type="time"
              value={briefingTime}
              onChange={(e) => setBriefingTime(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Time Zone</label>
            <input
              type="text"
              value={timeZone}
              onChange={(e) => setTimeZone(e.target.value)}
              placeholder="Asia/Kolkata"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Monitoring Frequency</label>
            <select
              value={monitoringFreq}
              onChange={(e) => setMonitoringFreq(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="daily">Daily</option>
              <option value="every_3_days">Every 3 Days</option>
              <option value="weekly">Weekly</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Source Refresh Frequency</label>
            <select
              value={sourceRefreshFreq}
              onChange={(e) => setSourceRefreshFreq(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="weekly">Weekly</option>
              <option value="biweekly">Bi-Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Monthly Audit Day</label>
              <input
                type="number"
                min={1}
                max={28}
                value={monthlyAuditDay}
                onChange={(e) => setMonthlyAuditDay(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Audit Time</label>
              <input
                type="time"
                value={monthlyAuditTime}
                onChange={(e) => setMonthlyAuditTime(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Schedule Settings
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
        <h3 className="text-base font-semibold text-slate-900">System & AI Provider Status</h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="font-semibold text-slate-700">Database (SQLite / Prisma)</div>
            <div className="mt-1 flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span>{health?.database.connected ? "Connected" : "Disconnected"}</span>
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="font-semibold text-slate-700">AI Provider ({health?.ai.provider})</div>
            <div className="mt-1 flex items-center gap-1.5">
              {health?.ai.configured ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-amber-600" />
              )}
              <span>{health?.ai.configured ? `Active (${health.ai.model})` : "GEMINI_API_KEY missing in .env"}</span>
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="font-semibold text-slate-700">node-cron Scheduler</div>
            <div className="mt-1 flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-indigo-600" />
              <span>{health?.scheduler.active ? "Running (Weekly Brief + Monthly Audit)" : "Inactive"}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h3 className="text-base font-semibold text-slate-900">
          Scheduled & Manual Automation Run Logs ({company.automationLogs.length})
        </h3>
        <p className="text-xs text-slate-500 mt-1">
          Failed scheduled runs are logged here explicitly for operational visibility.
        </p>
        <div className="mt-4 space-y-2">
          {company.automationLogs.map((log) => (
            <div
              key={log.id}
              className={`rounded-lg border p-3 text-xs ${
                log.status === "failed"
                  ? "border-rose-200 bg-rose-50/50 text-rose-900"
                  : log.status === "success"
                  ? "border-emerald-200 bg-emerald-50/30 text-slate-800"
                  : "border-slate-200 bg-slate-50 text-slate-800"
              }`}
            >
              <div className="flex items-center justify-between font-semibold">
                <span>
                  [{log.jobType}] — {log.status.toUpperCase()}
                </span>
                <span>{new Date(log.startedAt).toLocaleString()}</span>
              </div>
              <p className="mt-1">{log.message}</p>
            </div>
          ))}
          {company.automationLogs.length === 0 && (
            <p className="text-xs text-slate-500">No automation runs logged yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
