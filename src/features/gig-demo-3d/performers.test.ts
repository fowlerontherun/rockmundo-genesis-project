import { stageExpression , vocalPhrase, stageBlink, pairedStringYaw, ensembleVocalPhrase, duetInteraction, audienceSingerGesture, stageHairMotion, hoodieCordSway, skirtHemMotion, outerwearHemMotion, duetStageOffset, pairedOutwardYaw, drumTransitionAccent, portableClothingClearance, sleeveBendWeight, sleeveRaiseWeight } from './performanceMotion';
// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { DemoCrowd, Musician, guitarStrapRoute, guitarStrapAcross, guitarStrapTexture, guitarCableRoute, buildStageAmplifier, stageAmplifierGrille, buildStagePedalboard, pedalTap, stageAmplifierStyle, stagePedalStyles, hasInstrumentWireless, buildInstrumentWirelessUnit, hasWirelessVocalMic, decorateWirelessMicrophone, hasInEarMonitoring, attachInEarMonitoring, updateInEarCable } from './performers';

const models: T.Object3D[] = [];
beforeAll(async () => {
  for (const name of ['casual', 'punk', 'suit']) {
    const file = readFileSync(resolve(`public/gig-demo-3d/${name}.glb`));
    const gltf = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, '');
    models.push(gltf.scene);
  }
});

