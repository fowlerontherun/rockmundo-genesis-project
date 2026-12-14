import { smoothMotion } from './performanceMotion';

export interface CrowdEventPlan {
  pit: number;
  turn: number;
  radius: number;
  centerX: number;
  centerZ: number;
  surf: number;
  surfProgress: number;
  surferRank: number;
}

const envelope = (time: number, start: number, end: number, ramp: number) =>
  smoothMotion((time - start) / ramp) * (1 - smoothMotion((time - end + ramp) / ramp));

/** One small pocket reacts; sparse crowds, quiet songs and studio floors stay clear. */
export function crowdEventPlan(seconds: number, density: number, energy: number, reaction: string, reduced: boolean,
  area: { width: number; depth: number; front: number; runway: boolean }, television = false, cueProgress?: number): CrowdEventPlan {
  const cycle = Math.max(0, seconds) % 48;
  const explicitPit = /mosh|circle_pit/.test(reaction), explicitSurf = /crowd_surf/.test(reaction);
  const lively = /bounce|jump|cheer|roar|mosh|circle_pit|crowd_surf/.test(reaction);
  const allowed = !reduced && !television && !area.runway && density >= .55 && area.width >= 8 && area.depth >= 6 && lively;
  const intensity = explicitPit || explicitSurf ? 1 : smoothMotion((energy - .65) / .25);
  const cued = cueProgress !== undefined && (explicitPit || explicitSurf);
  const cueEnvelope = cued ? envelope(cueProgress, 0, 1, .18) : 0;
  return {
    pit: allowed && !explicitSurf ? (cued ? cueEnvelope : envelope(cycle, 2, 30, 3)) * intensity : 0,
    turn: cued ? cueProgress * Math.PI * 4 : Math.max(0, cycle - 2) * .72,
    radius: Math.min(1.65, area.width * .16, area.depth * .20),
    centerX: -area.width * .16,
    centerZ: area.front + area.depth * .48,
    surf: allowed && !explicitPit ? (cued ? cueEnvelope : envelope(cycle, explicitSurf ? 2 : 23, explicitSurf ? 26 : 46, 3)) * intensity : 0,
    surfProgress: cued ? smoothMotion(cueProgress) : smoothMotion((cycle - (explicitSurf ? 2 : 23)) / 23),
    surferRank: cued ? 16 : 16 + Math.floor(Math.max(0, seconds) / 48) % 24,
  };
}

export function circlePitSlots(fans: { rank: number; x: number; z: number }[], event: CrowdEventPlan) {
  const runners = fans.filter(fan => Math.hypot(fan.x - event.centerX, fan.z - event.centerZ) < event.radius + .38);
  const capacity = Math.max(1, Math.floor(Math.PI / Math.asin(Math.min(1, .65 / (2 * Math.max(.65, event.radius))))));
  runners.sort((a, b) => Math.hypot(a.x - event.centerX, a.z - event.centerZ) - Math.hypot(b.x - event.centerX, b.z - event.centerZ) || a.rank - b.rank);
  runners.splice(capacity);
  runners.sort((a, b) => Math.atan2(a.z - event.centerZ, a.x - event.centerX) - Math.atan2(b.z - event.centerZ, b.x - event.centerX) || a.rank - b.rank);
  return new Map(runners.map((fan, index) => [fan.rank, -Math.PI + index / runners.length * Math.PI * 2]));
}

export function circlePitPosition(x: number, z: number, personality: number, event: CrowdEventPlan, slotAngle?: number, assignedOnly = false) {
  const dx = x - event.centerX, dz = z - event.centerZ, distance = Math.hypot(dx, dz);
  const runner = event.pit > 0 && distance < event.radius + .38 && (!assignedOnly || slotAngle !== undefined);
  if (!runner) {
    // Spectators step back to leave a visible ring, instead of standing in the
    // runners' path. They return to their original place when the pit closes.
    const clearance = event.pit * Math.max(0, event.radius + 1 - distance);
    const angle = distance < .001 ? personality * Math.PI * 2 : Math.atan2(dz, dx);
    return { x: x + Math.cos(angle) * clearance, z: z + Math.sin(angle) * clearance, yaw: Math.PI, running: 0 };
  }
  const angle = (slotAngle ?? Math.atan2(dz, dx)) + event.turn;
  const radius = event.radius + personality * .28;
  const blend = event.pit;
  // Returning the same member to the same spot at the end prevents replacement
  // pop-in and preserves the authoritative representative attendance.
  return {
    x: x + (event.centerX + Math.cos(angle) * radius - x) * blend,
    z: z + (event.centerZ + Math.sin(angle) * radius - z) * blend,
    yaw: -angle,
    running: blend,
  };
}

/** Lift before travelling, then lower at the original standing position. */
export function crowdSurfPose(base: { x: number; z: number }, event: CrowdEventPlan, area: { width: number; depth: number; front: number }) {
  const progress = Math.max(0, Math.min(1, event.surfProgress));
  const travel = smoothMotion((progress - .12) / .22) * (1 - smoothMotion((progress - .66) / .22)) * event.surf;
  return {
    x: base.x + (area.width * .25 - base.x) * travel,
    z: base.z + (area.front + 1.2 + (1 - progress) * area.depth * .42 - base.z) * travel,
    lift: event.surf,
  };
}

/** Nearby supporters reach up before the surfer arrives and relax after passing. */
export function crowdSurfSupport(x: number, z: number, surfer: { x: number; z: number; lift: number }) {
  const distance = Math.hypot(x - surfer.x, z - surfer.z);
  return surfer.lift * (1 - smoothMotion((distance - .65) / .9));
}
