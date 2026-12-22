import { concertLightingBalance } from './venueLightShow';
// @vitest-environment node
import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { disposeModel } from '@/features/player-model/model';
import { buildVenueProduction, productionLayout, stageLightPositions } from './venueProduction';
import { planVenueLighting, venueBeamCue, nightSpotCue, concertShadowIndices, concertAtmosphere, dramaticLightCue } from './venueLightShow';
import { resolveVenueProfile, VENUE_TYPES, type VenueKind } from './venueProfile';

const label = () => new T.Mesh(new T.PlaneGeometry(1, .3), new T.MeshBasicMaterial());

describe('physical production and playable light-show budgets', () => {
  const examples = [
    ['street_corner', 40, 2, 0],
    ['dive_bar', 150, 4, 0],
    ['live_house', 900, 8, 4],
    ['indoor_arena', 10000, 8, 8],
    ['stadium', 65000, 8, 16],
  ] as const;

  it.each(examples)('%s with %i fans supports %i physical spotlights plus %i haze beams', (kind, capacity, spotlights, extra) => {
    const p = resolveVenueProfile({ type: kind, capacity });
    const positions = stageLightPositions(p);
    const plan = planVenueLighting(p, positions, productionLayout(p).tier, 'high');
    expect(plan.fixtureCount).toBe(positions.length);
    expect(plan.physicalSpotlightCount).toBe(spotlights);
    expect(plan.spotlightIndices).toHaveLength(spotlights);
    expect(plan.supplementaryBeamIndices).toHaveLength(extra);
    expect(plan.activeBeamCount).toBe(Math.min(4, spotlights) + extra);
    expect(new Set([...plan.spotlightIndices, ...plan.supplementaryBeamIndices]).size).toBe(spotlights + extra);
    expect([...plan.spotlightIndices, ...plan.supplementaryBeamIndices].every(index => index >= 0 && index < positions.length)).toBe(true);
  });

  it.each(Object.keys(VENUE_TYPES) as VenueKind[])('%s uses real available fixture positions without duplicates', kind => {
    const p = resolveVenueProfile({ type: kind });
    const positions = stageLightPositions(p);
    const tier = productionLayout(p).tier;
    const low = planVenueLighting(p, positions, tier, 'low');
    const balanced = planVenueLighting(p, positions, tier, 'balanced');
    const high = planVenueLighting(p, positions, tier, 'high');
    expect(low.activeBeamCount).toBeLessThanOrEqual(4);
    expect(balanced.activeBeamCount).toBeLessThanOrEqual(10);
    expect(high.activeBeamCount).toBeLessThanOrEqual(20);
    expect(low.activeBeamCount).toBeLessThanOrEqual(balanced.activeBeamCount);
    expect(balanced.activeBeamCount).toBeLessThanOrEqual(high.activeBeamCount);
    expect(low.spotlightIndices).toEqual(high.spotlightIndices);
    expect(high.supplementaryBeamIndices).toEqual(balanced.supplementaryBeamIndices);
    expect(high.spotlightIndices.length).toBeLessThanOrEqual(8);
    expect([...high.spotlightIndices, ...high.supplementaryBeamIndices].every(i => positions[i].every(Number.isFinite))).toBe(true);
  });

  it('keeps a stadium rig at 4, 10 and 20 beams as quality changes without reallocating fixtures', () => {
    const p = resolveVenueProfile({ type: 'stadium' });
    const positions = stageLightPositions(p);
    const tier = productionLayout(p).tier;
    expect(['low', 'balanced', 'high'].map(quality =>
      planVenueLighting(p, positions, tier, quality as 'low' | 'balanced' | 'high').activeBeamCount,
    )).toEqual([4, 10, 20]);
    expect(planVenueLighting(null, [], 2, 'low').physicalSpotlightCount).toBe(8);
  });

  it('colors alternate fixture banks independently without growing shader material count per fixture', () => {
    const p = resolveVenueProfile({ type: 'stadium' }), scene = new T.Scene();
    const root = buildVenueProduction(scene, p, new T.MeshStandardMaterial(), new T.MeshStandardMaterial(), label, 'SHOCKMASTER');
    const groups = new Set<string>();
    root.traverse(object => {
      if (object instanceof T.Mesh && !Array.isArray(object.material)) {
        const name = object.material.name;
        if (name.startsWith('production-light-lens-')) groups.add(name);
      }
    });
    expect([...groups].sort()).toEqual([
      'production-light-lens-key', 'production-light-lens-left', 'production-light-lens-right',
    ]);
    expect(root.getObjectByName('production-light-55')).toBeDefined();
    disposeModel(scene);
  });
});

