"use client";

import React, { useState } from "react";
import { Check, Edit3, Lock, Loader2, MessageSquare, RefreshCw, Send, SkipForward } from "lucide-react";
import { CompanyDetail, InterviewQARecord, safeJsonParse } from "@/lib/frontendTypes";
import { CompanyProfileStructured } from "@/lib/ai/types";

interface InterviewProps {
  company: CompanyDetail;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
  onGoToStack: () => void;
}

export function AIInterviewView({ company, onRefresh, onNotify, onGoToStack }: InterviewProps) {
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [answerDraft, setAnswerDraft] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");

  const questions = company.interviewQuestions;
  const currentPending: InterviewQARecord | undefined = questions.find((q) => q.status === "pending");
  const answeredCount = questions.filter((q) => q.status === "answered").length;
  const skippedCount = questions.filter((q) => q.status === "skipped").length;

  async function handleStartInterview() {
    setGenerating(true);
    try {
      const res = await fetch(`/api/companies/${company.id}/interview/start`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate interview");
      await onRefresh();
      onNotify(`Generated ${data.questions.length} company-specific interview questions.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to start interview", true);
    } finally {
      setGenerating(false);
    }
  }

  async function handleSubmitCurrent(skip = false) {
    if (!currentPending) return;
    if (!skip && !answerDraft.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/companies/${company.id}/interview/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionId: currentPending.id,
          answerText: skip ? undefined : answerDraft,
          skip,
          isConfidential: skip,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit answer");
      setAnswerDraft("");
      await onRefresh();
      if (data.followUpCreated) {
        onNotify("Answer saved. An adaptive follow-up question was generated.");
      } else {
        onNotify(skip ? "Question skipped as confidential." : "Answer saved to intelligence profile.");
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Submission failed", true);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveEdit(qId: string) {
    setSubmitting(true);
    try {
      const res = await fetch(`/api/companies/${company.id}/interview/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionId: qId,
          answerText: editDraft,
          skip: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      setEditingId(null);
      await onRefresh();
      onNotify("Updated interview answer and refreshed profile.");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Update failed", true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-indigo-600" />
              Adaptive Founder Interview — {company.name}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Tailored 10-question interview generated from {company.name}&apos;s business model and initial research. Asks one question at a time with adaptive follow-ups.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {questions.length === 0 ? (
              <button
                type="button"
                onClick={handleStartInterview}
                disabled={generating}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 flex items-center gap-2"
              >
                {generating && <Loader2 className="h-4 w-4 animate-spin" />}
                Generate 10-Question Interview
              </button>
            ) : (
              <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                {answeredCount} answered • {skippedCount} skipped • {questions.length} total
              </span>
            )}
          </div>
        </div>

        {currentPending && (
          <div className="mt-6 rounded-xl border-2 border-indigo-200 bg-indigo-50/30 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
                Question {currentPending.questionIndex}
                {currentPending.isFollowUp ? " (Adaptive Follow-Up)" : ""} • {currentPending.topicArea}
              </span>
              <span className="text-xs text-slate-500">One question at a time</span>
            </div>
            <p className="mt-2 text-base font-semibold text-slate-900">{currentPending.questionText}</p>
            {currentPending.rationale && (
              <p className="mt-1 text-xs text-slate-600">Why we ask: {currentPending.rationale}</p>
            )}

            <textarea
              rows={4}
              value={answerDraft}
              onChange={(e) => setAnswerDraft(e.target.value)}
              placeholder="Enter founder / business context here..."
              className="mt-4 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm focus:border-indigo-500 focus:outline-none"
            />

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSubmitCurrent(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <SkipForward className="h-3.5 w-3.5" />
                <Lock className="h-3.5 w-3.5 text-amber-600" />
                Skip (Confidential)
              </button>

              <button
                type="button"
                disabled={submitting || !answerDraft.trim()}
                onClick={() => handleSubmitCurrent(false)}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Submit Answer & Continue
              </button>
            </div>
          </div>
        )}

        {questions.length > 0 && !currentPending && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
            <div className="flex items-center gap-2 text-sm font-medium text-emerald-800">
              <Check className="h-5 w-5" />
              Interview complete! Your structured Company Intelligence Profile is ready.
            </div>
            <button
              type="button"
              onClick={onGoToStack}
              className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
            >
              Build Signal Stack →
            </button>
          </div>
        )}
      </div>

      {questions.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="text-base font-semibold text-slate-900">
            Interview Transcript (Editable Anytime)
          </h3>
          <div className="mt-4 space-y-3">
            {questions.map((q) => (
              <div key={q.id} className="rounded-lg border border-slate-200 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold text-indigo-600">
                      Q{q.questionIndex}
                      {q.isFollowUp ? " • Follow-Up" : ""} — {q.topicArea}
                    </span>
                    <p className="mt-1 text-sm font-medium text-slate-900">{q.questionText}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(q.id);
                      setEditDraft(q.answerText || "");
                    }}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
                  >
                    <Edit3 className="h-3 w-3" /> Edit
                  </button>
                </div>

                {editingId === q.id ? (
                  <div className="mt-3 space-y-2">
                    <textarea
                      rows={3}
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 p-2 text-sm"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleSaveEdit(q.id)}
                        className="rounded bg-indigo-600 px-3 py-1 text-xs font-medium text-white"
                      >
                        Save Answer
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded border border-slate-300 px-3 py-1 text-xs text-slate-700"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-slate-700">
                    {q.status === "skipped" ? (
                      <span className="italic text-amber-700">[Skipped — marked confidential]</span>
                    ) : q.answerText ? (
                      q.answerText
                    ) : (
                      <span className="italic text-slate-400">[Pending answer]</span>
                    )}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface ProfileProps {
  company: CompanyDetail;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function CompanyProfileView({ company, onRefresh, onNotify }: ProfileProps) {
  const parsed = safeJsonParse<Partial<CompanyProfileStructured>>(company.profileJson, {});
  const [profileText, setProfileText] = useState(
    JSON.stringify(parsed, null, 2)
  );
  const [newContextNote, setNewContextNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [reassessing, setReassessing] = useState(false);

  async function handleRebuildProfile() {
    setSaving(true);
    try {
      const res = await fetch(`/api/companies/${company.id}/interview/profile`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to synthesize profile");
      setProfileText(JSON.stringify(data.profile, null, 2));
      await onRefresh();
      onNotify("Rebuilt Company Intelligence Profile from interview answers.");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed", true);
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveProfile(reassessSources: boolean) {
    setSaving(true);
    try {
      const res = await fetch(`/api/companies/${company.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profileJson: profileText,
          reassessSources,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save profile");
      await onRefresh();
      onNotify(
        reassessSources
          ? "Profile saved and Signal Stack reassessed for new business context."
          : "Company Intelligence Profile updated."
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to save", true);
    } finally {
      setSaving(false);
    }
  }

  async function handleContextShift() {
    if (!newContextNote.trim()) return;
    setReassessing(true);
    try {
      const res = await fetch(`/api/companies/${company.id}/signal-stack/reassess`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newContextSummary: newContextNote }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Reassessment failed");
      setNewContextNote("");
      await onRefresh();
      onNotify(
        `Context shifted! Deprecated ${data.reassessment.sourcesToDeprecate.length} sources and recommended ${data.addedRecommendations.length} new sources.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Context shift failed", true);
    } finally {
      setReassessing(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Company Intelligence Profile (v{company.businessContextVersion})
            </h2>
            <p className="text-sm text-slate-600">
              Structured intelligence profile synthesized from initial research and interview answers. Editable anytime.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRebuildProfile}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Sync from Interview Answers
          </button>
        </div>

        <textarea
          rows={14}
          value={profileText}
          onChange={(e) => setProfileText(e.target.value)}
          className="w-full rounded-lg border border-slate-300 font-mono text-xs p-3 bg-slate-50 focus:border-indigo-500 focus:outline-none"
        />

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSaveProfile(false)}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            Save Profile Edits
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSaveProfile(true)}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            Save & Reassess Signal Stack
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-6 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Business Context Change Reassessment
          </h3>
          <p className="text-xs text-slate-600 mt-1">
            Simulate a strategic pivot or context update (e.g., shifting target geography, pricing tier, or product line). The system reassesses source relevance, marks outdated sources, recommends new sources, and logs what changed.
          </p>
        </div>
        <textarea
          rows={3}
          value={newContextNote}
          onChange={(e) => setNewContextNote(e.target.value)}
          placeholder="Describe the new business context (e.g., Expanding from B2C study abroad counseling into B2B university SaaS admissions software in Europe and UK)..."
          className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm"
        />
        <button
          type="button"
          disabled={reassessing || newContextNote.trim().length < 10}
          onClick={handleContextShift}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {reassessing && <Loader2 className="h-4 w-4 animate-spin" />}
          Apply Context Change & Reassess Sources
        </button>

        {company.contextChanges.length > 0 && (
          <div className="mt-4 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              Reassessment History
            </h4>
            {company.contextChanges.map((chg) => (
              <div key={chg.id} className="rounded-lg border border-indigo-100 bg-white p-4 text-sm">
                <p className="font-medium text-slate-900">{chg.explanation}</p>
                <p className="mt-1 text-xs text-slate-500">
                  Updated: {new Date(chg.createdAt).toLocaleString()}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
