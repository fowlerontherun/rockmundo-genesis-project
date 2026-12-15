type EntrancePerformer = { id: string; visible: boolean; lifecycleState: string };
export function entranceCues(at: number, firstSong: number | undefined, performers: readonly EntrancePerformer[], entranceOrder: readonly string[], reducedMotion: boolean) {
  if (firstSong === undefined || at >= firstSong || reducedMotion) return null;
  const entering = entranceOrder.map(id => performers.find(p => p.id === id)).filter(p => p?.visible && (p.lifecycleState === "entering" || p.lifecycleState === "taking_position"));
  const featured = entering[0];
  return featured ? { performerId: featured.id, lightLevel: .72, reaction: "cheer" } : null;
}
