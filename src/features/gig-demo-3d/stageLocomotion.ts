/** Presentation-only stage blocking. All distances are metres and all clocks
 * are replay-relative, so seeking never depends on the previous render. */
export type StagePoint = [number, number, number];
export type StageBounds = { minX: number; maxX: number; minZ: number; maxZ: number };
export type StageObstacle = { position: StagePoint; clearance: number };
export type StageTurn = { fromYaw:number; toYaw:number; progress:number };
export type StageTravel = {
  position: StagePoint; walking: boolean; travelYaw: number;
  travelSpeed: number; travelDistance: number; running: boolean; turn?: StageTurn;
};
export const STAGE_ROAM_SECONDS = 12;
const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const ease = (v: number) => { const u = clamp(v); return u*u*(3-2*u); };
const rest = (position: StagePoint): StageTravel => ({ position, walking: false, travelYaw: 0, travelSpeed: 0, travelDistance: 0, running: false });
const length = (a: StagePoint, b: StagePoint) => Math.hypot(b[0]-a[0], b[2]-a[2]);

/** Check the entire line segment, not just the destination. If existing stage
 * marks overlap, permit an escape only if it never worsens that clearance. */
export function stageSegmentClear(a: StagePoint, b: StagePoint, obstacles: readonly StageObstacle[]) {
  const dx = b[0]-a[0], dz = b[2]-a[2], squared = dx*dx+dz*dz;
  if (squared < .000001) return false;
  return obstacles.every(({position, clearance}) => {
    const u = clamp(((position[0]-a[0])*dx+(position[2]-a[2])*dz)/squared);
    const nearest = Math.hypot(position[0]-a[0]-u*dx, position[2]-a[2]-u*dz);
    return nearest + .00001 >= Math.min(clearance, length(a, position));
  });
}

/** Choose alternate front, diagonal, side and rear lanes across successive
 * excursions. A blocked lane falls back to a shorter or different one. */
export function stageRoamTarget(home: StagePoint, bounds: StageBounds, obstacles: readonly StageObstacle[], cycle: number, role: string, energetic: boolean, cycleSeconds = STAGE_ROAM_SECONDS): StagePoint | null {
  const directions = [[0,1],[.8,.6],[-.8,.6],[1,0],[-1,0],[.8,-.6],[-.8,-.6],[0,-1]];
  const offset = ((Math.floor(cycle)*3 % directions.length)+directions.length)%directions.length;
  const radius = (energetic ? (role === 'vocals' ? 4.8 : 3.7) : role === 'bass' ? 1.9 : role === 'vocals' ? 3 : 2.6) * clamp(cycleSeconds/STAGE_ROAM_SECONDS);
  for (const scale of [1,.7,.45]) {
    for (let n=0;n<directions.length;n++) {
      const [dx,dz] = directions[(offset+n)%directions.length];
      const target: StagePoint = [clamp(home[0]+dx*radius*scale,bounds.minX,bounds.maxX), home[1], clamp(home[2]+dz*radius*scale,bounds.minZ,bounds.maxZ)];
      if (length(home,target) >= .65 && stageSegmentClear(home,target,obstacles)) return target;
    }
  }
  return null;
}

/** Turn on the spot before departure and after arrival; only translate once
 * facing along the route. Smoothstep provides acceleration and braking. */
export function sampleStageTravel(from: StagePoint, to: StagePoint, elapsed: number, duration: number, carriedDistance = 0): StageTravel {
  const metres = length(from,to);
  if (!Number.isFinite(elapsed) || !Number.isFinite(duration) || duration <= 0 || metres < .0001) return rest(from);
  const p = clamp(elapsed/duration);
  const turn = .13;
  const motionDuration = duration*(1-2*turn);
  const u = clamp((p-turn)/(1-2*turn));
  const progress = ease(u);
  const speed = metres*6*u*(1-u)/motionDuration;
  const heading = Math.atan2(to[0]-from[0],to[2]-from[2]);
  const yaw = heading*ease(p/turn)*ease((1-p)/turn);
  const pivot = Math.abs(heading)>.12 && p>0 && p<turn ? {fromYaw:0,toYaw:heading,progress:p/turn}
    : Math.abs(heading)>.12 && p>1-turn && p<1 ? {fromYaw:heading,toYaw:0,progress:(p-(1-turn))/turn} : undefined;
  return { position: [from[0]+(to[0]-from[0])*progress, from[1], from[2]+(to[2]-from[2])*progress],
    walking: speed > .001, travelYaw: yaw, travelSpeed: speed, travelDistance: carriedDistance+metres*progress, running: speed > 1.65, ...(pivot?{turn:pivot}:{}) };
}