describe('deterministic, bounded venue lighting cues', () => {
  it('replays exactly the same beams at the same saved gig time and seed', () => {
    const p = resolveVenueProfile({ type: 'stadium', seed: 934 });
    const pos: [number, number, number] = [p.stageWidth * .35, p.rigHeight - .4, .1];
    expect(venueBeamCue(p, pos, 5, 47.25, 1, false)).toEqual(venueBeamCue(p, pos, 5, 47.25, 1, false));
    expect(venueBeamCue(p, pos, 5, 47.25, 1, false)).not.toEqual(venueBeamCue(p, pos, 5, 47.35, 1, false));
    expect(venueBeamCue(p, pos, 5, 47.25, 1, false)).not.toEqual(venueBeamCue(resolveVenueProfile({ type: 'stadium', seed: 135 }), pos, 5, 47.25, 1, false));
  });

  it('freezes beam movement for reduced-motion viewers without hiding the stage', () => {
    const p = resolveVenueProfile({ type: 'indoor_arena', seed: 202 }), pos: [number, number, number] = [5, p.rigHeight, -3];
    const opening = venueBeamCue(p, pos, 3, 0, .8, true);
    expect(venueBeamCue(p, pos, 3, 80, .8, true)).toEqual(opening);
    expect(opening.opacity).toBeGreaterThan(0);
  });

  it('clamps targets within the actual stage and never outputs invalid coordinates', () => {
    for (const type of ['live_house', 'indoor_arena', 'stadium', 'festival_stage'] as const) {
      const p = resolveVenueProfile({ type });
      const positions = stageLightPositions(p);
      for (const seconds of [0, 5, 60, 240, Number.NaN]) {
        for (const energy of [-4, 0, .8, 10, Number.NaN]) {
          for (const [index, position] of positions.entries()) {
            const cue = venueBeamCue(p, position, index, seconds, energy, false);
            expect(cue.target.every(Number.isFinite)).toBe(true);
            expect(Math.abs(cue.target[0])).toBeLessThanOrEqual(p.stageWidth * .41 + .001);
            expect(cue.target[2]).toBeGreaterThan(.65 - p.stageDepth);
            expect(cue.target[2]).toBeLessThan(.65);
            expect(cue.opacity).toBeGreaterThan(0);
            expect(cue.opacity).toBeLessThanOrEqual(.0521);
          }
        }
      }
    }
  });
});


describe('concert lighting balance', () => {
  it('reduces nighttime wash while preserving other presentation modes', () => {
    const night = concertLightingBalance(true), original = concertLightingBalance(false);
    for (const key of ['exposure', 'environment', 'house', 'spotlight', 'haze', 'bloom'] as const) {
      expect(night[key]).toBeGreaterThan(0);
      expect(night[key]).toBeLessThan(original[key]);
    }
    expect(original.spotlight).toBe(1);
    expect(original.environment).toBe(1);
  });
});