describe('performance poses using the shipped rigs', () => {
  it.each(['vocals', 'guitar', 'bass', 'drums'] as const)('%s keeps finite, articulated bones throughout the set', role => {
    const musician = new Musician(models[role === 'vocals' ? 1 : role === 'bass' ? 2 : 0], role, [0, 0.9, -1]);
    for (const name of ['Head', 'UpperArm.L', 'LowerArm.L', 'Hand.L', 'UpperArm.R', 'LowerArm.R', 'Hand.R']) expect(musician.bones.has(name)).toBe(true);
    for (const seconds of [0, 0.0625, 8, 21, 48, 77, 95]) {
      musician.update(seconds, 1, false);
      for (const bone of musician.bones.values()) {
        expect(bone.matrixWorld.elements.every(Number.isFinite)).toBe(true);
        expect(bone.quaternion.length()).toBeCloseTo(1, 5);
      }
      const head = musician.bones.get('Head')!.getWorldPosition(new T.Vector3());
      expect(head.y).toBeGreaterThan(2); expect(head.y).toBeLessThan(2.7);
    }
  });

  it.each(['guitar', 'bass'] as const)('%s keeps the fretting hand on the neck and picking hand at the body', role => {
    const musician = new Musician(models[role === 'bass' ? 2 : 0], role, [0, 0, 0]);
    const instrument = musician.root.getObjectByName('instrument')!;
    const neck = instrument.getObjectByName('fretboard')!;
    for (const seconds of [0, 0.0625, 8, 21, 48, 77, 95]) {
      musician.update(seconds, 1, false);
      const left = musician.bones.get('Hand.L')!.getWorldPosition(new T.Vector3());
      const right = musician.bones.get('Hand.R')!.getWorldPosition(new T.Vector3());
      expect(new T.Box3().setFromObject(neck).distanceToPoint(left)).toBeLessThan(0.08);
      const localRight = instrument.worldToLocal(right);
      expect(Math.abs(localRight.x)).toBeLessThan(0.2);
      expect(Math.abs(localRight.y)).toBeLessThan(0.2);
      expect(localRight.z).toBeGreaterThan(0.1);
      expect(localRight.z).toBeLessThan(0.32);
    }
  });

  it('turns toward an interaction target without breaking the rig and ignores it in reduced motion', () => {
    const musician = new Musician(models[0], 'guitar', [0, 0, 0]);
    musician.interactionTarget = new T.Vector3(2.5, 1.4, 1.5);
    musician.interactionStrength = 1;
    musician.update(8, .9, false);
    const interactive = musician.bones.get('Head')!.quaternion.clone();
    expect(interactive.length()).toBeCloseTo(1, 5);

    musician.update(8, .9, true);
    const reduced = musician.bones.get('Head')!.quaternion.clone();
    musician.interactionTarget = null;
    musician.interactionStrength = 0;
    musician.update(8, .9, true);
    expect(musician.bones.get('Head')!.quaternion.toArray()).toEqual(reduced.toArray());
  });

  it('reduced motion holds a fixed pose, and animating a clone does not move another musician', () => {
    const a = new Musician(models[0], 'guitar', [0, 0, 0]), b = new Musician(models[0], 'guitar', [0, 0, 0]);
    const matrices = (actor: Musician) => [...actor.bones.values()].flatMap(bone => bone.matrixWorld.toArray());
    const untouched = matrices(b);
    a.update(10, 0.8, true); const reduced = matrices(a);
    a.update(40, 0.8, true); expect(matrices(a)).toEqual(reduced);
    a.update(18.0625, 0.8, false); expect(matrices(a)).not.toEqual(reduced);
    expect(matrices(b)).toEqual(untouched);
  });

  it('sings with the actual jawless model, keeps the microphone near the mouth and closes it between songs', () => {
    const actor = new Musician(models[1], 'vocals', [0, 0, 0]);
    const mouth = actor.root.getObjectByName('singing-mouth')!;
    const mic = actor.root.getObjectByName('playing-handheld-microphone')!;
    expect(mouth).toBeTruthy();
    actor.update(2, .9, false);
    expect(mouth.visible).toBe(true);
    const pose = mouth.scale.toArray();
    const grille = mic.localToWorld(new T.Vector3(0, 0, -.09));
    expect(grille.distanceTo(mouth.getWorldPosition(new T.Vector3()))).toBeLessThan(.16);
    actor.update(2.2, .9, false);
    expect(mouth.scale.toArray()).not.toEqual(pose);
    actor.update(2, .9, false);
    expect(mouth.scale.toArray()).toEqual(pose);
    actor.performing = false; actor.update(2, .9, false);
    expect(mouth.visible).toBe(false);
    actor.performing = true; actor.update(2, .9, true);
    expect(mouth.visible).toBe(false);
  });

  it('blends singer gestures across phrase boundaries and keeps instrumentalists playing during crowd cues', () => {
    const singer = new Musician(models[1], 'vocals', [0, 0, 0]);
    singer.update(3.599, .9, false);
    const before = singer.bones.get('Hand.L')!.getWorldPosition(new T.Vector3());
    singer.update(3.601, .9, false);
    expect(singer.bones.get('Hand.L')!.getWorldPosition(new T.Vector3()).distanceTo(before)).toBeLessThan(.005);
    const guitarist = new Musician(models[0], 'guitar', [0, 0, 0]);
    guitarist.action = 'singalong'; guitarist.update(2, .8, false);
    expect(guitarist.bones.get('Hand.L')!.getWorldPosition(new T.Vector3()).distanceTo(guitarist.instrumentRig!.left.getWorldPosition(new T.Vector3()))).toBeLessThan(.08);
  });

  it('keeps chorus gestures continuous when the singer changes emphasis', () => {
    const singer = new Musician(models[1], 'vocals', [0, 0, 0]);
    singer.performanceSection = 'chorus';
    const boundary = Math.PI / .7;
    singer.update(boundary - .001, .9, false);
    const before = singer.bones.get('Hand.L')!.getWorldPosition(new T.Vector3());
    singer.update(boundary + .001, .9, false);
    const after = singer.bones.get('Hand.L')!.getWorldPosition(new T.Vector3());
    expect(after.distanceTo(before)).toBeLessThan(.025);
  });

  it('reconstructs the same interaction pose after seeking', () => {
    const guitarist = new Musician(models[0], 'guitar', [0, 0, 0]);
    guitarist.interactionTarget = new T.Vector3(2.5, 1.4, 1.5);
    guitarist.interactionStrength = .8;
    guitarist.update(8, .9, false);
    const pose = guitarist.bones.get('Head')!.quaternion.toArray();
    guitarist.update(42, .9, false);
    guitarist.update(8, .9, false);
    expect(guitarist.bones.get('Head')!.quaternion.toArray()).toEqual(pose);
  });

  it.each(['guitar', 'bass'] as const)('%s keeps playing contact while walking', role => {
    const actor = new Musician(models[0], role, [0, 0, 0]);
    actor.walking = true;
    actor.performing = true;
    const rig = actor.instrumentRig!;
    for (const seconds of [.2, .5, .8, 1.2]) {
      actor.update(seconds, .8, false);
      const hand = actor.bones.get('Hand.L')!.getWorldPosition(new T.Vector3());
      expect(hand.distanceTo(rig.left.getWorldPosition(new T.Vector3()))).toBeLessThan(.15);
      expect([...actor.bones.values()].every(bone => bone.matrixWorld.elements.every(Number.isFinite))).toBe(true);
    }
    const pose = actor.bones.get('Foot.L')!.getWorldPosition(new T.Vector3());
    actor.update(1.2, .8, false, 10);
    expect(actor.bones.get('Foot.L')!.getWorldPosition(new T.Vector3()).distanceTo(pose)).toBeLessThan(.01);
  });

  it('bakes correctly sized humans into sixteen crowd batches and changes density independently of energy', () => {
    const scene = new T.Scene(), crowd = new DemoCrowd(models, scene);
    const meshes = scene.children.filter((object): object is T.InstancedMesh => object instanceof T.InstancedMesh && object.name !== 'crowd-phone-screens');
    expect(meshes).toHaveLength(16);
    for (const mesh of meshes) {
      mesh.geometry.computeBoundingBox(); const size = mesh.geometry.boundingBox!.getSize(new T.Vector3());
      expect(size.y).toBeGreaterThan(1.6); expect(size.y).toBeLessThan(2.3);
      expect(size.x).toBeLessThan(1.4);
    }
    crowd.update(10, 1, 0.1, false); expect(meshes.reduce((sum, mesh) => sum + mesh.count, 0)).toBe(160);
    crowd.update(10, 0, 1, false); expect(meshes.every(mesh => mesh.count === 0)).toBe(true);
    crowd.update(10, 0.5, 1, true); expect(meshes.reduce((sum, mesh) => sum + mesh.count, 0)).toBe(80);
    const still = meshes.map(mesh => Array.from(mesh.instanceMatrix.array));
    crowd.update(50, 0.5, 1, true); expect(meshes.map(mesh => Array.from(mesh.instanceMatrix.array))).toEqual(still);
  });
});

