export interface RankingInput {
  relevanceScore: number;
  businessImpactScore: number;
  urgencyScore: number;
  sourceReliabilityScore: number;
  evidenceStrengthScore: number;
  noveltyScore: number;
  eventDate?: string;
  discoveredAt?: Date;
  verificationStatus: string;
}

export interface RankingOutput {
  relevanceScore: number;
  businessImpactScore: number;
  urgencyScore: number;
  sourceReliabilityScore: number;
  evidenceStrengthScore: number;
  recencyScore: number;
  noveltyScore: number;
  compositeImportanceScore: number;
  summaryNote: string;
}

function clamp(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function computeRecencyScore(eventDate?: string, discoveredAt?: Date): number {
  const refDate = (() => {
    if (eventDate) {
      const parsed = Date.parse(eventDate);
      if (!Number.isNaN(parsed)) return new Date(parsed);
    }
    return discoveredAt ?? new Date();
  })();

  const ageDays = Math.max(0, (Date.now() - refDate.getTime()) / (1000 * 60 * 60 * 24));
  if (ageDays <= 2) return 100;
  if (ageDays <= 7) return 90;
  if (ageDays <= 14) return 78;
  if (ageDays <= 30) return 62;
  if (ageDays <= 90) return 42;
  return 25;
}

/**
 * Computes separate reliability, evidence strength, strategic relevance,
 * and composite importance score per Assignment Section 8.
 */
export function computeSignalRanking(input: RankingInput): RankingOutput {
  const relevance = clamp(input.relevanceScore);
  const impact = clamp(input.businessImpactScore);
  const urgency = clamp(input.urgencyScore);
  const reliability = clamp(input.sourceReliabilityScore);
  const evidence = clamp(input.evidenceStrengthScore);
  const novelty = clamp(input.noveltyScore);
  const recency = computeRecencyScore(input.eventDate, input.discoveredAt);

  // Verification affects evidence strength cap so unverified claims never masquerade as proven facts
  const verificationCap =
    input.verificationStatus === "verified_fact"
      ? 100
      : input.verificationStatus === "corroborated"
      ? 92
      : input.verificationStatus === "internal_record"
      ? 88
      : 58;
  const cappedEvidence = Math.min(evidence, verificationCap);

  const composite =
    relevance * 0.26 +
    impact * 0.24 +
    urgency * 0.16 +
    reliability * 0.12 +
    cappedEvidence * 0.1 +
    recency * 0.06 +
    novelty * 0.06;

  const compositeRounded = Math.round(composite * 10) / 10;

  return {
    relevanceScore: relevance,
    businessImpactScore: impact,
    urgencyScore: urgency,
    sourceReliabilityScore: reliability,
    evidenceStrengthScore: cappedEvidence,
    recencyScore: recency,
    noveltyScore: novelty,
    compositeImportanceScore: compositeRounded,
    summaryNote: `Strategic Relevance ${relevance}/100 | Source Reliability ${reliability}/100 | Evidence Strength ${cappedEvidence}/100 (${input.verificationStatus}) | Recency ${recency}/100`,
  };
}