describe('cinematic nighttime lights',()=>{
  it('separates warm stage keys from narrower colored rim beams',()=>{
    const p=resolveVenueProfile({type:'live_house',capacity:900});
    const front:[number,number,number]=[2,p.rigHeight,.65-p.stageDepth*.1];
    const rear:[number,number,number]=[-2,p.rigHeight,.65-p.stageDepth*.8];
    const focus:[number,number,number]=[1,p.stageHeight,.65-p.stageDepth*.3];
    const key=nightSpotCue(p,front,0,8,12,'solo',.5,false,focus);
    const rim=nightSpotCue(p,rear,2,8,12,'solo',.5,false,focus);
    expect(key.front).toBe(true);
    expect(key.target).toEqual([focus[0],focus[1]+1,focus[2]]);
    expect(key.strength).toBeGreaterThan(rim.strength);
    expect(key.color).toBeTruthy();
    expect(rim.color).toBeNull();
    expect(rim.angle).toBeLessThan(key.angle);
    expect(key.angle).toBeLessThan(.3);
  });
  it('keeps targets on stage, freezes sweeps in reduced motion and dims breakdowns',()=>{
    const p=resolveVenueProfile({type:'stadium',seed:7});
    const source:[number,number,number]=[0,p.rigHeight,.65-p.stageDepth*.8];
    const cue=(t:number,reduced:boolean,section:'chorus'|'breakdown')=>nightSpotCue(p,source,0,8,t,section,.5,reduced);
    expect(cue(0,true,'chorus')).toEqual(cue(100,true,'chorus'));
    expect(cue(1,false,'chorus')).not.toEqual(cue(10,false,'chorus'));
    expect(cue(0,false,'chorus').strength).toBeGreaterThan(cue(0,false,'breakdown').strength);
    for(let t=0;t<100;t+=.5){
      const target=cue(t,false,'chorus').target;
      expect(Math.abs(target[0])).toBeLessThanOrEqual(p.stageWidth*.4+.0001);
      expect(target[2]).toBeLessThan(.65);
      expect(target[2]).toBeGreaterThan(.65-p.stageDepth);
    }
  });
});


describe('concert atmosphere and shadow allocation',()=>{
  it('allocates shadows to real front fixtures even at venues with only four lights',()=>{
    for(const type of ['dive_bar','live_house','indoor_arena','stadium'] as const){
      const p=resolveVenueProfile({type});
      const pos=stageLightPositions(p);
      const plan=planVenueLighting(p,pos,productionLayout(p).tier,'high');
      const lamps=plan.spotlightIndices.map(i=>pos[i]);
      const indices=concertShadowIndices(p,lamps);
      expect(indices.length).toBeGreaterThan(0);
      expect(indices.length).toBeLessThanOrEqual(2);
      expect(new Set(indices).size).toBe(indices.length);
      const front=Math.max(...lamps.map(l=>l[2]));
      expect(indices.every(i=>lamps[i][2]>=front-p.stageDepth*.16)).toBe(true);
    }
  });
  it('avoids excessive haze in wide stadium shots and uses smooth cue variation',()=>{
    const small=resolveVenueProfile({type:'dive_bar'});
    const large=resolveVenueProfile({type:'stadium'});
    expect(concertAtmosphere(large,undefined,0)).toBeLessThan(concertAtmosphere(small,undefined,0));
    expect(concertAtmosphere(large,'chorus',.5)).toBeGreaterThan(concertAtmosphere(large,'breakdown',.5));
    expect(concertAtmosphere(large,'chorus',0)).toBe(concertAtmosphere(large,'chorus',1));
    expect(concertAtmosphere(large,'solo',Number.NaN)).toBe(concertAtmosphere(large,undefined,0));
  });
});


it('uses spare front keys to illuminate additional band members outside solos',()=>{
  const p=resolveVenueProfile({type:'stadium'});
  const source:[number,number,number]=[5,p.rigHeight,.65-p.stageDepth*.1];
  const lead:[number,number,number]=[-3,p.stageHeight,.65-p.stageDepth*.3];
  const other:[number,number,number]=[3,p.stageHeight,.65-p.stageDepth*.3];
  const drummer:[number,number,number]=[0,p.stageHeight,.65-p.stageDepth*.6];
  const band=nightSpotCue(p,source,6,8,12,'chorus',.5,false,lead,other,[drummer]);
  const solo=nightSpotCue(p,source,6,8,12,'solo',.5,false,lead,other,[drummer]);
  expect(band.target[2]).toBe(drummer[2]);
  expect(solo.target[0]).toBe(lead[0]);
});


describe('dramatic silhouette lighting',()=>{
  it('strengthens rear wash without switching off face keys',()=>{
    const cue=dramaticLightCue('breakdown',.5,false);
    expect(cue.front).toBeCloseTo(.6);
    expect(cue.rim).toBeCloseTo(1.55);
    expect(cue.beam).toBeCloseTo(1.18);
    expect(dramaticLightCue('chorus',.5,false)).toEqual({front:1,rim:1,beam:1});
    expect(dramaticLightCue('breakdown',.5,true)).toEqual({front:1,rim:1,beam:1});
    expect(dramaticLightCue('breakdown',0,false)).toEqual(dramaticLightCue('breakdown',1,false));
  });
});
