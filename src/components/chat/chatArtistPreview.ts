import type { PublicProfileDetail } from "@/services/publicProfileDetail";

const label = (value: unknown, limit = 80): string | null =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, limit) : null;
const count = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function chatArtistPreview(detail: PublicProfileDetail | null | undefined, target: string) {
  if (!detail || detail.id !== target) return null;
  const seen = new Set<string>();
  const bands = (Array.isArray(detail.bands) ? detail.bands : []).flatMap(band => {
    if (!band || typeof band.id !== "string" || !uuid.test(band.id) || seen.has(band.id)) return [];
    const name = label(band.name);
    if (!name) return [];
    seen.add(band.id);
    return [{ id: band.id, name, genre: label(band.genre), role: label(band.instrument_role) }];
  });
  const badges = [...new Set((Array.isArray(detail.badges) ? detail.badges : []).flatMap(badge => {
    const text = label(badge?.label ?? badge?.name, 48);
    return text ? [text] : [];
  }))].slice(0, 4);
  return {
    city: label(detail.city_name),
    instrument: label(detail.social_profile?.primary_instrument),
    bands: bands.slice(0, 3),
    moreBands: Math.max(0, bands.length - 3),
    badges,
    gigs: count(detail.career_summary?.gigs_performed),
    releases: count(detail.career_summary?.recordings_released),
  };
}