describe('section-aware stage expression', () => {
  it('adds bounded movement during energetic breakdowns and returns to neutral at boundaries', () => {
    const pose = stageExpression('breakdown', .5, 1.25, 0, 1, true);
    expect(pose.headPitch).toBeGreaterThan(.15);
    expect(pose.stanceWidth).toBeCloseTo(.08);
    for (const args of [
      ['breakdown', 0, 1.25, 0, 1, true],
      ['breakdown', 1, 1.25, 0, 1, true],
      ['verse', .5, 1.25, 0, 1, true],
      ['breakdown', .5, 1.25, 0, 1, false],
      ['breakdown', .5, 1.25, 0, .2, true],
    ] as const) expect(stageExpression(args[0], args[1], args[2], args[3], args[4], args[5])).toEqual({ headPitch: 0, torsoPitch: 0, stanceWidth: 0 });
  });
});

it('distinguishes genre intensity while keeping missing genres backward compatible', () => {
    const pose = (genre?: string) => stageExpression('breakdown', .5, 1.25, 0, 1, true, genre);
    expect(pose('Heavy Metal').headPitch).toBeGreaterThan(pose('Rock').headPitch);
    expect(pose('Acoustic').stanceWidth).toBeLessThan(pose('Indie Rock').stanceWidth);
    expect(pose()).toEqual(pose('Rock'));
    expect(pose('unrecognised')).toEqual(pose());
});

it('varies vocal mouth width and opening with deterministic breath breaks', () => {
    const poses = Array.from({ length: 100 }, (_, i) => vocalPhrase(i / 20 + .3, 0));
    expect(Math.max(...poses.map(p => p.width)) - Math.min(...poses.map(p => p.width))).toBeGreaterThan(.25);
    expect(poses.every(p => p.opening >= 0 && p.opening <= 1)).toBe(true);
    expect(vocalPhrase(6.3, 0)).toMatchObject({ opening: 0, width: 1, breath: 1 });
    expect(vocalPhrase(2, 0)).toEqual(vocalPhrase(2, 0));
});

it('uses brief, deterministic, independently phased blinks', () => {
    const samples = Array.from({ length: 460 }, (_, i) => stageBlink(i / 100, 0, false));
    expect(Math.max(...samples)).toBeGreaterThan(.95);
    expect(samples.filter(value => value > 0).length).toBeLessThan(25);
    expect(samples.every(value => value >= 0 && value <= 1)).toBe(true);
    expect(stageBlink(1.575, 0, true)).toBe(0);
    expect(stageBlink(1.575, 0, false)).toBeGreaterThan(.95);
    expect(stageBlink(1.575, 2, false)).not.toBe(stageBlink(1.575, 0, false));
});

it('coordinates opposite string-player turns only within safe spacing and energetic chorus windows', () => {
    const left = [-1, 0, 0], right = [1, 0, 0];
    expect(pairedStringYaw(left, right, .5, 1)).toBeCloseTo(-.42);
    expect(pairedStringYaw(right, left, .5, 1)).toBeCloseTo(.42);
    expect(pairedStringYaw(left, right, 0, 1)).toBe(0);
    expect(pairedStringYaw(left, right, 1, 1)).toBe(0);
    expect(pairedStringYaw(left, right, .5, .2)).toBe(0);
    expect(pairedStringYaw(left, [0, 0, 0], .5, 1)).toBe(0);
    expect(pairedStringYaw(left, [4, 0, 0], .5, 1)).toBe(0);
    expect(pairedStringYaw(left, [-1, 0, 2], .5, 1)).toBe(0);
});

