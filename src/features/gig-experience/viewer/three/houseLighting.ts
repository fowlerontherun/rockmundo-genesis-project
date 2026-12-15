export function houseLighting(at: number, firstSong: number | undefined, exit: number | undefined, reducedMotion: boolean) {
  if (firstSong === undefined || !Number.isFinite(at)) return undefined;
  const ease = (value: number) => { const t = Math.max(0, Math.min(1, value)); return t * t * (3 - 2 * t); };
  if (exit !== undefined && at >= exit) return reducedMotion ? 1 : ease((at - exit) / 6000);
  if (at >= firstSong) return 0;
  return reducedMotion ? 1 : 1 - ease((at - firstSong + 6000) / 6000);
}
