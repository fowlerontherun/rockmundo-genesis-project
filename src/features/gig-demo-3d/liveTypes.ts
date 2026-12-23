import type { StageTurn } from './stageLocomotion';
import type { InstrumentId, VocalRole } from './instrumentCatalog';
import type { PlayerAppearance } from '@/features/player-model/appearance';
import type { ResolvedEquippedClothing } from '@/features/clothing-preview/equippedClothing';
import type { ResolvedTattooVisual } from '@/features/player-model/tattoos';
import type { ResolvedMerchWearable } from '@/features/player-model/merchWearables';
import type { ResolvedInstrumentSkinVisual } from '@/features/instrument-skins/instrumentSkin';
import type { LuthieryInstrumentVisual } from '@/features/luthiery/luthieryInstrument';
import type { FestivalSeasonalAtmosphere } from '@/features/festival-company/domain/festivalSeasonalAtmosphere';

export type StageRole = 'vocals' | 'guitar' | 'bass' | 'drums' | 'keyboard' | 'dj' | 'strings' | 'brass' | 'woodwind' | 'percussion' | 'other' | 'fan';
export interface ConcertPerformer {
  id: string;
  displayName: string;
  role: StageRole;
  instrument?: InstrumentId | null;
  vocal?: VocalRole;
  position: [number, number, number];
  appearance: PlayerAppearance;
  richClothing?: ResolvedEquippedClothing[];
  tattoos?: ResolvedTattooVisual[];
  instrumentSkin?: ResolvedInstrumentSkinVisual | null;
  luthieryInstrument?: LuthieryInstrumentVisual | null;
  stageEquipment?: { role: 'amplifier' | 'accessory' | 'vocals_microphone'; source: string; quality: number; name?: string; brand?: string; category?: string; subcategory?: string }[];
  merchWearable?: ResolvedMerchWearable | null;
  phase: number;
}
export interface ConcertVenue {
  name: string;
  bandName: string;
  archetype: string;
  seed: number;
  type?: string | null;
  capacity?: number | null;
  id?: string | null;
  cityName?: string | null;
  country?: string | null;
  location?: string | null;
  /** TV-studio-only presentation metadata. Ignored by ordinary venues. */
  presenterKey?: string | null;
  showVariant?: string | null;
}
export type PerformanceSection = 'idle' | 'intro' | 'verse' | 'chorus' | 'breakdown' | 'solo' | 'outro' | 'release';

export interface ConcertFrame {
  genre?: string | null;
  songLightingKey?: string;
  /** Replay-derived neutral lighting bridge between consecutive songs. */
  songLightingBridge?: number;
  ensembleAccentSeconds?: number;
  finaleProgress?: number;
  positionMs: number;
  section: PerformanceSection;
  sectionProgress: number;
  energy: number;
  crowd: number;
  occupancy?: number;
  crowdReaction: string;
  crowdCueProgress?: number;
  attendanceMotion?: 'arriving' | 'leaving';
  crowdPreviousReaction?: string;
  crowdReactionElapsed?: number;
  rhythmSeconds?: number;
  performing: boolean;
  look: 'electric' | 'amber' | 'encore';
  lightLevel: number;
  houseLight?: number;
  curtainOpening?: number;
  entranceFocusId?: string;
  focusId: string | null;
  effect: { type: string; intensity: number; progress: number } | null;
  performers: { id: string; position: [number, number, number]; visible: boolean; walking: boolean; walkProgress?: number; travelDirection?: [number, number]; travelYaw?: number; turn?: StageTurn; exchanging?: boolean; travelSpeed?: number; travelDistance?: number; partnerId?: string; partnerBlend?: number; action: string | null; actionProgress: number }[];
}
export interface MerchCrowdSignal { designId: string; fameScore: number; merchPopularityScore: number; onSale: boolean; }
export interface ConcertOptions {
  /** Stable wardrobe theme for the entire gig, not the current song. */
  crowdGenre?: string | null;
  performers: ConcertPerformer[];
  venue: ConcertVenue;
  /** When true, the replay clock is the only source of scene time. */
  externalClock: boolean;
  /** Local daytime presentation for a verified outdoor stage view. */
  outdoorDaylight?: boolean;
  /** Festival-only cosmetic scenery; never affects scoring, scheduling or settlement. */
  outdoorAtmosphere?: FestivalSeasonalAtmosphere;
  /** Single-performer nightclub DJ presentation; never enables scoring. */
  djClub?: boolean;
  /** Optional broadcast presentation metadata; ignored by normal gig scenes. */
  television?: {
    presenterKey?: string | null;
    showVariant?: string | null;
    stageKey?: 'main_stage' | 'stage_b' | 'rock_stage' | 'studio_floor';
    monitorMode?: 'presenter' | 'chart' | 'performance' | 'audience';
    monitorPrimary?: string | null;
    monitorSecondary?: string | null;
  };
  /** Optional crowd merch signal; drives how many audience members wear band merch. */
  merchCrowdSignal?: MerchCrowdSignal | null;
}