it('coordinates chorus harmonies and leaves backing singers quiet during solos', () => {
    const lead = ensembleVocalPhrase(2, 2, 'chorus', .5, 'lead');
    const backing = ensembleVocalPhrase(2, 4, 'chorus', .5, 'backing');
    expect(backing.opening).toBeCloseTo(lead.opening * .85);
    expect(backing.singing).toBeCloseTo(lead.singing * .85);
    expect(ensembleVocalPhrase(2, 4, 'solo', .5, 'backing').opening).toBe(0);
    expect(ensembleVocalPhrase(1, 4, 'verse', .5, 'backing').opening).toBe(0);
    expect(ensembleVocalPhrase(4.5, 4, 'verse', .5, 'backing').opening).toBeGreaterThan(0);
    expect(ensembleVocalPhrase(2, 4, 'chorus', 0, 'backing').opening).toBe(0);
    expect(ensembleVocalPhrase(2, 4, 'chorus', 1, 'backing').opening).toBe(0);
});

it('keeps mutual duet gestures bounded by spacing, floor height and chorus energy', () => {
    const a = [-1, 0, 0], b = [1, 0, 0];
    expect(duetInteraction(a, b, .5, 1)).toBeCloseTo(.7);
    expect(duetInteraction(b, a, .5, 1)).toEqual(duetInteraction(a, b, .5, 1));
    expect(duetInteraction(a, b, 0, 1)).toBe(0);
    expect(duetInteraction(a, b, 1, 1)).toBe(0);
    expect(duetInteraction(a, b, .5, .2)).toBe(0);
    expect(duetInteraction(a, [0, 0, 0], .5, 1)).toBe(0);
    expect(duetInteraction(a, [3, 0, 0], .5, 1)).toBe(0);
    expect(duetInteraction(a, [1, .4, 0], .5, 1)).toBe(0);
});

it('distinguishes audience gestures with smooth entry and exit', () => {
    const wave = audienceSingerGesture('wave', .5, 1)!;
    const singalong = audienceSingerGesture('singalong', .5, 1)!;
    const story = audienceSingerGesture('storytelling', .5, 1)!;
    expect(wave.blend).toBe(1);
    expect(wave.target[1]).toBeGreaterThan(story.target[1]);
    expect(singalong.target[2]).toBeGreaterThan(wave.target[2]);
    expect(audienceSingerGesture('wave', .5, 2)!.target).not.toEqual(wave.target);
    expect(audienceSingerGesture('wave', 0, 1)!.blend).toBe(0);
    expect(audienceSingerGesture('wave', 1, 1)!.blend).toBe(0);
    expect(audienceSingerGesture('wave', NaN, 1)).toBeNull();
});

it('keeps hoodie cord sway bounded, independent and replay deterministic', () => {
    const pose = hoodieCordSway(1.2, .4, -1, .8, false, true, false);
    expect(Math.abs(pose)).toBeLessThanOrEqual(.075);
    expect(hoodieCordSway(1.2, .4, -1, .8, false, true, false)).toBe(pose);
    expect(hoodieCordSway(1.2, .4, 1, .8, false, true, false)).not.toBe(pose);
    expect(hoodieCordSway(1.2, .4, -1, .8, false, false, false)).toBe(0);
    expect(hoodieCordSway(1.2, .4, -1, .8, true, true, true)).toBe(0);
    for (let t = 0; t < 10; t += .1) {
        expect(Math.abs(hoodieCordSway(t, .4, -1, .8, true, false, false))).toBeLessThanOrEqual(.12);
    }
});

it('keeps secondary hair motion bounded and deterministic during walking and performance', () => {
    const pose = stageHairMotion(1.2, .4, .8, false, true, false);
    expect(pose.some(value => Math.abs(value) > .01)).toBe(true);
    expect(pose.every(value => Math.abs(value) <= .6)).toBe(true);
    expect(stageHairMotion(1.2, .4, .8, false, true, false)).toEqual(pose);
    expect(stageHairMotion(1.2, .4, .8, false, false, false)).toEqual([0, 0]);
    expect(stageHairMotion(1.2, .4, .8, true, true, true)).toEqual([0, 0]);
    expect(stageHairMotion(1.2, .4, .8, true, false, false)).not.toEqual([0, 0]);
});

