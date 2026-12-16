import { z } from "zod";

export const VerifiedFactSchema = z.object({
  claim: z.string(),
  evidenceUrl: z.string(),
  snippet: z.string(),
});

export const AssumptionSchema = z.object({
  hypothesis: z.string(),
  rationale: z.string(),
});

export const InitialResearchSchema = z.object({
  summary: z.string(),
  industry: z.string(),
  productsServices: z.array(z.string()),
  customerSegments: z.array(z.string()),
  positioning: z.string(),
  verifiedFacts: z.array(VerifiedFactSchema),
  assumptions: z.array(AssumptionSchema),
});
export type InitialResearchResult = z.infer<typeof InitialResearchSchema>;

export const CompanyProfileSchema = z.object({
  businessLines: z.array(z.string()),
  revenueStreams: z.array(z.string()),
  highValueSegments: z.array(z.string()),
  customerProblems: z.array(z.string()),
  differentiators: z.array(z.string()),
  knownCompetitors: z.array(z.string()),
  marketChanges: z.array(z.string()),
  materialDevelopments: z.array(z.string()),
  growthPriorities: z.array(z.string()),
  internalContext: z.string(),
  decisionGoals: z.array(z.string()),
  customNotes: z.string().default(""),
});
export type CompanyProfileStructured = z.infer<typeof CompanyProfileSchema>;

export const GeneratedInterviewQuestionSchema = z.object({
  questionIndex: z.number().int().min(1).max(15),
  topicArea: z.string(),
  questionText: z.string(),
  rationale: z.string(),
});
export const InterviewQuestionBatchSchema = z.object({
  questions: z.array(GeneratedInterviewQuestionSchema).min(10).max(10),
});
export type InterviewQuestionBatch = z.infer<typeof InterviewQuestionBatchSchema>;

export const FollowUpDecisionSchema = z.object({
  shouldAskFollowUp: z.boolean(),
  followUpQuestion: z.string().default(""),
  topicArea: z.string().default(""),
  rationale: z.string().default(""),
});
export type FollowUpDecision = z.infer<typeof FollowUpDecisionSchema>;

export const DiscoveredCompetitorSchema = z.object({
  name: z.string(),
  websiteUrl: z.string(),
  category: z.enum(["direct", "substitute", "adjacent"]),
  whyRelevant: z.string(),
  monitoringFocus: z.string(),
});

export const DiscoveredSourceSchema = z.object({
  category: z.enum(["CUSTOMERS", "COMPETITORS", "MARKET"]),
  sourceType: z.enum(["webpage", "rss", "sitemap", "community", "regulatory", "review"]),
  name: z.string(),
  url: z.string(),
  competitorName: z.string().optional().default(""),
  reasonForInclusion: z.string(),
  specificityNote: z.string(),
  recencyNote: z.string(),
  credibilityNote: z.string(),
  credibilityScore: z.number().int().min(1).max(100),
});

export const SignalStackPlanSchema = z.object({
  competitors: z.array(DiscoveredCompetitorSchema).min(5).max(10),
  sources: z.array(DiscoveredSourceSchema),
});
export type SignalStackPlan = z.infer<typeof SignalStackPlanSchema>;

export const SignalAnalysisSchema = z.object({
  isMeaningfulDevelopment: z.boolean(),
  skipReason: z.string().default(""),
  title: z.string(),
  category: z.enum(["CUSTOMERS", "COMPETITORS", "MARKET", "INTERNAL"]),
  whatHappened: z.string(),
  eventDate: z.string().default(""),
  evidenceSnippet: z.string(),
  verificationStatus: z.enum(["verified_fact", "corroborated", "unverified_claim", "internal_record"]),
  whyItMatters: z.string(),
  affectedBusinessArea: z.string(),
  classification: z.enum(["opportunity", "threat", "neutral"]),
  urgency: z.enum(["critical", "high", "medium", "low"]),
  recommendedAction: z.string(),
  strategicInterpretation: z.string(),
  relevanceScore: z.number().int().min(0).max(100),
  businessImpactScore: z.number().int().min(0).max(100),
  urgencyScore: z.number().int().min(0).max(100),
  evidenceStrengthScore: z.number().int().min(0).max(100),
  noveltyScore: z.number().int().min(0).max(100),
  rankingExplanation: z.string(),
});
export type SignalAnalysisResult = z.infer<typeof SignalAnalysisSchema>;

