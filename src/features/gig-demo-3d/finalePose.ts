/** Presentation only; progress is supplied by the replay clock. */
export function finaleBowPitch(progress: number, reduced: boolean, stationary: boolean): number {
  if (reduced || stationary || !Number.isFinite(progress)) return 0;
  const t = Math.max(0, Math.min(1, (progress - .25) / .65));
  return .28 * Math.sin(Math.PI * t) ** 2;
}
export function stageTravelYaw(dx: number, dz: number, television: boolean, previousYaw: number): number {
  if (!Number.isFinite(dx) || !Number.isFinite(dz) || dx * dx + dz * dz <= .000001) return previousYaw;
  const yaw = Math.atan2(dx, dz);
  return television ? Math.max(-.72, Math.min(.72, yaw)) : yaw;
}

/** Turn into travel and back toward the audience from absolute walk progress. */
export function approachTravelYaw(dx: number, dz: number, progress: number): number {
  if (![dx,dz,progress].every(Number.isFinite)) return 0;
  const ease = (v: number) => { const t = Math.max(0, Math.min(1,v)); return t*t*(3-2*t); };
  return stageTravelYaw(dx,dz,false,0) * ease(progress/.22) * ease((1-progress)/.22);
}
