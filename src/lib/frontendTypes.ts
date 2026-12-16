export type TabKey =
  | "setup"
  | "profile"
  | "interview"
  | "stack"
  | "sources"
  | "feed"
  | "brief"
  | "settings";

export interface CompanySummary {
  id: string;
  name: string;
  websiteUrl: string;
  domain: string;
  industry: string;
  description: string;
  researchStatus: string;
  businessContextVersion: number;
  createdAt: string;
  _count?: {
    sources: number;
    competitors: number;
    signals: number;
    briefs: number;
    interviewQuestions: number;
  };
}

export interface InterviewQARecord {
  id: string;
  questionIndex: number;
  isFollowUp: boolean;
  parentQuestionId: string | null;
  topicArea: string;
  questionText: string;
  rationale: string;
  answerText: string | null;
  status: string;
  isConfidential: boolean;
}

export interface CompetitorRecord {
  id: string;
  name: string;
  websiteUrl: string;
  category: string;
  whyRelevant: string;
  monitoringFocus: string;
  status: string;
}

export interface SignalSourceRecord {
  id: string;
  competitorId: string | null;
  competitor?: { name: string } | null;
  category: "CUSTOMERS" | "COMPETITORS" | "MARKET" | "INTERNAL";
  sourceType: string;
  name: string;
  url: string;
  urlCanonical: string;
  reasonForInclusion: string;
  specificityNote: string;
  recencyNote: string;
  credibilityNote: string;
  credibilityScore: number;
  approvalStatus: string;
  healthStatus: string;
  isActive: boolean;
  reassessmentNote: string;
  lastCrawledAt: string | null;
  lastHttpStatus: number | null;
  consecutiveFailures: number;
  _count?: { snapshots: number; signals: number };
}

export interface CrawlRunRecord {
  id: string;
  triggerType: string;
  status: string;
  sourcesChecked: number;
  newItemsFound: number;
  duplicatesSkipped: number;
  errorSummary: string;
  startedAt: string;
  finishedAt: string | null;
}

export interface InternalDocRecord {
  id: string;
  fileName: string;
  fileType: string;
  sourceLabel: string;
  rowCount: number;
  analysisSummaryJson: string;
  uploadedAt: string;
}

export interface IntelligenceSignalRecord {
  id: string;
  sourceId: string | null;
  competitorId: string | null;
  category: string;
  title: string;
  whatHappened: string;
  eventDate: string;
  discoveredAt: string;
  sourceName: string;
  evidenceUrl: string;
  evidenceSnippet: string;
  verificationStatus: string;
  whyItMatters: string;
  affectedBusinessArea: string;
  classification: string;
  urgency: string;
  recommendedAction: string;
  strategicInterpretation: string;
  relevanceScore: number;
  businessImpactScore: number;
  urgencyScore: number;
  sourceReliabilityScore: number;
  evidenceStrengthScore: number;
  recencyScore: number;
  noveltyScore: number;
  compositeImportanceScore: number;
  rankingExplanation: string;
}

export interface MondayBriefRecord {
  id: string;
  weekLabel: string;
  triggerType: string;
  status: string;
  reportJson: string;
  markdownOutput: string;
  emailHtmlOutput: string;
  errorMessage: string;
  createdAt: string;
}

export interface BriefActionRecord {
  id: string;
  briefId: string;
  title: string;
  reason: string;
  suggestedOwner: string;
  priority: string;
  status: string;
}

export interface AuditReportRecord {
  id: string;
  triggerType: string;
  deadSourceIdsJson: string;
  duplicateSourceIdsJson: string;
  decliningSourceIdsJson: string;
  discoveredSourceIdsJson: string;
  recommendationsJson: string;
  summaryMarkdown: string;
  createdAt: string;
}

export interface AutomationLogRecord {
  id: string;
  jobType: string;
  status: string;
  message: string;
  startedAt: string;
  finishedAt: string | null;
}

export interface ContextChangeRecord {
  id: string;
  previousContextSummary: string;
  newContextSummary: string;
  deprecatedSourcesJson: string;
  recommendedSourcesJson: string;
  explanation: string;
  createdAt: string;
}

export interface CompanyDetail extends CompanySummary {
  initialResearchJson: string;
  profileJson: string;
  briefingDay: string;
  briefingTime: string;
  timeZone: string;
  monitoringFreq: string;
  sourceRefreshFreq: string;
  monthlyAuditDay: number;
  monthlyAuditTime: string;
  interviewQuestions: InterviewQARecord[];
  competitors: CompetitorRecord[];
  sources: SignalSourceRecord[];
  crawlRuns: CrawlRunRecord[];
  internalDocs: InternalDocRecord[];
  signals: IntelligenceSignalRecord[];
  briefs: MondayBriefRecord[];
  actionItems: BriefActionRecord[];
  auditReports: AuditReportRecord[];
  automationLogs: AutomationLogRecord[];
  contextChanges: ContextChangeRecord[];
}

export interface HealthStatus {
  ok: boolean;
  database: { connected: boolean; provider: string; companyCount: number };
  ai: { provider: string; model: string; configured: boolean; message: string };
  scheduler: { active: boolean; tasksCount: number };
}

export function safeJsonParse<T>(raw: string | undefined | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
