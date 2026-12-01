import { BAND_PERFORMANCE_ROLES } from "@/data/bandPerformanceRoles";
import { MUSIC_GENRES } from "@/data/genres";
import type { PlayerProfileUpdateInput } from "@/services/playerProfileService";

export const SETUP_INSTRUMENTS = BAND_PERFORMANCE_ROLES.filter(role => role.length <= 40);
export const MAX_SETUP_GENRES = 3;

export interface MusicalProfileDraft {
  primary: string;
  secondary: string;
  genres: string[];
  lookingForBand: boolean;
  lookingForMembers: boolean;
  collaboration: boolean;
  publish: boolean;
}

export const emptyMusicalProfileDraft = (): MusicalProfileDraft => ({
  primary: "",
  secondary: "",
  genres: [],
  lookingForBand: false,
  lookingForMembers: false,
  collaboration: false,
  publish: false,
});

export function toggleSetupGenre(genres: string[], genre: string): string[] {
  if (genres.includes(genre)) return genres.filter(item => item !== genre);
  if (!(MUSIC_GENRES as readonly string[]).includes(genre) || genres.length >= MAX_SETUP_GENRES) return genres;
  return [...genres, genre];
}

export function canSaveMusicalProfile(draft: MusicalProfileDraft): boolean {
  return SETUP_INSTRUMENTS.includes(draft.primary)
    && (!draft.secondary || (draft.secondary !== draft.primary && SETUP_INSTRUMENTS.includes(draft.secondary)))
    && draft.genres.length >= 1 && draft.genres.length <= MAX_SETUP_GENRES
    && new Set(draft.genres).size === draft.genres.length
    && draft.genres.every(genre => (MUSIC_GENRES as readonly string[]).includes(genre));
}

export function buildInitialMusicalProfile(profileId: string, draft: MusicalProfileDraft): PlayerProfileUpdateInput {
  if (!profileId || !canSaveMusicalProfile(draft)) throw new Error("Choose an instrument and at least one genre.");
  return {
    profile_id: profileId,
    primary_instrument: draft.primary,
    secondary_instruments: draft.secondary ? [draft.secondary] : [],
    preferred_genres: [...draft.genres],
    looking_for_band: draft.lookingForBand,
    looking_for_members: draft.lookingForMembers,
    available_for_collaboration: draft.collaboration,
    visibility: draft.publish === true ? "public" : "private",
    skill_visibility: "broad",
    show_skills: true,
    show_city: false,
    show_online_status: false,
    show_last_active: false,
    show_schedule_availability: false,
    show_career_history: false,
    show_employment: false,
    show_activity: false,
    show_achievements: false,
  };
}