it('keeps skirt hem movement outward, bounded and deterministic', () => {
    for (let t = 0; t < 10; t += .1) {
        const pose = skirtHemMotion(t, .4, .8, true, false, false);
        expect(pose.every(value => value >= 0 && value <= .85)).toBe(true);
        expect(pose[0] + pose[1]).toBeCloseTo(.85);
        expect(skirtHemMotion(t, .4, .8, true, false, false)).toEqual(pose);
    }
    expect(skirtHemMotion(1, .4, .8, false, false, false)).toEqual([0, 0]);
    expect(skirtHemMotion(1, .4, .8, true, true, true)).toEqual([0, 0]);
    expect(skirtHemMotion(1, .4, 0, false, true, false)).toEqual([0, 0]);
});

it('limits outerwear hem movement to a positive bounded replay envelope', () => {
    for (let t = 0; t < 10; t += .1) {
        const value = outerwearHemMotion(t, .4, .8, true, false, false);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(.85);
        expect(outerwearHemMotion(t, .4, .8, true, false, false)).toBe(value);
    }
    expect(outerwearHemMotion(1, .4, .8, false, false, false)).toBe(0);
    expect(outerwearHemMotion(1, .4, .8, true, true, true)).toBe(0);
    expect(outerwearHemMotion(1, .4, 0, false, true, false)).toBe(0);
});

it('keeps reciprocal duet approaches bounded and rejects obstructed blocking', () => {
  const left = [-1, 0, 0], right = [1, 0, 0];
  const a = duetStageOffset(left, right, .5, 1, []);
  const b = duetStageOffset(right, left, .5, 1, []);
  expect(a.x).toBeGreaterThan(0);
  expect(a.x).toBeLessThanOrEqual(.22);
  expect(a.x + b.x).toBeCloseTo(0);
  expect(a.yaw + b.yaw).toBeCloseTo(0);
  expect(2 - a.x + b.x).toBeGreaterThanOrEqual(1.45);
  expect(duetStageOffset(left, right, .5, 1, [[0, 0, .4]])).toEqual({ x: 0, z: 0, yaw: 0 });
  expect(duetStageOffset(left, right, 0, 1, [])).toEqual({ x: 0, z: 0, yaw: 0 });
  expect(duetStageOffset(left, right, 1, 1, [])).toEqual({ x: 0, z: 0, yaw: 0 });
});

it('coordinates outward string poses only with adequate spacing and energy', () => {
  const left = [-1.2, 0, 0], right = [1.2, 0, 0];
  const a = pairedOutwardYaw(left, right, .55, 1, []);
  const b = pairedOutwardYaw(right, left, .55, 1, []);
  expect(a).toBeCloseTo(-.95);
  expect(b).toBeCloseTo(.95);
  expect(pairedOutwardYaw(left, right, 0, 1, [])).toBe(0);
  expect(pairedOutwardYaw(left, right, 1, 1, [])).toBe(0);
  expect(pairedOutwardYaw(left, right, .55, .5, [])).toBe(0);
  expect(pairedOutwardYaw(left, right, .55, 1, [[-2, 0, 0]])).toBe(0);
  expect(pairedOutwardYaw(left, [0, 0, 0], .55, 1, [])).toBe(0);
});

it('eases shared drum transition accents without snapping at section boundaries', () => {
    for (const section of ['chorus', 'outro', 'release']) {
        expect(drumTransitionAccent(section, 0)).toBe(0);
        expect(drumTransitionAccent(section, .04)).toBeCloseTo(1);
        expect(drumTransitionAccent(section, 1)).toBe(0);
        for (let p = 0; p < 1; p += .001) {
            const accent = drumTransitionAccent(section, p);
            expect(accent).toBeGreaterThanOrEqual(0);
            expect(accent).toBeLessThanOrEqual(1);
            expect(Math.abs(accent - drumTransitionAccent(section, p + .001))).toBeLessThan(.07);
        }
    }
    expect(drumTransitionAccent('verse', .04)).toBe(0);
    expect(drumTransitionAccent('chorus', NaN)).toBe(0);
});

it('adds bounded clearance for thick torso clothing without stacking layers or affecting stationary rigs', () => {
  const coat = { category: 'outerwear', name: 'Winter parka' };
  expect(portableClothingClearance('strum', 'starter.top.hoodie', [])).toBe(.035);
  expect(portableClothingClearance('strum', 'starter.top.hoodie', [coat, coat])).toBe(.055);
  expect(portableClothingClearance('strum', 'starter.top.casual', [{ category: 'headwear', name: 'Jacket hat' }])).toBe(0);
  expect(portableClothingClearance('kit', 'starter.top.hoodie', [coat])).toBe(0);
  expect(portableClothingClearance('voice', undefined, [coat])).toBe(0);
  expect(portableClothingClearance('bow', 'starter.top.flannel-shirt', [])).toBe(.018);
});

