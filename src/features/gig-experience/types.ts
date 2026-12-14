import type { GearModifierEffects } from "@/utils/gearModifiers";

export type ReportMetricStatus = "available" | "processing" | "legacy_missing" | "not_applicable";

export type ReportMetric<T> =
  | { status: "available"; value: T; source?: "authoritative" | "legacy" | "derived" }
  | { status: "processing"; reason: string }
  | { status: "legacy_missing"; reason: string }
  | { status: "not_applicable"; reason: string };

export interface GigExperienceGigDTO {
  id: string;
  bandId: string | null;
  status: string;
  scheduledDate: string;
  startedAt: string | null;
  completedAt: string | null;
  ticketPrice: ReportMetric<number>;
  venue: {
    id: string | null;
    name: string;
    location: string | null;
    capacity: number;
    type?: string | null;
    /** Explicit presentation classification; never overloaded into the city/location field. */
    environment?: string | null;
    /** Existing city metadata used only to select a stable visual environment. */
    city?: {
      id: string;
      name: string | null;
      country: string | null;
      region: string | null;
      climateType: string | null;
      isCoastal: boolean | null;
      timezone: string | null;
    } | null;
  };
}

export interface GigExperienceHeadlineDTO {
  overallRating: ReportMetric<number>;
  performanceGrade: ReportMetric<string>;
  verdict: string;
  attendance: ReportMetric<number>;
  capacity: ReportMetric<number>;
  netProfit: ReportMetric<number>;
  fameGained: ReportMetric<number>;
  fansGained: ReportMetric<number>;
  bestSongTitle: ReportMetric<string>;
}

export interface GigExperienceSongAudioDTO { available: boolean; sourceType: "generated_full" | "preview" | "fixture" | "none"; url: string | null; durationSeconds: number | null; generationStatus: string | null; permissionState: "allowed" | "denied" | "public" | "admin_demo"; reasonUnavailable?: string }

export interface GigExperienceSongDTO {
  id: string;
  songId: string | null;
  genre?: string | null;
  /** Additive compatibility fields for non-song entries in the saved setlist. */
  itemType?: "song" | "performance_item";
  performanceItemId?: string | null;
  performanceItemCategory?: string | null;
  performanceItemRequiredSkill?: string | null;
  position: number;
  title: string;
  performanceScore: ReportMetric<number>;
  crowdResponse: ReportMetric<string>;
  audio?: GigExperienceSongAudioDTO;
  contributions: {
    songQuality: ReportMetric<number>;
    rehearsal: ReportMetric<number>;
    chemistry: ReportMetric<number>;
    equipment: ReportMetric<number>;
    crew: ReportMetric<number>;
    memberSkill: ReportMetric<number>;
  };
}

export interface GigExperiencePerformerDTO {
  id: string;
  profileId: string;
  displayName: string;
  roleOrInstrument: string | null;
  lineupStatus: string;
}

export interface GigExperienceFinancesDTO {
  ticketRevenue: ReportMetric<number>;
  merchRevenue: ReportMetric<number>;
  totalRevenue: ReportMetric<number>;
  crewCosts: ReportMetric<number>;
  equipmentWearCost: ReportMetric<number>;
  venueCost: ReportMetric<number>;
  totalCosts: ReportMetric<number>;
  netProfit: ReportMetric<number>;
  cityIncomeTax?: ReportMetric<number>;
  labelCut?: ReportMetric<number>;
  bandPayout?: ReportMetric<number>;
  merchItemsSold: ReportMetric<number>;
}

export interface GigExperienceProgressionDTO {
  fameGained: ReportMetric<number>;
  chemistryChange: ReportMetric<number>;
  totalXpAwarded: ReportMetric<number>;
  fansGained: ReportMetric<number>;
  fanConversions: ReportMetric<number>;
}

export interface GigConsequenceDTO {
  key: string;
  category: string;
  targetType: string;
  targetId?: string | null;
  previousValue?: number | null;
  deltaValue?: number | null;
  newValue?: number | null;
  status: "positive" | "neutral" | "negative";
  explanation: string;
  sourceFactors: string[];
}

export interface GigPostConsequencesDTO {
  processingStatus: "pending" | "processing" | "completed" | "partially_failed" | "retry_required" | "skipped" | "legacy_missing";
  processingVersion: string | null;
  processedAt: string | null;
  liveReputationDelta: ReportMetric<number>;
  fanDelta: ReportMetric<number>;
  followerDelta: ReportMetric<number>;
  bookingDemandDelta: ReportMetric<number>;
  mediaCoverage: ReportMetric<string>;
  timeline: string[];
  nextActions: Array<{ key: string; label: string; href: string; priority: "low" | "medium" | "high" }>;
  consequences: GigConsequenceDTO[];
}

export interface GigExperienceAnalysisDTO {
  equipmentQuality: ReportMetric<number>;
  crewSkill: ReportMetric<number>;
  bandChemistry: ReportMetric<number>;
  memberSkills: ReportMetric<number>;
  crowdEnergyPeak: ReportMetric<number>;
  stageBehaviorUsed: ReportMetric<string>;
  gearEffects: GearModifierEffects | null;
  warnings: string[];
}

export interface GigExperienceDTO {
  schemaVersion: 1;
  gig: GigExperienceGigDTO;
  headline: GigExperienceHeadlineDTO;
  songs: GigExperienceSongDTO[];
  performers: GigExperiencePerformerDTO[];
  finances: GigExperienceFinancesDTO;
  progression: GigExperienceProgressionDTO;
  analysis: GigExperienceAnalysisDTO;
  postConsequences: GigPostConsequencesDTO;
  lessons: { worked: string[]; heldBack: string[]; recommendations: string[] };
  viewer: { ready: boolean; outcomeId: string | null; resultReadyAt: string | null; replayAvailable: boolean; replay?: { viewerVersion: number | null; durationMs: number | null; generationStatus: string | null } };
}

export interface GigExperienceValidationError { field: string; message: string }
