// Only remember explicit switches. A cached ID is never an authority for access.
export function restoredBand(
  profileId: string,
  memberships: readonly { band_id: string }[],
  fallback: string,
) {
  try {
    const id = sessionStorage.getItem("rm:band:" + profileId);
    return memberships.find((row) => row.band_id === id)?.band_id ?? fallback;
  } catch {
    return fallback;
  }
}
export function rememberBand(profileId: string, id: string) {
  try {
    sessionStorage.setItem("rm:band:" + profileId, id);
  } catch {
    /* In-memory selection still works. */
  }
}
