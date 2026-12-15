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
