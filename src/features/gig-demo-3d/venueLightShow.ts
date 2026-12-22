import { sectionLight, ease } from './showMotion';
import type { PerformanceSection } from './liveTypes';
import type { DemoQuality } from './config';
import type { VenueProfile } from './venueProfile';

export type LightPosition = readonly [number, number, number];

export interface VenueLightingPlan {
  readonly tier: number;
  readonly fixtureCount: number;
  readonly spotlightIndices: readonly number[];
  readonly supplementaryBeamIndices: readonly number[];
  readonly activeBeamCount: number;
  readonly physicalSpotlightCount: number;
  readonly baseBeamCount: number;
}

/**
 * Large venues show many fixtures and volumetric beams, not dozens of expensive
 * WebGL spotlights. Pick each shadow/light source from an actual rendered fixture,
 * then spread the extra haze beams over the remaining rig in fixed order.
 */
export function planVenueLighting(
  profile: VenueProfile | null,
  positions: readonly LightPosition[],
  tier: number,
  quality: DemoQuality,
): VenueLightingPlan {
  if (!profile) return {
    tier: 2, fixtureCount: 8, spotlightIndices: [0, 1, 2, 3, 4, 5, 6, 7],
    supplementaryBeamIndices: [], activeBeamCount: 4,
    physicalSpotlightCount: 8, baseBeamCount: 4,
  };
  const fixtureCount = positions.length;
  const physicalSpotlightCount = Math.min(fixtureCount, 8);
  const spotlightIndices = Array.from({ length: physicalSpotlightCount }, (_, i) =>
    Math.floor(i * fixtureCount / physicalSpotlightCount));
  const baseBeamCount = Math.min(4, physicalSpotlightCount);
  const extrasByTier = [0, 0, 4, 8, 16][Math.min(4, Math.max(0, tier))] ?? 0;
  const spotlightSet = new Set(spotlightIndices);
  const available = Array.from({ length: fixtureCount }, (_, i) => i).filter(i => !spotlightSet.has(i));
  const supplementaryCount = Math.min(extrasByTier, available.length);
  const supplementaryBeamIndices = Array.from({ length: supplementaryCount }, (_, i) =>
    available[Math.floor((i + .5) * available.length / supplementaryCount)]);
  const qualityCount = quality === 'low' ? baseBeamCount : quality === 'balanced' ? 10 : 20;
  return {
    tier, fixtureCount, spotlightIndices, supplementaryBeamIndices,
    activeBeamCount: Math.min(baseBeamCount + supplementaryCount, qualityCount),
    physicalSpotlightCount, baseBeamCount,
  };
}

export interface VenueBeamCue {
  readonly target: LightPosition;
  readonly opacity: number;
}

/** Absolute playback time/seed, never wall-clock delta: rewinding a gig gives
 * the same lamp positions, including after quality and reduced-motion toggles. */
export function venueBeamCue(
  p: VenueProfile,
  source: LightPosition,
  ordinal: number,
  playbackSeconds: number,
  lightLevel: number,
  reducedMotion: boolean,
  section?: PerformanceSection,
  sectionProgress = 0,
  focus?: LightPosition,
): VenueBeamCue {
  const t = !reducedMotion && Number.isFinite(playbackSeconds) ? Math.max(0, playbackSeconds) : 0;
  const energy = Number.isFinite(lightLevel) ? Math.max(0, Math.min(1.5, lightLevel)) : 1;
  const phase = t * (.22 + ordinal % 3 * .055) + ordinal * 1.37 + p.seed * .017;
  const shape = section ? sectionLight(section, sectionProgress) : { intensity: 1, spread: 1 };
  const swing = shape.spread * Math.sin(phase) * Math.min(3.2, p.stageWidth * .115) * Math.min(1, energy);
  const targetX = Math.max(-p.stageWidth * .41, Math.min(p.stageWidth * .41, source[0] * .55 + swing));
  const targetZ = .65 - p.stageDepth * (.27 + .06 * Math.cos(phase * .7));
  return {
    target: section === 'solo' && focus && ordinal < 2 ? [focus[0], focus[1] + .9, focus[2]] : [targetX, p.stageHeight + .24, targetZ],
    opacity: (.018 + .034 * Math.min(1, energy)) * shape.intensity,
  };
}

/** Accent palette only: neutral front lights retain readable faces and outfits.
 * Fade to the existing look at section boundaries; no strobe or beat flashes. */
export function genreLightAccent(genre: string | null | undefined, section: PerformanceSection | undefined, progress: number, reduced: boolean) {
  if (reduced || !Number.isFinite(progress)) return null;
  const label = (genre ?? '').toLowerCase();
  const palette = /metal|hardcore|punk/.test(label) ? ['#a32b3d', '#7648bc']
    : /jazz|acoustic|folk|classical/.test(label) ? ['#e4aa6e', '#c88f58']
    : /electronic|dance|techno|house|trance/.test(label) ? ['#25c8ce', '#8b55dc']
    : /pop/.test(label) ? ['#ed72ae', '#73c9ee']
    : /indie|alternative/.test(label) ? ['#d5a566', '#688fae'] : null;
  if (!palette) return null;
  const intensity = section === 'chorus' ? .7 : section === 'solo' ? .55
    : section === 'breakdown' ? .65 : section === 'verse' ? .35 : 0;
  const mix = intensity * ease(progress / .15) * (1 - ease((progress - .82) / .18));
  return { left: palette[0], right: palette[1], mix };
}


