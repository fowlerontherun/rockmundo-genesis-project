/** Strict portrait data is distinct from tolerant gig data, but every cosmetic change affects both. */
export function appearanceKey(ids: string[], portrait: boolean) {
  return portrait ? ['gig-player-appearances', 'portrait', ...ids] : ['gig-player-appearances', ...ids];
}