it('drives sleeve crease weights smoothly from elbow flexion', () => {
  expect(sleeveBendWeight(0, false)).toBe(0);
  expect(sleeveBendWeight(.95, false)).toBeCloseTo(.5);
  expect(sleeveBendWeight(2, false)).toBe(1);
  expect(sleeveBendWeight(2, true)).toBe(0);
  expect(sleeveBendWeight(NaN, false)).toBe(0);
});

it('smoothly activates shoulder creases as arms lift', () => {
  expect(sleeveRaiseWeight(0, false)).toBe(0);
  expect(sleeveRaiseWeight(.975, false)).toBeCloseTo(.5);
  expect(sleeveRaiseWeight(1.6, false)).toBeCloseTo(1);
  expect(sleeveRaiseWeight(2, true)).toBe(0);
  expect(sleeveRaiseWeight(NaN, false)).toBe(0);
});

it.each(['electric_guitar', 'bass_guitar', 'acoustic_guitar'] as const)('keeps %s strap endpoints attached during animation', id => {
  const musician = new Musician(models[0], id === 'bass_guitar' ? 'bass' : 'guitar', [0, 0, 0], 0, '#728092', undefined, id);
  const strap = musician.root.getObjectByName('playing-guitar-strap') as T.Mesh;
  expect(strap).toBeInstanceOf(T.Mesh);
  for (const t of [0, .5, 2, 5]) {
    musician.update(t, 1, false);
    const positions = strap.geometry.attributes.position;
    expect(positions.count).toBe(14);
    for (const [index, name] of [[0, 'strap-upper-anchor'], [12, 'strap-lower-anchor']] as const) {
      const centre = new T.Vector3().fromBufferAttribute(positions, index).add(new T.Vector3().fromBufferAttribute(positions, index + 1)).multiplyScalar(.5);
      const anchor = musician.root.getObjectByName(name)!;
      const expected = musician.root.worldToLocal(anchor.getWorldPosition(new T.Vector3()));
      expect(centre.distanceTo(expected)).toBeLessThan(.0001);
    }
  }
});

it('adds bounded strap clearance without moving instrument attachment points', () => {
  const a = new T.Vector3(.1, 1.2, .3), b = new T.Vector3(-.3, .9, .3), s = new T.Vector3(.2, 1.5, 0);
  const thin = guitarStrapRoute(a, b, s, 0), thick = guitarStrapRoute(a, b, s, .055);
  expect(thick[0]).toEqual(a);
  expect(thick[6]).toEqual(b);
  expect(thick[2].y).toBeGreaterThan(thin[2].y);
  expect(thick[2].z).toBeGreaterThan(thin[2].z);
  expect(thick[4].z).toBeLessThan(thin[4].z);
  expect(guitarStrapRoute(a, b, s, 1)).toEqual(thick);
  expect(guitarStrapRoute(a, b, s, NaN)).toEqual(thin);
});
it('preserves strap width perpendicular to vertical, lateral and depth routes', () => {
  for (const tangent of [new T.Vector3(1, 0, 0), new T.Vector3(0, 1, 0), new T.Vector3(0, 0, 1), new T.Vector3(.2, .4, .7)]) {
    const across = guitarStrapAcross(tangent);
    expect(across.length()).toBeCloseTo(.023);
    expect(across.dot(tangent)).toBeCloseTo(0);
  }
});

it('generates deterministic leather strap artwork with stitching and adjuster detail', () => {
  const a = guitarStrapTexture(), b = guitarStrapTexture();
  expect(a.image.width).toBe(32);
  expect(a.image.height).toBe(256);
  expect(a.image.data).toEqual(b.image.data);
  expect(a.colorSpace).toBe(T.SRGBColorSpace);
  const pixel = (x: number, y: number) => a.image.data[(y * 32 + x) * 4];
  expect(pixel(4, 1)).toBeGreaterThan(pixel(16, 1));
  expect(pixel(16, 184)).toBeGreaterThan(pixel(16, 180));
  a.dispose(); b.dispose();
});

