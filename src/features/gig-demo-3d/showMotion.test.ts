import { describe, expect, it } from 'vitest';
import { individualCrowdBounce, performerBodyClock, rhythmSeconds, reactionBlend, waveAmount, sectionLight, CROWD_WAVE, CROWD_WAVE_GLSL, featuredCrowdResponse, singerCrowdResponse, crowdBeatBounce, crowdArrivalOffset } from './showMotion';
import { directGigCamera, gigTrackingOffset } from './gigCameraSequence';
import { venueBeamCue, genreLightAccent } from './venueLightShow';
import { resolveVenueProfile } from './venueProfile';

describe('replay-time concert direction', () => {
  it('shares a beat clock with bounded BPM and a stable legacy fallback', () => {
    expect(rhythmSeconds(12, 10, 60)).toBe(1);
    expect(rhythmSeconds(12, 10, 180)).toBe(3);
    for (const bpm of [undefined, NaN, Infinity, 0, 900, '120']) expect(rhythmSeconds(12, 10, bpm)).toBe(2);
    expect(rhythmSeconds(-2)).toBe(0);
    expect(rhythmSeconds(NaN)).toBe(0);
  });
  it('stagger reactions and settles them without accumulated frame state', () => {
    expect(reactionBlend(0, .5)).toBe(0);
    expect(reactionBlend(.3, 0)).toBeGreaterThan(reactionBlend(.3, 1));
    expect(reactionBlend(1, 1)).toBe(1);
    const before = reactionBlend(.25, .4);
    reactionBlend(20, .4);
    expect(reactionBlend(.25, .4)).toBe(before);
  });
  it('moves a bounded wave across the audience and repeats deterministically', () => {
    expect(waveAmount(1, -6, 12)).toBeGreaterThan(.5);
    expect(waveAmount(1, 6, 12)).toBe(0);
    for (let t = 0; t < 20; t += .1) {
      expect(waveAmount(t, 2, 12)).toBeGreaterThanOrEqual(0);
      expect(waveAmount(t, 2, 12)).toBeLessThanOrEqual(1);
      expect(waveAmount(t + 6, 2, 12)).toBeCloseTo(waveAmount(t, 2, 12));
    }
  });
  it('directs chorus entrances, breakdowns and endings, respecting reduced motion', () => {
    expect(directGigCamera(45, 'chorus', .01, true, false)).toBe('side_pit');
    expect(directGigCamera(45, 'chorus', .01, false, false)).toBe('band_medium');
    expect(directGigCamera(45, 'breakdown', .5, false, false)).toBe('drums');
    expect(directGigCamera(45, 'outro', .95, false, false)).toBe('band_medium');
    expect(directGigCamera(45, 'chorus', .01, true, true)).toBe('front');
  });
  it('opens chorus lighting and directs the first two solo lamps at the featured musician', () => {
    expect(sectionLight('chorus', .5).intensity).toBeGreaterThan(sectionLight('verse').intensity);
    const p = resolveVenueProfile({ type: 'arena', capacity: 12000 });
    const focus = [1, p.stageHeight, -2] as const;
    const solo = venueBeamCue(p, [0, 6, -3], 0, 20, 1, false, 'solo', .5, focus);
    expect(solo.target).toEqual([1, p.stageHeight + .9, -2]);
    expect(venueBeamCue(p, [0, 6, -3], 2, 20, 1, false, 'solo', .5, focus).target).not.toEqual(solo.target);
  });
});

it('uses distinct genre accents with smooth boundaries and a reduced-motion fallback', () => {
  const metal = genreLightAccent('Heavy Metal', 'chorus', .5, false)!;
  const jazz = genreLightAccent('Jazz', 'chorus', .5, false)!;
  expect(metal.left).not.toBe(jazz.left);
  expect(metal.mix).toBeCloseTo(.7);
  expect(genreLightAccent('Metal', 'chorus', 0, false)?.mix).toBe(0);
  expect(genreLightAccent('Metal', 'chorus', 1, false)?.mix).toBe(0);
  expect(genreLightAccent('Metal', 'verse', .5, false)!.mix).toBeLessThan(metal.mix);
  expect(genreLightAccent('Metal', 'chorus', .5, true)).toBeNull();
  expect(genreLightAccent(null, 'chorus', .5, false)).toBeNull();
});