/** A complete excursion fits within one song segment. Hold the destination
 * facing fans, then return; the next performer gets the next turn. */
export function stageRoam(home: StagePoint, target: StagePoint | null, seconds: number, cycleSeconds = STAGE_ROAM_SECONDS, spin = false): StageTravel {
  if (!target || !Number.isFinite(seconds)) return rest(home);
  const scale = clamp(cycleSeconds/STAGE_ROAM_SECONDS,.5,1);
  const t = ((seconds/scale % STAGE_ROAM_SECONDS)+STAGE_ROAM_SECONDS)%STAGE_ROAM_SECONDS;
  if (t < .5 || t >= 10.5) return rest(home);
  if (t < 4.5) return sampleStageTravel(home,target,(t-.5)*scale,4*scale);
  if (t < 6.5) {
    if (spin && t>4.5) {
      const progress=(t-4.5)/2;
      return {...rest(target),travelYaw:Math.PI*2*ease(progress),turn:{fromYaw:0,toYaw:Math.PI*2,progress}};
    }
    return rest(target);
  }
  return sampleStageTravel(target,home,(t-6.5)*scale,4*scale,length(home,target));
}

/** Foot cycle driven by distance rather than an unrelated animation clock.
 * On the stance half-cycle, local foot movement cancels forward root travel. */
export function stageGait(distance: number, speed: number, side: number) {
  const run = clamp((speed-1.35)/.85);
  const stride = .78; // full same-foot cycle, in metres; cadence follows travel
  const phase = ((distance/stride+(side>0?0:.5))%1+1)%1;
  const amount = clamp(speed/.45);
  const swing = phase < .5;
  const u = swing ? phase*2 : (phase-.5)*2;
  const z = swing ? -.25*stride+.5*stride*ease(u) : .25*stride-.5*stride*u;
  const lift = swing ? Math.sin(Math.PI*u)*(.10+.14*run) : 0;
  return { z: z*amount, lift: lift*amount, bob: (.022+.045*run)*Math.abs(Math.sin(phase*Math.PI*2))*amount,
    arm: Math.cos(phase*Math.PI*2)*(.16+.12*run)*amount, lean: .15*run*amount };
}


/** Alternate stepping feet around a turn. A planted shoe retains its last
 * world heading until its swing phase, rather than skating with root yaw.
 * Both feet return to their neutral marks at the end of every pivot. */
export function stagePivotFoot(turn:StageTurn,side:number,stance:number) {
  const p=clamp(turn.progress), delta=turn.toYaw-turn.fromYaw;
  const steps=Math.max(2,Math.ceil(Math.abs(delta)/(Math.PI/4)/2)*2);
  const n=Math.min(steps-1,Math.floor(p*steps)), f=p>=1?1:p*steps-n;
  const parity=side>0?0:1;
  const active=n%2===parity;
  const before=n===0?0:Math.max(0,(n-(active?1:0))/steps);
  // Each foot catches up at the end of its own step. The penultimate
  // step also reaches the final heading so neither shoe snaps on exit.
  const target=Math.min(1,(n+2)/steps);
  const contact=p>=1?1:active?before+(target-before)*ease(f):Math.min(1,(n+1)/steps);
  const angle=delta*(ease(contact)-ease(p));
  const lift=active?Math.sin(Math.PI*f)*.065:0;
  return {x:side*stance*Math.cos(angle),z:-side*stance*Math.sin(angle),lift};
}