/** Dark concert-room grading; television, club and daylight keep their authored look. */
export function concertLightingBalance(nightConcert: boolean) {
  return nightConcert
    ? { exposure: .69, environment: .28, house: .24, spotlight: .72, haze: .49, bloom: .48 }
    : { exposure: .9, environment: 1, house: .65, spotlight: 1, haze: 1, bloom: 1 };
}


/** Nighttime light direction: warm neutral face keys and more saturated rim
 * lighting, with gentle cue changes rather than beat-rate flashing. */
export function nightSpotCue(p:VenueProfile, source:LightPosition, ordinal:number, count:number, seconds:number, section:PerformanceSection|undefined, progress:number, reduced:boolean, focus?:LightPosition, secondary?:LightPosition, ensemble:readonly LightPosition[] = []) {
  const t = reduced || !Number.isFinite(seconds) ? 0 : Math.max(0,seconds);
  const front = source[2] > .65-p.stageDepth*.40 || count<=4;
  const pProgress=Number.isFinite(progress)?progress:0;
  const weight = ease(pProgress/.18)*(1-ease((pProgress-.82)/.18));
  const solo=section==='solo'?weight:0;
  const chorus=section==='chorus'?weight:0;
  const breakdown=section==='breakdown'?weight:0;
  const phase=t*.20+ordinal*1.63+p.seed*.017;
  const featured = ordinal%2===0 || section==='solo' && ordinal%4===1 ? focus ?? secondary : secondary ?? focus;
  const preferred = section!=='solo' && ordinal%4>=2 && ensemble.length ? ensemble[Math.floor(ordinal/2)%ensemble.length] : featured;
  const movingTarget:LightPosition = front && preferred
    ? [preferred[0],preferred[1]+1.0,preferred[2]]
    : [source[0]*.63+Math.sin(phase)*Math.min(2.1,p.stageWidth*.09),p.stageHeight+.40,.65-p.stageDepth*(.34+.13*Math.cos(phase*.7))];
  const target:LightPosition=[
    Math.max(-p.stageWidth*.40,Math.min(p.stageWidth*.40,movingTarget[0])),
    Math.max(p.stageHeight+.25,Math.min(p.stageHeight+1.35,movingTarget[1])),
    Math.max(.65-p.stageDepth*.84,Math.min(.65-p.stageDepth*.16,movingTarget[2]))
  ];
  const strength = front ? .83+solo*(ordinal%2===0 ? .26:-.20)-breakdown*.24 : .47+chorus*.34-solo*.22-breakdown*.18;
  return {front,target,strength,angle:front ? .23:.19,penumbra:front ? .68:.54,beam:front ? .52:1, color:front?(ordinal%2===0?'#ffe8d2':'#d6e5ff'):null};
}


/** Select at most two real fixtures on opposite sides, favoring front keys.
 * Smaller rigs get one. No additional shadow maps or lights are allocated. */
export function concertShadowIndices(p:VenueProfile, positions:readonly LightPosition[]):number[] {
  if(!positions.length) return [];
  const front=positions.map((position,index)=>({position,index})).sort((a,b)=>b.position[2]-a.position[2]);
  const maxZ=front[0].position[2];
  const row=front.filter(item=>item.position[2]>=maxZ-p.stageDepth*.16).sort((a,b)=>a.position[0]-b.position[0]);
  const left=row[0].index;
  const right=row[row.length-1].index;
  return positions.length<=4 || left===right?[left]:[left,right];
}

/** Depth haze in world units. Big venues should not become an opaque fog wall
 * in wide shots. Lighting cues alter density gradually, never by flashing. */
export function concertAtmosphere(p:VenueProfile,section:PerformanceSection|undefined,progress:number) {
  const base=Math.max(.008,Math.min(.023,.34/Math.max(12,p.stageDepth+p.crowdDepth*.32)));
  const u=Number.isFinite(progress)?progress:0;
  const amount=ease(u/.18)*(1-ease((u-.82)/.18));
  const variation=section==='chorus' ? .14:section==='breakdown'?-.12:section==='solo' ? .06:0;
  return base*(1+variation*amount);
}


/** A gentle silhouette cue, not a blackout or strobe. Preserve a readable
 * front key while a rear wash becomes dominant, then return to normal. */
export function dramaticLightCue(section:PerformanceSection|undefined,progress:number,reduced:boolean){
  if(reduced||!Number.isFinite(progress)) return {front:1,rim:1,beam:1};
  const envelope=ease((progress-.12)/.24)*(1-ease((progress-.67)/.27));
  const amount=section==='breakdown'?envelope:section==='intro'?envelope*.7:section==='outro'?envelope*.5:0;
  return {front:1-.40*amount,rim:1+.55*amount,beam:1+.18*amount};
}