it('directs featured soloists to role-appropriate cameras with legacy and accessible fallbacks', () => {
  expect(directGigCamera(45, 'solo', .5, true, false, 'bass')).toBe('bass_close');
  expect(directGigCamera(45, 'solo', .5, true, false, 'drums')).toBe('drums');
  expect(directGigCamera(45, 'solo', .5, true, false, 'percussion')).toBe('drums');
  expect(directGigCamera(45, 'solo', .5, true, false, 'vocals')).toBe('lead_close');
  expect(directGigCamera(45, 'solo', .5, true, false, 'keyboard')).toBe('guitar');
  expect(directGigCamera(45, 'solo', .5, true, false)).toBe('guitar');
  expect(directGigCamera(45, 'solo', .5, true, true, 'bass')).toBe('front');
});

it('keeps tracking offsets bounded, continuous and replay deterministic', () => {
  const magnitude = (p: readonly number[]) => Math.hypot(...p);
  for (const shot of ['crane', 'side_pit', 'side_stage', 'lead_close', 'bass_close', 'guitar', 'drums'] as const) {
    for (let t = 0; t < 20; t += .25) {
      const pose = gigTrackingOffset(shot, t, false);
      const next = gigTrackingOffset(shot, t + .01, false);
      expect(magnitude(pose)).toBeLessThan(.8);
      expect(magnitude(next.map((v, i) => v - pose[i]))).toBeLessThan(.01);
      expect(gigTrackingOffset(shot, t, false)).toEqual(pose);
      expect(gigTrackingOffset(shot, t, true)).toEqual([0, 0, 0]);
    }
  }
  expect(gigTrackingOffset('front', 10, false)).toEqual([0, 0, 0]);
  expect(gigTrackingOffset('crane', NaN, false)).toEqual([0, 0, 0]);
});

it('aligns foreground and distant wave phases across a stadium width', () => {
  const width = 80;
  for (const x of [-40, -6, 0, 6, 40]) {
    const arrival = (x / width + .5) * CROWD_WAVE.travel;
    expect(waveAmount(arrival + CROWD_WAVE.rise, x, width)).toBeCloseTo(1);
    expect(waveAmount(arrival + CROWD_WAVE.hold + CROWD_WAVE.fall, x, width)).toBeCloseTo(0);
    expect(waveAmount(arrival + CROWD_WAVE.rise + CROWD_WAVE.period, x, width)).toBeCloseTo(1);
  }
  expect(CROWD_WAVE_GLSL).toContain('float crowdWave');
  expect(CROWD_WAVE_GLSL).toContain('3.0, 6.0');
});

it('concentrates soloist reactions near the musician while respecting crowd cues', () => {
  const focus = { x: 3, strength: .8 };
  expect(featuredCrowdResponse(3, 2, 2, focus, 'cheer', false)).toBeCloseTo(.8);
  expect(featuredCrowdResponse(5, 4, 2, focus, 'bounce', false)).toBeGreaterThan(0);
  expect(featuredCrowdResponse(-3, 2, 2, focus, 'cheer', false)).toBe(0);
  expect(featuredCrowdResponse(3, 12, 2, focus, 'cheer', false)).toBe(0);
  for (const cue of ['phone_lights', 'wave', 'mosh_pit', 'crowd_surf', 'still']) {
    expect(featuredCrowdResponse(3, 2, 2, focus, cue, false)).toBe(0);
  }
  expect(featuredCrowdResponse(3, 2, 2, focus, 'cheer', true)).toBe(0);
  expect(featuredCrowdResponse(3, 2, 2, undefined, 'cheer', false)).toBe(0);
});

