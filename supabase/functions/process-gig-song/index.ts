import { gigPositionIsDue } from "../_shared/gig-execution-timing.ts";
import { authorizeGigRequest } from "../_shared/authorize-gig-request.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { resolveGigStageEquipment } from "../_shared/live-setup.ts";
import { scoreAssignedShowCrew } from "../_shared/crew-score.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// ── Role → skill slug mapping (mirrors client-side skillGearPerformance.ts) ──
const ROLE_SKILL_MAP: Record<string, string[]> = {
  "Lead Guitar": [
    "instruments_basic_electric_guitar", "instruments_professional_electric_guitar",
    "instruments_mastery_electric_guitar", "instruments_basic_acoustic_guitar",
    "instruments_professional_acoustic_guitar"
  ],
  "Rhythm Guitar": [
    "instruments_basic_acoustic_guitar", "instruments_professional_acoustic_guitar",
    "instruments_basic_electric_guitar", "instruments_professional_electric_guitar"
  ],
  "Electric Guitar": [
    "instruments_basic_electric_guitar", "instruments_professional_electric_guitar",
    "instruments_mastery_electric_guitar"
  ],
  "Acoustic Guitar": [
    "instruments_basic_acoustic_guitar", "instruments_professional_acoustic_guitar",
    "instruments_mastery_acoustic_guitar"
  ],
  "Classical Guitar": [
    "instruments_basic_classical_guitar", "instruments_professional_classical_guitar",
    "instruments_mastery_classical_guitar"
  ],
  "Bass Guitar": [
    "instruments_basic_bass_guitar", "instruments_professional_bass_guitar",
    "instruments_mastery_bass_guitar"
  ],
  "Bass": [
    "instruments_basic_bass_guitar", "instruments_professional_bass_guitar",
    "instruments_mastery_bass_guitar", "instruments_basic_upright_bass",
    "instruments_professional_upright_bass"
  ],
  "Drums": [
    "instruments_basic_rock_drums", "instruments_professional_rock_drums",
    "instruments_mastery_rock_drums", "instruments_basic_jazz_drums",
    "instruments_professional_jazz_drums"
  ],
  "Vocals": [
    "instruments_basic_vocal_performance", "instruments_professional_vocal_performance",
    "instruments_mastery_vocal_performance"
  ],
  "Lead Vocals": [
    "instruments_basic_vocal_performance", "instruments_professional_vocal_performance",
    "instruments_mastery_vocal_performance"
  ],
  "Keys": [
    "instruments_basic_classical_piano", "instruments_professional_classical_piano",
    "instruments_basic_jazz_piano", "instruments_professional_jazz_piano",
    "instruments_basic_rhodes", "instruments_professional_rhodes"
  ],
  "Keyboard": [
    "instruments_basic_classical_piano", "instruments_professional_classical_piano",
    "instruments_basic_analog_synth", "instruments_professional_analog_synth"
  ],
  "Synth": [
    "instruments_basic_analog_synth", "instruments_professional_analog_synth",
    "instruments_mastery_analog_synth", "instruments_basic_digital_synth",
    "instruments_professional_digital_synth"
  ],
  "DJ": [
    "instruments_basic_turntablism", "instruments_professional_turntablism",
    "instruments_mastery_turntablism", "instruments_basic_push_launchpad",
    "instruments_professional_push_launchpad"
  ],
  "Saxophone": [
    "instruments_basic_alto_sax", "instruments_professional_alto_sax",
    "instruments_basic_tenor_sax", "instruments_professional_tenor_sax"
  ],
  "Trumpet": [
    "instruments_basic_trumpet", "instruments_professional_trumpet",
    "instruments_mastery_trumpet"
  ],
  "Trombone": [
    "instruments_basic_trombone", "instruments_professional_trombone",
    "instruments_mastery_trombone"
  ],
  "Violin": [
    "instruments_basic_violin", "instruments_professional_violin",
    "instruments_mastery_violin"
  ],
  "Cello": [
    "instruments_basic_cello", "instruments_professional_cello",
    "instruments_mastery_cello"
  ],
  "Percussion": [
    "instruments_basic_latin_percussion", "instruments_professional_latin_percussion",
    "instruments_basic_cajon", "instruments_professional_cajon"
  ]
};

// Rarity → gear bonus multiplier
const RARITY_BONUSES: Record<string, number> = {
  common: 0.05, uncommon: 0.10, rare: 0.18, epic: 0.25, legendary: 0.35
};

const LUTHIERY_PERFORMANCE_KEYS = [
  "luthiery_tone",
  "luthiery_sustain",
  "luthiery_stability",
  "luthiery_output",
  "luthiery_stage_presence",
] as const;

function getLuthieryPerformanceBonusFraction(boosts: Record<string, unknown> | null | undefined): number {
  if (!boosts) return 0;
  const values = LUTHIERY_PERFORMANCE_KEYS
    .map((key) => Number(boosts[key]))
    .filter((value) => Number.isFinite(value))
    .map((value) => Math.max(0, Math.min(100, value)));
  if (!values.length) return 0;
  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  return Math.min(0.08, Math.max(0, Math.round(average / 12.5) / 100));
}

// Only production-facing staff contribute to the song-performance crew score.
// Touring, security, merchandise and wardrobe roles have their own gameplay domains.
// ── Tiered bonus (matches client-side tieredSkillBonus.ts) ──
function getTieredBonusPercent(level: number): number {
  if (level <= 0) return 0;
  if (level >= 20) return 28;
  // Quadratic curve: grows slowly at first, faster at higher levels
  return (level / 20) * (level / 20) * 28;
}

function getSkillLevelFromProgress(
  progress: Array<{ skill_slug: string; current_level: number | null }>,
  skillSlugs: string[]
): number {
  let maxLevel = 0;
  let totalLevel = 0;
  let count = 0;
  for (const slug of skillSlugs) {
    const entry = progress.find(p => p.skill_slug === slug);
    if (entry?.current_level != null) {
      const level = Math.min(100, Math.max(0, entry.current_level));
      maxLevel = Math.max(maxLevel, level);
      totalLevel += level;
      count++;
    }
  }
  if (count === 0) return 0;
  const avgLevel = totalLevel / count;
  const blendedLevel = Math.round(maxLevel * 0.6 + avgLevel * 0.4);
  const tieredPercent = getTieredBonusPercent(blendedLevel);
  return Math.min(100, Math.round((tieredPercent / 28) * 100));
}