it('keeps guitar cable attached to a fixed stage feed as the performer moves', () => {
  const musician = new Musician(models[0], 'guitar', [0, .9, -1], 0, '#728092', undefined, 'electric_guitar');
  const cable = musician.root.getObjectByName('playing-instrument-cable') as T.Line;
  expect(cable).toBeInstanceOf(T.Line);
  const endpoints = () => {
    const positions = cable.geometry.attributes.position;
    return [0, positions.count - 1].map(i => cable.localToWorld(new T.Vector3().fromBufferAttribute(positions, i)));
  };
  musician.update(0, 1, false);
  const [firstJack, firstFeed] = endpoints();
  musician.root.position.x += .5;
  musician.update(1, 1, false);
  const [jack, feed] = endpoints();
  expect(feed.distanceTo(firstFeed)).toBeLessThan(.0001);
  expect(jack.distanceTo(firstJack)).toBeGreaterThan(.1);
  expect(jack.distanceTo(musician.root.getObjectByName('cable-output-anchor')!.getWorldPosition(new T.Vector3()))).toBeLessThan(.0001);
});
it('routes cable control points from jack to floor feed without mutating anchors', () => {
  const jack = new T.Vector3(0, 1, .3), feed = new T.Vector3(-.65, .025, -.65);
  const points = guitarCableRoute(jack, feed);
  expect(points[0]).toEqual(jack);
  expect(points[points.length - 1]).toEqual(feed);
  expect(points[3].y).toBeCloseTo(.05);
});

it('provides larger bass cabinets and front-mounted input anchors', () => {
  const guitar = buildStageAmplifier(false), bass = buildStageAmplifier(true);
  expect(new T.Box3().setFromObject(bass).max.y).toBeGreaterThan(new T.Box3().setFromObject(guitar).max.y);
  for (const group of [guitar, bass]) {
    const input = group.getObjectByName('amplifier-input-anchor')!;
    expect(input.position.y).toBeGreaterThan(.3);
    expect(input.position.z).toBeGreaterThan(.14);
  }
});

it('adds compact amplifier hardware and deterministic woven grille textures', () => {
  const guitar = stageAmplifierGrille(false), bass = stageAmplifierGrille(true);
  expect(guitar.image.width).toBe(64);
  expect(guitar.image.height).toBe(64);
  expect(guitar.image.data).not.toEqual(bass.image.data);
  for (const isBass of [false, true]) {
    const amp = buildStageAmplifier(isBass);
    expect(amp.getObjectByName('amplifier-knobs-and-handle')).toBeInstanceOf(T.Mesh);
    expect(amp.getObjectByName('amplifier-power-light')).toBeInstanceOf(T.Mesh);
    expect(amp.getObjectByName('amplifier-input-anchor')).toBeDefined();
  }
  guitar.dispose(); bass.dispose();
});

it('provides pedalboard input and output anchors and distinct guitar and bass layouts', () => {
  const guitar = buildStagePedalboard(false), bass = buildStagePedalboard(true);
  expect(guitar.children.length).toBeGreaterThan(bass.children.length);
  for (const board of [guitar, bass]) {
    expect(board.getObjectByName('pedalboard-input-anchor')?.position.x).toBeCloseTo(-.19);
    expect(board.getObjectByName('pedalboard-output-anchor')?.position.x).toBeCloseTo(.19);
    expect(board.getObjectByName('pedalboard-indicators')).toBeInstanceOf(T.Points);
  }
});

it('uses a bounded repeatable pedal tap envelope only when enabled', () => {
  expect(pedalTap(0, true)).toBe(0);
  expect(pedalTap(1.175, true)).toBeCloseTo(.5);
  expect(pedalTap(1.5, true)).toBeCloseTo(1);
  expect(pedalTap(2, true)).toBe(0);
  expect(pedalTap(17.5, true)).toBeCloseTo(1);
  expect(pedalTap(1.5, false)).toBe(0);
  expect(pedalTap(NaN, true)).toBe(0);
});

it('selects bounded amplifier models from recorded equipment identity', () => {
  expect(stageAmplifierStyle(undefined, true).kind).toBe('bass');
  expect(stageAmplifierStyle({ role: 'amplifier', name: 'Practice Amp' }, false).kind).toBe('compact');
  expect(stageAmplifierStyle({ role: 'amplifier', subcategory: 'tube_head' }, false).kind).toBe('head');
  expect(stageAmplifierStyle({ role: 'amplifier', name: 'Stadium Stack' }, false).kind).toBe('stack');
  expect(stageAmplifierStyle({ role: 'amplifier', subcategory: 'modeler' }, false).kind).toBe('modeler');
  const amp = buildStageAmplifier(false, { role: 'amplifier', name: 'Stadium Stack' });
  expect(amp.getObjectByName('amplifier-head')).toBeDefined();
  expect(amp.getObjectByName('amplifier-input-anchor')!.position.y).toBeGreaterThan(.92);
});