it('delays and localizes singer-led responses and preserves explicit crowd cues', () => {
  const cue = { x: 2, action: 'wave', progress: .5 };
  expect(singerCrowdResponse(2, 2, 2, .5, cue, 'bounce', false)).toEqual({ mode: 4, strength: 1 });
  expect(singerCrowdResponse(2, 2, 2, .5, { ...cue, progress: 0 }, 'bounce', false)?.strength).toBe(0);
  expect(singerCrowdResponse(2, 2, 2, .5, { ...cue, progress: 1 }, 'bounce', false)?.strength).toBe(0);
  expect(singerCrowdResponse(2, 12, 2, .5, cue, 'bounce', false)?.strength).toBe(0);
  expect(singerCrowdResponse(2, 2, 2, .5, { ...cue, action: 'singalong' }, 'cheer', false)?.mode).toBe(1);
  expect(singerCrowdResponse(2, 2, 2, .5, { ...cue, action: 'crowd_interaction' }, 'roar', false)?.mode).toBe(2);
  for (const reaction of ['phone_lights', 'wave', 'mosh_pit', 'crowd_surf', 'still', 'applause']) {
    expect(singerCrowdResponse(2, 2, 2, .5, cue, reaction, false)).toBeNull();
  }
  expect(singerCrowdResponse(2, 2, 2, .5, cue, 'bounce', true)).toBeNull();
});

it('keeps crowd jumps aligned across beats without accumulating fan timing drift', () => {
  for (const personality of [0, .25, .5, .75, 1]) {
    for (const t of [.125, .2, .375, 10.125]) {
      expect(crowdBeatBounce(t, personality)).toBeCloseTo(crowdBeatBounce(t + .5, personality));
      expect(crowdBeatBounce(t, personality)).toBeGreaterThanOrEqual(0);
      expect(crowdBeatBounce(t, personality)).toBeLessThanOrEqual(1);
    }
    expect(crowdBeatBounce(.125, personality)).toBeGreaterThan(.8);
    expect(crowdBeatBounce(.375, personality)).toBe(0);
  }
  expect(crowdBeatBounce(NaN, .5)).toBe(0);
});

it('animates only the visible attendance frontier during arrivals and departures', () => {
  for (const motion of ['arriving', 'leaving'] as const) {
    expect(crowdArrivalOffset(39, 40, motion, false)).toBe(1);
    expect(crowdArrivalOffset(36, 40, motion, false)).toBeCloseTo(.5);
    expect(crowdArrivalOffset(33, 40, motion, false)).toBe(0);
    expect(crowdArrivalOffset(40, 40, motion, false)).toBe(0);
    expect(crowdArrivalOffset(39, 40, motion, true)).toBe(0);
  }
  expect(crowdArrivalOffset(39, 40, undefined, false)).toBe(0);
});


describe('individual concert movement', () => {
  it('keeps crowd jumps on a reproducible but varied pulse', () => {
    const samples = Array.from({ length: 100 }, (_, i) => individualCrowdBounce(.125, i / 99));
    expect(Math.max(...samples) - Math.min(...samples)).toBeGreaterThan(.5);
    expect(samples.every(v => v >= 0 && v <= 1)).toBe(true);
    expect(individualCrowdBounce(3.2, .4)).toBe(individualCrowdBounce(3.2, .4));
    expect(individualCrowdBounce(NaN, .4)).toBe(0);
  });
  it('gives performers independent expressive timing and respects reduced motion', () => {
    expect(performerBodyClock(10, 0, false)).not.toBe(performerBodyClock(10, 1, false));
    expect(performerBodyClock(10, 1, true)).toBe(0);
    expect(performerBodyClock(10, 1, false)).toBe(performerBodyClock(10, 1, false));
  });
});