const normalizeEquipmentKey = (value: string | null | undefined) =>
  (value ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

const MICROPHONE_SUBCATEGORIES = new Set([
  'microphone', 'dynamic_mic', 'condenser_mic', 'condenser',
  'ribbon_mic', 'tube_mic', 'wireless_mic',
]);
const GUITAR_EFFECT_SUBCATEGORIES = new Set([
  'overdrive', 'distortion', 'fuzz', 'delay', 'reverb', 'chorus',
  'flanger', 'phaser', 'tremolo', 'vibe', 'compressor', 'noise_gate',
  'tuner', 'wah', 'volume', 'pitch', 'octave', 'modulation', 'multi',
]);

function canonicalEquipmentType(category: string | null | undefined, subcategory: string | null | undefined): string | null {
  const cat = normalizeEquipmentKey(category);
  const sub = normalizeEquipmentKey(subcategory);
  if (!cat && !sub) return null;

  if (cat === 'instrument') {
    if (['guitar', 'electric', 'electric_guitar', 'lead_guitar'].includes(sub)) return 'electric_guitar';
    if (['acoustic', 'acoustic_guitar', '12_string_guitar', 'dobro', 'resonator'].includes(sub)) return 'acoustic_guitar';
    if (['classical', 'classical_guitar', 'nylon_string_guitar'].includes(sub)) return 'classical_guitar';
    if (['bass', 'bass_guitar', 'upright_bass'].includes(sub)) return sub === 'upright_bass' ? 'upright_bass' : 'bass_guitar';
    if (['drums', 'drum_kit', 'kit'].includes(sub)) return 'drums';
    if (sub === 'electronic_drums') return 'electronic_drums';
    if (sub === 'cymbals') return 'cymbals';
    if (['keyboard', 'piano', 'classical_piano', 'jazz_piano', 'rhodes', 'wurlitzer'].includes(sub)) return 'keyboard';
    if (['synth', 'synthesizer', 'analog_synth', 'digital_synth', 'eurorack'].includes(sub)) return 'synthesizer';
    if (sub === 'midi_controller') return 'midi_controller';
    return sub || null;
  }

  if (cat === 'guitar') {
    if (['acoustic', 'acoustic_guitar', '12_string_guitar'].includes(sub)) return 'acoustic_guitar';
    if (['classical', 'classical_guitar', 'nylon_string_guitar'].includes(sub)) return 'classical_guitar';
    if (['bass', 'bass_guitar', 'upright_bass'].includes(sub)) return sub === 'upright_bass' ? 'upright_bass' : 'bass_guitar';
    return 'electric_guitar';
  }
  if (cat === 'bass') return sub === 'upright_bass' ? 'upright_bass' : 'bass_guitar';
  if (cat === 'drums') return sub === 'electronic_drums' ? 'electronic_drums' : sub === 'cymbals' ? 'cymbals' : 'drums';
  if (cat === 'microphone' || cat === 'vocal') return 'microphone';
  if (cat === 'keyboard' || cat === 'piano') return 'keyboard';
  if (cat === 'synth' || cat === 'synthesizer') return 'synthesizer';

  if (cat === 'recording') {
    if (MICROPHONE_SUBCATEGORIES.has(sub)) return 'microphone';
    if (['audio_interface', 'interface'].includes(sub)) return 'audio_interface';
    return sub || 'recording';
  }
  if (cat === 'amplifier') {
    if (sub === 'bass_amp') return 'bass_amp';
    if (['guitar_amp', 'tube_combo', 'tube_head', 'modeler'].includes(sub)) return 'guitar_amp';
    return sub || 'amplifier';
  }
  if (cat === 'effects') return GUITAR_EFFECT_SUBCATEGORIES.has(sub) ? 'guitar_effect' : sub || 'effects';
  if (cat === 'stage') {
    if (sub === 'wireless_mic') return 'microphone';
    if (sub === 'wireless_guitar') return 'wireless_guitar';
    return sub || 'stage';
  }
  return sub || cat || null;
}

const ROLE_GEAR_TYPES: Record<string, string[]> = {
  'Lead Guitar': ['electric_guitar', 'guitar_amp', 'guitar_effect', 'wireless_guitar'],
  'Rhythm Guitar': ['electric_guitar', 'acoustic_guitar', 'classical_guitar', 'guitar_amp', 'guitar_effect', 'wireless_guitar'],
  'Acoustic Guitar': ['acoustic_guitar'],
  'Classical Guitar': ['classical_guitar'],
  'Electric Guitar': ['electric_guitar', 'guitar_amp', 'guitar_effect', 'wireless_guitar'],
  'Bass': ['bass_guitar', 'upright_bass', 'bass_amp', 'wireless_guitar'],
  'Drums': ['drums', 'electronic_drums', 'cymbals'],
  'Vocals': ['microphone'],
  'Lead Vocals': ['microphone'],
  'Keys': ['keyboard', 'midi_controller'],
  'Keyboard': ['keyboard', 'synthesizer', 'midi_controller'],
  'Synth': ['synthesizer', 'keyboard', 'midi_controller'],
  'DJ': ['dj', 'controller', 'turntablism', 'mpc'],
  'Saxophone': ['wind', 'saxophone', 'alto_sax', 'tenor_sax', 'soprano_sax', 'bari_sax'],
  'Trumpet': ['brass', 'trumpet'],
  'Trombone': ['brass', 'trombone'],
  'Violin': ['strings', 'violin'],
  'Cello': ['strings', 'cello'],
  'Percussion': ['percussion', 'latin_percussion', 'african_drums', 'cajon', 'tabla'],
};

const SPECIALIST_INSTRUMENT_ROLE_TYPES: Readonly<Record<string, string>> = {
  "acoustic guitar": "acoustic_guitar",
  "classical guitar": "classical_guitar",
  "electric guitar": "electric_guitar",
  "bass guitar": "bass_guitar",
  "upright bass": "upright_bass",
  "violin": "violin",
  "viola": "viola",
  "cello": "cello",
  "banjo": "banjo",
  "mandolin": "mandolin",
  "ukulele": "ukulele",
  "harp": "harp",
  "12-string guitar": "12_string_guitar",
  "pedal steel guitar": "pedal_steel",
  "lap steel guitar": "lap_steel",
  "dobro/resonator": "dobro",
  "classical piano": "classical_piano",
  "jazz piano": "jazz_piano",
  "hammond organ": "hammond_organ",
  "pipe organ": "pipe_organ",
  "rhodes piano": "rhodes",
  "wurlitzer": "wurlitzer",
  "accordion": "accordion",
  "harpsichord": "harpsichord",
  "clavinet": "clavinet",
  "mellotron": "mellotron",
  "celesta": "celesta",
  "rock drums": "rock_drums",
  "jazz drums": "jazz_drums",
  "latin percussion": "latin_percussion",
  "african drumming": "african_drums",
  "tabla": "tabla",
  "marimba": "marimba",
  "vibraphone": "vibraphone",
  "timpani": "timpani",
  "snare drum": "snare",
  "steelpan": "steelpan",
  "taiko": "taiko",
  "cajon": "cajon",
  "xylophone": "xylophone",
  "glockenspiel": "glockenspiel",
  "frame drum": "frame_drum",
  "flute": "flute",
  "clarinet": "clarinet",
  "oboe": "oboe",
  "bassoon": "bassoon",
  "alto saxophone": "alto_sax",
  "tenor saxophone": "tenor_sax",
  "soprano saxophone": "soprano_sax",
  "baritone saxophone": "bari_sax",
  "recorder": "recorder",
  "harmonica": "harmonica",
  "pan flute": "pan_flute",
  "bagpipes": "bagpipes",
  "didgeridoo": "didgeridoo",
  "piccolo": "piccolo",
  "trumpet": "trumpet",
  "trombone": "trombone",
  "french horn": "french_horn",
  "tuba": "tuba",
  "euphonium": "euphonium",
  "flugelhorn": "flugelhorn",
  "cornet": "cornet",
  "sousaphone": "sousaphone",
  "turntablism": "turntablism",
  "push/launchpad": "push_launchpad",
  "eurorack modular": "eurorack",
  "theremin": "theremin",
  "ewi": "ewi",
  "keytar": "keytar",
  "mpc/maschine": "mpc",
  "loop station": "loop_station",
  "analog synthesizer": "analog_synth",
  "digital synthesizer": "digital_synth",
  "electronic drums": "electronic_drums",
  "vocoder": "vocoder",
  "sitar": "sitar",
  "oud": "oud",
  "kora": "kora",
  "erhu": "erhu",
  "shamisen": "shamisen",
  "bouzouki": "bouzouki",
  "balalaika": "balalaika",
  "charango": "charango",
  "kalimba/mbira": "kalimba",
  "gamelan": "gamelan",
  "uilleann pipes": "uilleann",
  "guzheng": "guzheng",
  "biwa": "biwa",
  "tin whistle": "tin_whistle",
  "concertina": "concertina",
};

// Mirrors the exact instrument compatibility logic in src/utils/personalGear.ts.
// Includes legacy generic instrument types and shared physical drum accessories.
const SPECIALIST_LEGACY_INSTRUMENT_ALIASES: Readonly<Record<string, readonly string[]>> = {
  'electric_guitar': ['guitar', 'electric', 'lead_guitar'],
  'acoustic_guitar': ['acoustic'],
  'classical_guitar': ['classical', 'nylon_string_guitar'],
  'bass_guitar': ['bass'],
  'rock_drums': ['drums', 'drum_kit', 'kit', 'cymbals'],
  'jazz_drums': ['cymbals'],
  'classical_piano': ['keyboard', 'piano'],
  'analog_synth': ['synth', 'synthesizer'],
};

const VOCAL_PERFORMANCE_ROLES = new Set([
  'vocal & performance skills', 'rapping', 'freestyle', 'battle rap',
  'flow & cadence', 'rap songwriting', 'ad-libs & vocal fx',
]);

function resolveRoleKey(role: string): string | null {
  if (ROLE_GEAR_TYPES[role]) return role;
  const normalized = role.trim().toLowerCase();
  const aliases: Array<[RegExp, string]> = [
    [/\blead guitar\b/, 'Lead Guitar'], [/\brhythm guitar\b/, 'Rhythm Guitar'],
    [/\bacoustic guitar\b/, 'Acoustic Guitar'], [/\bclassical guitar\b/, 'Classical Guitar'],
    [/\belectric guitar\b/, 'Electric Guitar'], [/\bbass( guitar|ist)?\b/, 'Bass'],
    [/\b(drums?|drummer)\b/, 'Drums'], [/\b(lead vocals?|lead singer|frontperson)\b/, 'Lead Vocals'],
    [/\b(vocals?|vocalist|singer)\b/, 'Vocals'], [/\b(synth|synthesizer)\b/, 'Synth'],
    [/\b(keyboard|keyboardist)\b/, 'Keyboard'], [/\b(keys|piano|pianist)\b/, 'Keys'],
    [/\b(dj|turntablist)\b/, 'DJ'], [/\b(sax|saxophone)\b/, 'Saxophone'],
    [/\btrumpet\b/, 'Trumpet'], [/\btrombone\b/, 'Trombone'], [/\bviolin\b/, 'Violin'],
    [/\bcello\b/, 'Cello'], [/\bpercussion\b/, 'Percussion'],
  ];
  return aliases.find(([pattern]) => pattern.test(normalized))?.[1] ?? null;
}

function doesCategoryMatchRole(category: string, subcategory: string | null, role: string): boolean {
  const equipmentType = canonicalEquipmentType(category, subcategory);
  if (!equipmentType) return false;
  const normalizedRole = role.trim().toLowerCase();
  if (VOCAL_PERFORMANCE_ROLES.has(normalizedRole)) return equipmentType === 'microphone';
  const specialistId = SPECIALIST_INSTRUMENT_ROLE_TYPES[normalizedRole]
    ?? (normalizedRole === 'dj scratching' ? 'turntablism' : null);
  // Match modern specialist instruments by exact identity before resolving
  // broad legacy role aliases; keep explicit historical generic subcategories.
  if (specialistId && normalizeEquipmentKey(category) === 'instrument') {
    const itemId = normalizeEquipmentKey(subcategory);
    return itemId === specialistId
      || (SPECIALIST_LEGACY_INSTRUMENT_ALIASES[specialistId]?.includes(itemId) ?? false);
  }
  const roleKey = resolveRoleKey(role);
  return !!roleKey && (ROLE_GEAR_TYPES[roleKey]?.includes(equipmentType) ?? false);
}

// ── Stage Behavior Modifiers (mirrored from client stageBehaviors.ts) ──

const BEHAVIOR_MODIFIERS: Record<string, { baseBonus: number; varianceMult: number; chemMult: number; crowdMult: number }> = {
  standard:    { baseBonus: 0,   varianceMult: 0.9,  chemMult: 1.0,  crowdMult: 1.0  },
  aggressive:  { baseBonus: 8,   varianceMult: 1.3,  chemMult: 0.9,  crowdMult: 1.25 },
  confident:   { baseBonus: 5,   varianceMult: 1.0,  chemMult: 0.95, crowdMult: 1.0  },
  arrogant:    { baseBonus: 3,   varianceMult: 1.0,  chemMult: 0.8,  crowdMult: 0.95 },
  friendly:    { baseBonus: 0,   varianceMult: 0.85, chemMult: 1.2,  crowdMult: 1.1  },
  nervous:     { baseBonus: -8,  varianceMult: 1.4,  chemMult: 1.0,  crowdMult: 0.9  },
  legendary:   { baseBonus: 12,  varianceMult: 1.2,  chemMult: 0.85, crowdMult: 1.2  },
  enigmatic:   { baseBonus: 0,   varianceMult: 0.7,  chemMult: 1.0,  crowdMult: 0.85 },
  chaotic:     { baseBonus: 15,  varianceMult: 1.6,  chemMult: 0.75, crowdMult: 1.3  },
  virtuoso:    { baseBonus: 10,  varianceMult: 0.75, chemMult: 1.15, crowdMult: 0.9  },
  provocateur: { baseBonus: 0,   varianceMult: 1.25, chemMult: 0.7,  crowdMult: 1.25 },
  zen:         { baseBonus: 0,   varianceMult: 0.6,  chemMult: 1.25, crowdMult: 0.85 },
};

function getBehaviorMods(key: string) {
  return BEHAVIOR_MODIFIERS[key] || BEHAVIOR_MODIFIERS.standard;
}

// ── Interfaces ──

interface PerformanceFactors {
  seed?: string;
  songQuality: number;
  rehearsalLevel: number;
  bandChemistry: number;
  equipmentQuality: number;
  crewSkillLevel: number;
  memberSkillAverage: number;
  stageSkillAverage: number;
  venueCapacityUsed: number;
  stageBehavior?: string;
}

interface PerformanceItemFactors {
  crowdAppeal: number;
  skillMatch: number;
  bandChemistry: number;
  energyCost: number;
  memberSkillAverage: number;
}

// ── Performance calculators ──

function seededUnit(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

function calculateSongPerformance(factors: PerformanceFactors) {
  const bMods = getBehaviorMods(factors.stageBehavior || 'standard');

  const normalizedSongQuality = Math.min(100, (factors.songQuality / 1000) * 100);
  const normalizedMemberSkills = Math.min(100, (factors.memberSkillAverage / 150) * 100);
  const normalizedStageSkills = Math.min(100, Math.max(0, factors.stageSkillAverage || 0));

  const clamp = (v: number) => Math.min(100, Math.max(0, v || 0));

  const WEIGHTS = {
    songQuality: 0.25, rehearsal: 0.20, chemistry: 0.15,
    equipment: 0.12, crew: 0.08, memberSkills: 0.10, stageSkills: 0.10
  };

  const songQualityContrib = normalizedSongQuality * WEIGHTS.songQuality;
  const rehearsalContrib = clamp(factors.rehearsalLevel) * WEIGHTS.rehearsal;
  const chemistryContrib = clamp(factors.bandChemistry * bMods.chemMult) * WEIGHTS.chemistry;
  const equipmentContrib = clamp(factors.equipmentQuality) * WEIGHTS.equipment;
  const crewContrib = clamp(factors.crewSkillLevel) * WEIGHTS.crew;
  const memberSkillsContrib = normalizedMemberSkills * WEIGHTS.memberSkills;
  const stageSkillsContrib = normalizedStageSkills * WEIGHTS.stageSkills;

  const baseScore =
    songQualityContrib + rehearsalContrib + chemistryContrib +
    equipmentContrib + crewContrib + memberSkillsContrib + stageSkillsContrib +
    bMods.baseBonus;

  let capacityMultiplier = 1.0;
  const cap = factors.venueCapacityUsed;
  if (cap >= 95) capacityMultiplier = 1.15;
  else if (cap >= 80) capacityMultiplier = 1.08;
  else if (cap >= 60) capacityMultiplier = 1.0;
  else if (cap >= 40) capacityMultiplier = 0.95;
  else capacityMultiplier = 0.85;

  const baseRoll = seededUnit(factors.seed || `${factors.songQuality}:${factors.rehearsalLevel}:${factors.memberSkillAverage}`);
  const variance = 0.96 + (baseRoll - 0.5) * (0.08 * bMods.varianceMult);

  // Random event chance (matching client-side)
  let eventMultiplier = 1.0;
  const eventRoll = seededUnit(`${factors.seed || "gig"}:event`);
  const eventMagnitude = seededUnit(`${factors.seed || "gig"}:event:magnitude`);
  if (eventRoll < 0.05) eventMultiplier = 1.06 + eventMagnitude * 0.04;
  else if (eventRoll < 0.09) eventMultiplier = 0.92 + eventMagnitude * 0.04;
  else if (eventRoll < 0.14) eventMultiplier = 1.03 + eventMagnitude * 0.03;

  // Quality difficulty curve (matching client-side)
  const qualityDifficulty = 0.75 + (normalizedSongQuality / 100) * 0.25;

  // Convert to 25-star scale
  const finalScore = (baseScore / 100) * 25 * capacityMultiplier * variance * qualityDifficulty * eventMultiplier;
  const score = Number(Math.max(0, Math.min(25, finalScore)).toFixed(2));

  // Apply crowd engagement multiplier from behavior to thresholds
  const crowdMult = bMods.crowdMult;
  let crowdResponse = 'mixed';
  if (score >= 22 / crowdMult) crowdResponse = 'ecstatic';
  else if (score >= 18 / crowdMult) crowdResponse = 'enthusiastic';
  else if (score >= 14 / crowdMult) crowdResponse = 'engaged';
  else if (score >= 10 / crowdMult) crowdResponse = 'mixed';
  else crowdResponse = 'disappointed';

  const breakdown = {
    songQuality: Number(((songQualityContrib / 100) * 25).toFixed(2)),
    rehearsal: Number(((rehearsalContrib / 100) * 25).toFixed(2)),
    chemistry: Number(((chemistryContrib / 100) * 25).toFixed(2)),
    equipment: Number(((equipmentContrib / 100) * 25).toFixed(2)),
    crew: Number(((crewContrib / 100) * 25).toFixed(2)),
    memberSkills: Number(((memberSkillsContrib / 100) * 25).toFixed(2)),
    stageSkills: Number(((stageSkillsContrib / 100) * 25).toFixed(2))
  };

  return { score, crowdResponse, breakdown };
}

function calculatePerformanceItemScore(factors: PerformanceItemFactors) {
  const clamp = (v: number) => Math.min(100, Math.max(0, v || 50));
  const weights = { crowdAppeal: 0.35, skillMatch: 0.25, chemistry: 0.20, memberSkills: 0.20 };
  const score = Number((
    (clamp(factors.crowdAppeal) / 100) * 25 * weights.crowdAppeal +
    (clamp(factors.skillMatch) / 100) * 25 * weights.skillMatch +
    (clamp(factors.bandChemistry) / 100) * 25 * weights.chemistry +
    (clamp(factors.memberSkillAverage) / 100) * 25 * weights.memberSkills
  ).toFixed(2));
  let crowdResponse = 'engaged';
  if (score >= 20) crowdResponse = 'ecstatic';
  else if (score >= 16) crowdResponse = 'enthusiastic';
  else if (score >= 12) crowdResponse = 'engaged';
  else if (score < 8) crowdResponse = 'mixed';
  return { score, crowdResponse };
}

// ── Live skill fetching helpers ──

async function fetchLiveMemberSkillAverage(
  supabaseClient: any,
  members: any[]
): Promise<number> {
  if (!members || members.length === 0) return 50;

  let totalEffective = 0;
  let counted = 0;

  for (const member of members) {
    // NPC members (no user_id) get a baseline skill level based on their tier
    if (!member.user_id) {
      const npcTier = member.touring_member_tier || 1;
      // NPC baseline: tier 1=40, tier 2=60, tier 3=80, tier 4=100
      const npcBaseline = Math.min(120, 30 + npcTier * 20);
      totalEffective += npcBaseline;
      counted++;
      console.log(`[process-gig-song] NPC member role=${member.instrument_role}: baseline=${npcBaseline} (tier ${npcTier})`);
      continue;
    }

    // Band membership is character-scoped. Prefer its profile_id so another
    // character on the same account can never contribute skills or gear here.
    let profileId = member.profile_id as string | null | undefined;
    if (!profileId) {
      const { data: profile } = await supabaseClient
        .from('profiles')
        .select('id')
        .eq('user_id', member.user_id)
        .eq('is_active', true)
        .maybeSingle();
      profileId = profile?.id ?? null;
    }

    if (!profileId) {
      console.log(`[process-gig-song] No character profile found for band member ${member.user_id}`);
      totalEffective += 50;
      counted++;
      continue;
    }

    const role = member.instrument_role || 'Vocals';
    const normalizedSkillRole = role.trim().toLowerCase();
    const specialistSkillId = SPECIALIST_INSTRUMENT_ROLE_TYPES[normalizedSkillRole]
      ?? (normalizedSkillRole === 'dj scratching' ? 'turntablism' : ({
        'vocal & performance skills': 'vocal_performance',
        'rapping': 'rapping',
        'freestyle': 'freestyle_rap',
        'battle rap': 'battle_rap',
        'flow & cadence': 'flow_and_cadence',
        'rap songwriting': 'rap_songwriting',
        'ad-libs & vocal fx': 'ad_libs_and_vocal_fx',
      } as Record<string, string>)[normalizedSkillRole]);
    const relevantSlugs = specialistSkillId
      ? ['basic', 'professional', 'mastery'].map(tier => `instruments_${tier}_${specialistSkillId}`)
      : ROLE_SKILL_MAP[role] || ROLE_SKILL_MAP[Object.keys(ROLE_SKILL_MAP).find(k =>
          normalizedSkillRole.includes(k.toLowerCase()) || k.toLowerCase().includes(normalizedSkillRole)
        ) || ''] || [];

    console.log(`[process-gig-song] Member ${member.user_id} role=${role}, slugs=${relevantSlugs.length}`);

    // Fetch skill progress
    let skillLevel = 0;
    if (relevantSlugs.length > 0) {
      const { data: skillData } = await supabaseClient
        .from('skill_progress')
        .select('skill_slug, current_level')
        .eq('profile_id', profileId)
        .in('skill_slug', relevantSlugs);

      skillLevel = getSkillLevelFromProgress(skillData || [], relevantSlugs);
      console.log(`[process-gig-song] Skill progress for role slugs: found ${skillData?.length || 0} entries, level=${skillLevel}`);
    }

    // If no role-specific skills found, try ALL instrument skills as fallback
    if (skillLevel === 0) {
      const { data: allSkills } = await supabaseClient
        .from('skill_progress')
        .select('skill_slug, current_level')
        .eq('profile_id', profileId)
        .like('skill_slug', 'instruments_%');

      if (allSkills && allSkills.length > 0) {
        skillLevel = Math.round(getSkillLevelFromProgress(allSkills, allSkills.map((s: any) => s.skill_slug)) * 0.5);
        console.log(`[process-gig-song] Fallback: using best instrument skills (${allSkills.length} entries), level=${skillLevel}`);
      }
    }

    // Factor in player attributes as a baseline
    // Query by profile_id first, fall back to user_id
    let attrs: any = null;
    const { data: attrsByProfile } = await supabaseClient
      .from('player_attributes')
      .select('musical_ability, technical_mastery, rhythm_sense')
      .eq('profile_id', profileId)
      .maybeSingle();
    
    if (attrsByProfile) {
      attrs = attrsByProfile;
    } else {
      const { data: attrsByUser } = await supabaseClient
        .from('player_attributes')
        .select('musical_ability, technical_mastery, rhythm_sense')
        .eq('user_id', member.user_id)
        .maybeSingle();
      attrs = attrsByUser;
    }

    if (attrs) {
      const rawMusical = attrs.musical_ability ?? 5;
      const rawTechnical = attrs.technical_mastery ?? 5;
      const rawRhythm = attrs.rhythm_sense ?? 5;
      
      // Normalize: attributes can be 0-1000+, map to 0-50 bonus range
      const attrAvg = rawMusical * 0.4 + rawTechnical * 0.3 + rawRhythm * 0.3;
      const normalizedAttrBonus = Math.round(Math.min(50, (Math.min(attrAvg, 1000) / 1000) * 50));
      
      // Blend: if skill tree is trained, it dominates; otherwise attributes provide a baseline
      if (skillLevel === 0) {
        skillLevel = normalizedAttrBonus;
      } else {
        skillLevel = Math.round(skillLevel * 0.7 + normalizedAttrBonus * 0.3);
      }
      console.log(`[process-gig-song] After attribute blend: skillLevel=${skillLevel}, attrs musical=${rawMusical} technical=${rawTechnical} rhythm=${rawRhythm}`);
    }

    // Fetch both equipment generations. Current store purchases live in
    // player_equipment_inventory/equipment_catalog; crafted and legacy items
    // live in player_equipment/equipment_items.
    let gearMultiplier = 1.0;
    const [legacyOwnedResult, catalogOwnedResult] = await Promise.all([
      supabaseClient
        .from('player_equipment')
        .select('equipment_id, is_equipped, equipped')
        .eq('profile_id', profileId)
        .or('is_equipped.eq.true,equipped.eq.true'),
      supabaseClient
        .from('player_equipment_inventory')
        .select('equipment_id, is_equipped')
        .eq('profile_id', profileId)
        .eq('is_equipped', true),
    ]);

    const legacyIds = (legacyOwnedResult.data || []).map((row: any) => row.equipment_id);
    const catalogIds = (catalogOwnedResult.data || []).map((row: any) => row.equipment_id);

    const [legacyItemsResult, catalogItemsResult] = await Promise.all([
      legacyIds.length
        ? supabaseClient
            .from('equipment_items')
            .select('id, name, category, subcategory, rarity, stat_boosts')
            .in('id', legacyIds)
        : Promise.resolve({ data: [], error: null }),
      catalogIds.length
        ? supabaseClient
            .from('equipment_catalog')
            .select('id, name, category, subcategory, rarity, stat_boosts')
            .in('id', catalogIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    const items = [
      ...(legacyItemsResult.data || []),
      ...(catalogItemsResult.data || []),
    ];

    if (items.length > 0) {
      let totalBonus = 0;
      for (const item of items) {
        if (doesCategoryMatchRole(item.category, item.subcategory, role)) {
          totalBonus += RARITY_BONUSES[item.rarity || 'common'] || 0.05;
          if (item.stat_boosts && typeof item.stat_boosts === 'object') {
            const boosts = item.stat_boosts as Record<string, unknown>;
            const perfBoost = Number(boosts.performance || 0);
            if (Number.isFinite(perfBoost)) totalBonus += perfBoost / 100;
            if (normalizeEquipmentKey(item.subcategory) === 'custom_luthiery') {
              totalBonus += getLuthieryPerformanceBonusFraction(boosts);
            }
          }
        }
      }
      gearMultiplier = 1 + Math.min(totalBonus, 0.5);
    }

    const effectiveLevel = Math.min(150, Math.round(skillLevel * gearMultiplier));
    console.log(`[process-gig-song] Member ${member.user_id}: final effectiveLevel=${effectiveLevel}, gearMultiplier=${gearMultiplier}`);
    totalEffective += effectiveLevel;
    counted++;
  }

  const result = counted > 0 ? Math.round(totalEffective / counted) : 50;
  console.log(`[process-gig-song] Member skill average: ${result} (${counted} members counted)`);
  return result;
}

async function fetchStageSkillAverage(
  supabaseClient: any,
  members: any[]
): Promise<number> {
  if (!members || members.length === 0) return 50;

  let totalStage = 0;
  let counted = 0;

  for (const member of members) {
    if (!member.user_id) {
      // NPC members get baseline stage skills based on tier
      const npcTier = member.touring_member_tier || 1;
      const npcStage = Math.min(80, 25 + npcTier * 15);
      totalStage += npcStage;
      counted++;
      continue;
    }

    // Try profile_id first, then user_id
    let attrs: any = null;
    const { data: profile } = await supabaseClient
      .from('profiles').select('id').eq('user_id', member.user_id).maybeSingle();
    
    if (profile) {
      const { data: a } = await supabaseClient
        .from('player_attributes')
        .select('stage_presence, charisma, crowd_engagement')
        .eq('profile_id', profile.id)
        .maybeSingle();
      attrs = a;
    }
    if (!attrs) {
      const { data: a } = await supabaseClient
        .from('player_attributes')
        .select('stage_presence, charisma, crowd_engagement')
        .eq('user_id', member.user_id)
        .maybeSingle();
      attrs = a;
    }

    if (!attrs) {
      totalStage += 40;
      counted++;
      continue;
    }

    const stagePresence = attrs.stage_presence ?? 5;
    const charisma = attrs.charisma ?? 5;
    // Attributes can be 0-1000+, normalize to 0-100
    const raw = stagePresence * 0.6 + charisma * 0.4;
    const normalized = Math.min(100, (Math.min(raw, 1000) / 1000) * 100);
    console.log(`[process-gig-song] Stage skills for ${member.user_id}: presence=${stagePresence}, charisma=${charisma}, normalized=${normalized}`);
    totalStage += normalized;
    counted++;
  }

  const result = counted > 0 ? Math.round(totalStage / counted) : 50;
  console.log(`[process-gig-song] Stage skill average: ${result} (${counted} members counted)`);
  return result;
}

// ── Main handler ──

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { gigId, outcomeId, songId, performanceItemId, position, itemType } = await req.json();

    console.log('[process-gig-song] Received:', { gigId, outcomeId, songId, performanceItemId, position, itemType });

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );
    const denied = await authorizeGigRequest(
      req, supabaseClient, gigId, corsHeaders, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
    );
    if (denied) return denied;

    // Get gig details with proper relationship hint
    const { data: gig, error: gigError } = await supabaseClient
      .from('gigs')
      .select('*, bands!gigs_band_id_fkey(*), venues!gigs_venue_id_fkey(*)')
      .eq('id', gigId)
      .single();

    if (gigError || !gig) {
      console.error('[process-gig-song] Gig fetch error:', gigError);
      throw new Error('Gig not found');
    }

    if (gig.status !== "in_progress") {
      throw new Error(`Cannot process song for gig in status ${gig.status}`);
    }

    // A band member cannot choose a different setlist item or fast-forward the
    // server clock by posting arbitrary position/song IDs.
    const { data: canonicalSetlist, error: setlistError } = await supabaseClient
      .from('setlist_songs')
      .select('song_id,performance_item_id,item_type,songs(duration_seconds),performance_items_catalog(duration_seconds)')
      .eq('setlist_id', gig.setlist_id).order('position');
    if (setlistError || !Array.isArray(canonicalSetlist) || !Number.isInteger(position)
        || position < 0 || position >= canonicalSetlist.length) {
      throw new Error('Invalid canonical setlist position');
    }
    const scheduledItem = canonicalSetlist[position];
    const scheduledItemType = scheduledItem.item_type === 'performance_item'
      || (!scheduledItem.song_id && !!scheduledItem.performance_item_id) ? 'performance_item' : 'song';
    if (scheduledItemType !== itemType || (scheduledItem.song_id ?? null) !== (songId ?? null)
        || (scheduledItem.performance_item_id ?? null) !== (performanceItemId ?? null)) {
      throw new Error('Setlist item does not match authoritative gig');
    }
    if (!gigPositionIsDue(gig.started_at, canonicalSetlist, position, Date.now())) {
      throw new Error('Gig setlist item is not due yet');
    }

    const { data: canonicalOutcome, error: canonicalOutcomeError } = await supabaseClient
      .from('gig_outcomes')
      .select('id')
      .eq('gig_id', gigId)
      .single();

    if (canonicalOutcomeError || !canonicalOutcome || canonicalOutcome.id !== outcomeId) {
      throw new Error('Outcome does not belong to gig');
    }

    const { data: existingPerformance } = await supabaseClient
      .from('gig_song_performances')
      .select('*')
      .eq('gig_outcome_id', outcomeId)
      .eq('position', position)
      .maybeSingle();

    if (existingPerformance) {
      console.log('[process-gig-song] Duplicate position prevented:', { gigId, outcomeId, position });
      return new Response(
        JSON.stringify({ success: true, performance: existingPerformance, duplicate: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
      );
    }

    const bandId = gig.band_id;
    const venueCapacity = gig.venues.capacity || 100;

    // Fetch band members (shared by both paths)
    const { data: members } = await supabaseClient
      .from('band_members')
      .select('*')
      .eq('band_id', bandId)
      .eq('is_touring_member', false);

    // Handle PERFORMANCE ITEM
    if (itemType === 'performance_item' && performanceItemId) {
      console.log('[process-gig-song] Processing performance item:', performanceItemId);
      
      const { data: perfItem, error: itemError } = await supabaseClient
        .from('performance_items_catalog')
        .select('*')
        .eq('id', performanceItemId)
        .single();

      if (itemError || !perfItem) {
        console.error('[process-gig-song] Performance item not found:', itemError);
        throw new Error('Performance item not found');
      }

      // Use live skill data for performance items too
      const memberSkillAverage = await fetchLiveMemberSkillAverage(supabaseClient, members || []);

      let skillMatch = 70;
      if (perfItem.required_skill) {
        const minRequired = perfItem.min_skill_level || 0;
        skillMatch = Math.min(100, (memberSkillAverage / Math.max(1, minRequired)) * 100);
      }

      const itemFactors: PerformanceItemFactors = {
        crowdAppeal: perfItem.crowd_appeal || 50,
        skillMatch,
        bandChemistry: gig.bands.chemistry_level || 50,
        energyCost: 100 - (perfItem.energy_cost || 10),
        memberSkillAverage
      };

      const result = calculatePerformanceItemScore(itemFactors);

      // Fetch band morale for performance item modifier
      const { data: bandMoraleData } = await supabaseClient.from('bands').select('morale').eq('id', bandId).single();
      const itemMorale = Math.max(0, Math.min(100, bandMoraleData?.morale ?? 50));
      const itemMoraleMod = parseFloat((0.85 + (itemMorale / 100) * 0.30).toFixed(3));
      const moraleItemScore = Number(Math.max(0, Math.min(25, result.score * itemMoraleMod)).toFixed(2));
      console.log(`[process-gig-song] Performance item: raw=${result.score}, morale=${itemMorale}, afterMorale=${moraleItemScore}`);

      const { data: performance, error: perfError } = await supabaseClient
        .from('gig_song_performances')
        .insert({
          gig_outcome_id: outcomeId,
          song_id: null,
          performance_item_id: performanceItemId,
          performance_item_name: perfItem.name,
          item_type: 'performance_item',
          song_title: perfItem.name,
          position,
          performance_score: moraleItemScore,
          crowd_response: result.crowdResponse,
          song_quality_contrib: result.score * 0.35,
          rehearsal_contrib: 0,
          chemistry_contrib: result.score * 0.20,
          equipment_contrib: 0,
          crew_contrib: 0,
          member_skill_contrib: result.score * 0.20,
          started_at: new Date().toISOString(),
          completed_at: new Date().toISOString()
        })
        .select()
        .single();

      if (perfError) {
        if (perfError.code === '23505') {
          const { data: duplicate } = await supabaseClient
            .from('gig_song_performances')
            .select('*')
            .eq('gig_outcome_id', outcomeId)
            .eq('position', position)
            .single();
          console.log('[process-gig-song] Concurrent duplicate performance item prevented:', { gigId, outcomeId, position });
          return new Response(JSON.stringify({ success: true, performance: duplicate, duplicate: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 });
        }
        console.error('[process-gig-song] Insert error:', perfError);
        throw perfError;
      }

      await supabaseClient.rpc('mark_gig_position_processed', { p_gig_id: gigId, p_position: position });

      return new Response(
        JSON.stringify({ success: true, performance, isPerformanceItem: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
      );
    }

    // Handle SONG
    if (!songId) {
      throw new Error('Song ID required for song processing');
    }

    const { data: song } = await supabaseClient
      .from('songs')
      .select('*')
      .eq('id', songId)
      .single();

    if (!song) throw new Error('Song not found');

    // Fetch performance factors in parallel
    const [equipmentRes, loadoutRes, crewRes, assignmentsRes, rehearsalsRes, liveSkillAvg, stageSkillAvg] = await Promise.all([
      supabaseClient.from('band_stage_equipment').select('*').eq('band_id', bandId),
      supabaseClient.from('gig_equipment_loadouts').select('band_stage_equipment_id,is_primary,is_spare').eq('gig_id', gigId),
      supabaseClient.from('band_crew_members').select('id,skill_level,cohesion_rating').eq('band_id', bandId),
      supabaseClient.from('gig_crew_assignments').select('band_crew_member_id,crew_role,assignment_status').eq('gig_id', gigId),
      supabaseClient.from('song_rehearsals').select('*').eq('band_id', bandId).eq('song_id', songId),
      fetchLiveMemberSkillAverage(supabaseClient, members || []),
      fetchStageSkillAverage(supabaseClient, members || [])
    ]);

    if (equipmentRes.error) throw equipmentRes.error;
    if (loadoutRes.error) throw loadoutRes.error;
    const equipment = equipmentRes.data || [];
    if (crewRes.error) throw crewRes.error;
    if (assignmentsRes.error) throw assignmentsRes.error;
    const crew = crewRes.data || [];
    const rehearsal = rehearsalsRes.data?.[0];

    // Shared band equipment remains the 12% equipment contribution. Personal gear
    // is already role-matched inside fetchLiveMemberSkillAverage and is not double-counted here.
    const equipmentResolution = resolveGigStageEquipment(equipment, loadoutRes.data || [], gig.venues?.capacity ?? null);
    const equipmentQuality = equipmentResolution.score;

    // Only named and accepted crew for THIS gig contribute to the 8% show-crew score.
    const crewResult = scoreAssignedShowCrew(crew, assignmentsRes.data || []);
    const crewSkillLevel = crewResult.score;
    const liveSetupScore = Math.round(equipmentQuality * 0.6 + crewSkillLevel * 0.4);

    const { data: outcomeData } = await supabaseClient
      .from('gig_outcomes')
      .select('actual_attendance')
      .eq('id', outcomeId)
      .single();

    const venueCapacityUsed = outcomeData 
      ? (outcomeData.actual_attendance / venueCapacity) * 100
      : 70;

    console.log('[process-gig-song] Live skill data:', {
      memberSkillAverage: liveSkillAvg,
      stageSkillAverage: stageSkillAvg,
      equipmentQuality,
      equipmentSelectionMode: equipmentResolution.selectionMode,
      selectedEquipmentCount: equipmentResolution.selectedCount,
      ownedEquipmentCount: equipmentResolution.ownedCount,
      equipmentDepartmentScores: equipmentResolution.departmentScores,
      equipmentPower: equipmentResolution.power,
      coveredEquipmentDepartments: equipmentResolution.coveredDepartments,
      crewSkillLevel,
      liveSetupScore,
      showCrewCount: crewResult.filledRoles,
      attendingCrewCount: crewResult.assignedCount,
      totalCrewCount: crew.length,
      songQuality: song.quality_score,
      rehearsalLevel: (rehearsal?.rehearsal_level || 0) * 10
    });

    // Fetch leader's stage behavior + band morale for performance modifier
    const { data: bandData } = await supabaseClient.from('bands').select('leader_id, morale').eq('id', bandId).single();
    let stageBehavior = 'standard';
    if (bandData?.leader_id) {
      const { data: behaviorData } = await supabaseClient.from('player_behavior_settings').select('stage_behavior').eq('user_id', bandData.leader_id).maybeSingle();
      if (behaviorData?.stage_behavior) stageBehavior = behaviorData.stage_behavior;
    }

    // Morale modifier: 0.85x at 0 morale → 1.0x at 50 → 1.15x at 100
    const bandMorale = Math.max(0, Math.min(100, bandData?.morale ?? 50));
    const moraleMod = parseFloat((0.85 + (bandMorale / 100) * 0.30).toFixed(3));
    console.log(`[process-gig-song] Morale modifier: morale=${bandMorale}, mod=${moraleMod}`);

    const factors: PerformanceFactors = {
      songQuality: song.quality_score || 50,
      rehearsalLevel: (rehearsal?.rehearsal_level || 0) * 10,
      bandChemistry: gig.bands.chemistry_level || 0,
      equipmentQuality,
      crewSkillLevel,
      memberSkillAverage: liveSkillAvg,
      stageSkillAverage: stageSkillAvg,
      venueCapacityUsed,
      stageBehavior,
      seed: `${gigId}:${outcomeId}:${songId}:${position}`,
    };

    const result = calculateSongPerformance(factors);

    // Apply morale modifier to final score
    const moraleSongScore = Number(Math.max(0, Math.min(25, result.score * moraleMod)).toFixed(2));
    console.log(`[process-gig-song] Song score: raw=${result.score}, afterMorale=${moraleSongScore}`);

    const { data: performance, error: perfError } = await supabaseClient
      .from('gig_song_performances')
      .insert({
        gig_outcome_id: outcomeId,
        song_id: songId,
        performance_item_id: null,
        item_type: 'song',
        song_title: song.title,
        position,
        performance_score: moraleSongScore,
        crowd_response: result.crowdResponse,
        song_quality_contrib: result.breakdown.songQuality,
        rehearsal_contrib: result.breakdown.rehearsal,
        chemistry_contrib: result.breakdown.chemistry,
        equipment_contrib: result.breakdown.equipment,
        crew_contrib: result.breakdown.crew,
        member_skill_contrib: result.breakdown.memberSkills,
        started_at: new Date().toISOString(),
        completed_at: new Date().toISOString()
      })
      .select()
      .single();

    if (perfError) {
      if (perfError.code === '23505') {
        const { data: duplicate } = await supabaseClient
          .from('gig_song_performances')
          .select('*')
          .eq('gig_outcome_id', outcomeId)
          .eq('position', position)
          .single();
        console.log('[process-gig-song] Concurrent duplicate song prevented:', { gigId, outcomeId, position });
        return new Response(JSON.stringify({ success: true, performance: duplicate, duplicate: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 });
      }
      throw perfError;
    }

    await supabaseClient.rpc('mark_gig_position_processed', { p_gig_id: gigId, p_position: position });

    return new Response(
      JSON.stringify({ success: true, performance }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
    );
  } catch (error) {
    console.error("Error in process-gig-song:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 500 }
    );
  }
});