it('selects explicit recorded effects and ignores unrelated accessories', () => {
  const gear = [
    { role: 'accessory' as const, category: 'accessory', name: 'Guitar strap' },
    { role: 'amplifier' as const, category: 'amplifier', name: 'Stage Amp' },
    { role: 'accessory' as const, category: 'effects', subcategory: 'overdrive' },
    { role: 'accessory' as const, category: 'effects', subcategory: 'delay' },
    { role: 'accessory' as const, category: 'pedal', name: 'Compressor' },
    { role: 'accessory' as const, category: 'effects', subcategory: 'reverb' },
  ];
  expect(stagePedalStyles(gear, false).map(item => item.kind)).toEqual(['overdrive', 'delay', 'compression']);
  expect(buildStagePedalboard(false, gear).getObjectByName('stage-effect-overdrive')).toBeDefined();
  expect(stagePedalStyles(undefined, true)).toHaveLength(2);
  expect(stagePedalStyles([{ role: 'accessory', category: 'accessory', name: 'Cable' }], false).every(item => item.kind === 'generic')).toBe(true);
});

it('recognizes instrument wireless gear without confusing monitors or vocal microphones', () => {
  expect(hasInstrumentWireless(undefined)).toBe(false);
  expect(hasInstrumentWireless([{ role: 'accessory', category: 'stage', subcategory: 'wireless_guitar' }])).toBe(true);
  expect(hasInstrumentWireless([{ role: 'accessory', category: 'stage', subcategory: 'wireless_mic' }, { role: 'accessory', category: 'stage', subcategory: 'iem' }])).toBe(false);
  expect(buildInstrumentWirelessUnit(false).name).toBe('instrument-wireless-transmitter');
  expect(buildInstrumentWirelessUnit(true).name).toBe('instrument-wireless-receiver');
});

it('renders a dedicated multi-effects unit with existing cable and tap anchors', () => {
  const board = buildStagePedalboard(false, [{ role: 'accessory', category: 'effects', subcategory: 'multi_effects' }]);
  expect(board.userData.pedalStyles).toEqual(['multi-effects']);
  expect(board.getObjectByName('floorboard-display')).toBeInstanceOf(T.Mesh);
  expect(board.getObjectByName('floorboard-expression-pedal')).toBeInstanceOf(T.Mesh);
  expect(board.getObjectByName('floorboard-switches-and-tread')).toBeInstanceOf(T.Mesh);
  expect(board.getObjectByName('pedalboard-input-anchor')?.position.x).toBeCloseTo(-.19);
  expect(board.getObjectByName('pedalboard-output-anchor')?.position.x).toBeCloseTo(.19);
  expect(board.getObjectByName('pedalboard-tap-target')).toBeDefined();
  expect(board.getObjectByName('pedalboard-indicators')).toBeInstanceOf(T.Points);
});

it('recognizes assigned wireless vocal microphones and preserves microphone grip', () => {
  expect(hasWirelessVocalMic([{ role: 'vocals_microphone', subcategory: 'wireless_mic' }])).toBe(true);
  expect(hasWirelessVocalMic([{ role: 'vocals_microphone', subcategory: 'dynamic_mic' }])).toBe(false);
  expect(hasWirelessVocalMic([{ role: 'accessory', subcategory: 'wireless_guitar' }])).toBe(false);
  const mic = new T.Group();
  mic.position.set(.015, -.015, -.06);
  const original = mic.position.clone();
  decorateWirelessMicrophone(mic);
  expect(mic.position.equals(original)).toBe(true);
  expect(mic.getObjectByName('wireless-mic-transmitter')).toBeInstanceOf(T.Mesh);
  expect(mic.getObjectByName('wireless-mic-status')).toBeInstanceOf(T.Mesh);
});

it('recognizes assigned in-ear monitors and keeps cable endpoints attached during motion', () => {
  expect(hasInEarMonitoring([{ role: 'accessory', subcategory: 'iem' }])).toBe(true);
  expect(hasInEarMonitoring([{ role: 'accessory', subcategory: 'wireless_guitar' }])).toBe(false);
  expect(hasInEarMonitoring(undefined)).toBe(false);
  const root = new T.Group(), head = new T.Bone(), hips = new T.Bone();
  head.position.y = 1.55; hips.position.y = .9;
  root.add(head, hips);
  const monitor = attachInEarMonitoring(root, head, hips);
  expect(monitor.earpieces.every(ear => ear.parent === head)).toBe(true);
  expect(monitor.pack.parent).toBe(hips);
  head.rotation.y = .4;
  updateInEarCable(root, head, monitor);
  const positions = monitor.cable.geometry.getAttribute('position');
  expect(new T.Vector3().fromBufferAttribute(positions, 0).distanceTo(root.worldToLocal(monitor.earpieces[0].getWorldPosition(new T.Vector3())))).toBeLessThan(.00001);
  expect(new T.Vector3().fromBufferAttribute(positions, 5).distanceTo(root.worldToLocal(monitor.pack.getWorldPosition(new T.Vector3())))).toBeLessThan(.00001);
});