export const BriefOpportunitySchema = z.object({
  title: z.string(),
  evidence: z.string(),
  evidenceUrl: z.string(),
  impact: z.string(),
  nextStep: z.string(),
  priority: z.enum(["P0", "P1", "P2"]),
});

export const BriefRiskSchema = z.object({
  title: z.string(),
  evidence: z.string(),
  evidenceUrl: z.string(),
  possibleImpact: z.string(),
  urgency: z.enum(["critical", "high", "medium", "low"]),
});

export const BriefActionSchema = z.object({
  title: z.string(),
  reason: z.string(),
  suggestedOwner: z.string(),
  priority: z.enum(["P0", "P1", "P2"]),
});

export const BriefSourceAppendixItemSchema = z.object({
  sourceName: z.string(),
  directLink: z.string(),
  publicationDate: z.string(),
  discoveryDate: z.string(),
  evidenceSnippet: z.string(),
  verificationStatus: z.string(),
});

export const MondayBriefSchema = z.object({
  executiveSummary: z.array(z.object({
    headline: z.string(),
    whyItMatters: z.string(),
    evidenceUrl: z.string(),
    verifiedVsInterpretation: z.string(),
  })).max(5),
  customerSignals: z.object({
    hasDevelopments: z.boolean(),
    summary: z.string(),
    highlights: z.array(z.object({
      theme: z.string(),
      customerLanguage: z.string(),
      implication: z.string(),
      evidenceUrl: z.string(),
    })),
  }),
  competitorIntelligence: z.object({
    hasDevelopments: z.boolean(),
    summary: z.string(),
    items: z.array(z.object({
      competitor: z.string(),
      whatChanged: z.string(),
      evidence: z.string(),
      evidenceUrl: z.string(),
      whyItMatters: z.string(),
      implications: z.string(),
    })),
  }),
  marketIntelligence: z.object({
    hasDevelopments: z.boolean(),
    summary: z.string(),
    items: z.array(z.object({
      development: z.string(),
      type: z.string(),
      impact: z.string(),
      evidenceUrl: z.string(),
    })),
  }),
  internalBusinessIntelligence: z.object({
    hasDevelopments: z.boolean(),
    summary: z.string(),
    items: z.array(z.object({
      theme: z.string(),
      evidence: z.string(),
      operationalImpact: z.string(),
    })),
  }),
  opportunitiesIdentified: z.array(BriefOpportunitySchema),
  risksAndThreats: z.array(BriefRiskSchema),
  recommendedActions: z.array(BriefActionSchema),
  whatWeShouldWatch: z.array(z.object({
    signal: z.string(),
    whyMonitor: z.string(),
    evidenceUrl: z.string(),
  })),
  sourceAppendix: z.array(BriefSourceAppendixItemSchema),
  limitationsAndGaps: z.string().default(""),
});
export type MondayBriefReport = z.infer<typeof MondayBriefSchema>;

export const ContextReassessmentSchema = z.object({
  explanation: z.string(),
  sourcesToDeprecate: z.array(z.object({
    sourceId: z.string(),
    reason: z.string(),
  })),
  sourcesToKeepNotes: z.array(z.object({
    sourceId: z.string(),
    note: z.string(),
  })),
  newRecommendedSources: z.array(DiscoveredSourceSchema),
});
export type ContextReassessmentResult = z.infer<typeof ContextReassessmentSchema>;

export class AIProviderNotConfiguredError extends Error {
  constructor(message = "GEMINI_API_KEY is not configured. Add GEMINI_API_KEY to .env to enable live AI generation.") {
    super(message);
    this.name = "AIProviderNotConfiguredError";
  }
}

/** Thrown when Gemini stays unavailable (e.g. HTTP 503 high demand) after all retries and fallbacks. */
export class AIProviderUnavailableError extends Error {
  readonly upstreamStatus: number | undefined;
  constructor(
    message = "The AI service (Google Gemini) is temporarily busy due to high demand. We retried automatically but it is still unavailable. Please try again in a few minutes.",
    upstreamStatus?: number
  ) {
    super(message);
    this.name = "AIProviderUnavailableError";
    this.upstreamStatus = upstreamStatus;
  }
}

export interface AIProviderStatus {
  provider: string;
  model: string;
  configured: boolean;
  message: string;
}

export interface AIProvider {
  readonly name: string;
  readonly model: string;
  isConfigured(): boolean;
  generateStructured<T>(params: {
    systemPrompt: string;
    userPrompt: string;
    schema: z.ZodType<T, z.ZodTypeDef, unknown>;
    temperature?: number;
  }): Promise<T>;
}
