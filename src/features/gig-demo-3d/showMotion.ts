import type { PerformanceSection } from './liveTypes';

const clamp = (x: number) => Math.max(0, Math.min(1, x));
export const ease = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
/** Shared 120-BPM-equivalent seconds; never integrate frame deltas. */
export function rhythmSeconds(seconds: number, songStart = 0, bpm: unknown = 120): number {
  const tempo = typeof bpm === 'number' && Number.isFinite(bpm) && bpm >= 40 && bpm <= 240 ? bpm : 120;
  return Math.max(0, Number.isFinite(seconds) ? seconds - songStart : 0) * tempo / 120;
}
export interface CrowdTransition { attendanceMotion?: 'arriving' | 'leaving'; previousReaction?: string; reactionElapsed?: number; rhythmSeconds?: number; genre?: string | null; featuredReaction?: { x: number; strength: number }; singerCue?: { x: number; action: string; progress: number } }
export function reactionBlend(elapsed: number | undefined, personality: number): number {
  return elapsed === undefined ? 1 : ease((elapsed - personality * .22) / .65);
}
/** Shared CPU/GPU wave timing; both crowd layers use world-space X. */
export const CROWD_WAVE = { travel: 3, period: 6, rise: .4, hold: .85, fall: .6 } as const;
export const CROWD_WAVE_GLSL = `
float crowdWave(float seconds, float x, float width) {
  float phase = mod(seconds - (x/max(1.,width)+.5)*${CROWD_WAVE.travel.toFixed(1)}, ${CROWD_WAVE.period.toFixed(1)});
  return smoothstep(0.,${CROWD_WAVE.rise},phase)*(1.-smoothstep(${CROWD_WAVE.hold},${CROWD_WAVE.hold + CROWD_WAVE.fall},phase));
}
`;
/** A raised-arm pocket travels left to right; nobody changes position. */
export function waveAmount(seconds: number, x: number, width: number): number {
  const { travel, period, rise, hold, fall } = CROWD_WAVE;
  const phase = ((seconds - (x / Math.max(1, width) + .5) * travel) % period + period) % period;
  return ease(phase / rise) * (1 - ease((phase - hold) / fall));
}
export function sectionLight(section: PerformanceSection | undefined, progress = 0) {
  switch (section) {
    case 'idle': return { intensity: .45, spread: .45 };
    case 'verse': return { intensity: .72, spread: .6 };
    case 'breakdown': return { intensity: .5, spread: .35 };
    case 'solo': return { intensity: .85, spread: .3 };
    case 'chorus': return { intensity: 1 + .15 * ease(progress / .12), spread: 1 };
    case 'outro': return { intensity: 1 - .2 * ease(progress), spread: .9 };
    case 'release': return { intensity: 1 - .35 * ease(progress), spread: .7 };
    default: return { intensity: .85, spread: .75 };
  }
}

/** Local excitement for a featured musician, without overriding explicit crowd cues. */
export function featuredCrowdResponse(x: number, z: number, front: number, focus: CrowdTransition['featuredReaction'], reaction: string, reduced: boolean) {
  if (reduced || !focus || ![x, z, front, focus.x, focus.strength].every(Number.isFinite) || !/^(bounce|cheer|roar|jump)$/.test(reaction)) return 0;
  return clamp(focus.strength) * (1 - ease(Math.abs(x - focus.x) / 5)) * (1 - ease(Math.max(0, z - front) / 9));
}

/** A delayed call-and-response pocket, preserving explicit recorded reactions. */
export function singerCrowdResponse(x: number, z: number, front: number, personality: number, cue: CrowdTransition['singerCue'], reaction: string, reduced: boolean) {
  if (reduced || !cue || !/^(bounce|cheer|roar)$/.test(reaction) || ![x, z, front, personality, cue.x, cue.progress].every(Number.isFinite)) return null;
  const mode = cue.action === 'wave' ? 4 : cue.action === 'singalong' ? 1 : cue.action === 'crowd_interaction' ? 2 : null;
  if (mode === null) return null;
  const distance = Math.hypot(x - cue.x, Math.max(0, z - front));
  const delay = .08 + clamp(distance / 10) * .18 + clamp(personality) * .06;
  const strength = ease((cue.progress - delay) / .15) * (1 - ease((cue.progress - .76) / .24)) * (1 - ease(distance / 10));
  return { mode, strength };
}

/** One jump per beat on the normalized 120 BPM clock, with small fixed
 * differences in timing rather than cumulative tempo drift. */
export function crowdBeatBounce(seconds: number, personality: number) {
  if (!Number.isFinite(seconds) || !Number.isFinite(personality)) return 0;
  const phase = seconds * Math.PI * 4 + (clamp(personality) - .5) * .8;
  return Math.pow(Math.max(0, Math.sin(phase)), 1.5);
}

/** Animate only the occupied frontier, never introduce extra audience members.
 * Each visible fan settles over the next few ranks of attendance growth. */
export function crowdArrivalOffset(rank: number, visibleCount: number, motion: CrowdTransition['attendanceMotion'], reduced: boolean) {
  if (reduced || !motion || !Number.isFinite(rank) || !Number.isFinite(visibleCount) || rank < 0 || rank >= visibleCount) return 0;
  return 1 - ease((visibleCount - rank - 1) / 6);
}


/** Fans share a musical pulse but react at different moments and skip beats.
 * A two-beat pocket with an identity-specific phase avoids a wall of jumps. */
export function individualCrowdBounce(seconds: number, personality: number) {
  if (!Number.isFinite(seconds) || !Number.isFinite(personality)) return 0;
  const p = clamp(personality);
  const phase = seconds * Math.PI * 4 + (p - .5) * 2.8;
  const participation = .45 + .55 * ease(.5 + .5 * Math.sin(seconds * Math.PI + p * 19));
  return Math.pow(Math.max(0, Math.sin(phase)), 1.5) * participation;
}

/** Expressive body timing is independent of the instrument's musical clock. */
export function performerBodyClock(seconds: number, phase: number, reduced: boolean) {
  return reduced || !Number.isFinite(seconds) ? 0 : seconds * (.78 + .44 * (.5 + .5 * Math.sin(phase * 2.13)));
}
