// @vitest-environment node
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { appearanceSchema, STARTER_ITEMS } from '@/features/player-model/appearance';
import { disposeModel, requiredModelFiles, type ModelLibrary } from '@/features/player-model/model';
import { crowdAppearances, crowdMotion, localCrowdEnergy } from './crowdAnimation';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { DemoCrowd } from './performers';
describe('individual crowd identity and motion', () => {
    it('covers both frames, varied skin/hair/build and a representative spread of free outfits with reproducible identities', () => {
        const appearances = crowdAppearances(872);
        expect(appearances).toEqual(crowdAppearances(872));
        expect(appearances).not.toEqual(crowdAppearances(100));
        for (const a of appearances)
            expect(appearanceSchema.safeParse(a).success).toBe(true);
        expect(new Set(appearances.map(a => a.body.frame)).size).toBe(2);
        expect(new Set(appearances.map(a => a.body.skin)).size).toBe(8);
        expect(new Set(appearances.map(a => a.head.hairStyle)).size).toBeGreaterThanOrEqual(6);
        expect(new Set(appearances.map(a => a.head.faceShape)).size).toBe(5);
        expect(new Set(appearances.map(a => a.head.skinDetail)).size).toBe(4);
        expect(new Set(appearances.map(a => a.body.muscle)).size).toBe(3);
        expect(appearances.every(a => !/topless|boxer-briefs|\.briefs$/.test(a.equipment.top.itemId + ' ' + a.equipment.bottom.itemId))).toBe(true);
        expect(appearances.some(a => a.equipment.bottom.itemId === 'starter.bottom.black-ripped-skinny-jeans')).toBe(true);
        for (const slot of ['top', 'bottom', 'footwear'] as const) {
            const ids = new Set(appearances.map(a => a.equipment[slot].itemId));
            expect(ids.size).toBeGreaterThanOrEqual(slot === 'top' ? 16 : slot === 'bottom' ? 10 : 7);
            expect([...ids].every(id => STARTER_ITEMS[slot].some(item => item.id === id))).toBe(true);
        }
        expect(new Set(Array.from({ length: 100 }, (_, i) => crowdMotion('bounce', .9, i / 100, 10))).size).toBeGreaterThanOrEqual(5);
    });
    it('varies local enthusiasm without changing attendance or inventing energy in silence', () => {
        expect(localCrowdEnergy(.7, 0, .5)).toBeGreaterThan(localCrowdEnergy(.7, 1, .5));
        expect(localCrowdEnergy(.7, .5, .9)).toBeGreaterThan(localCrowdEnergy(.7, .5, .1));
        expect(localCrowdEnergy(0, 0, 1)).toBe(0);
        expect(localCrowdEnergy(1, 0, 1)).toBe(1);
        expect(localCrowdEnergy(.7, .4, .8)).toBe(localCrowdEnergy(.7, .4, .8));
    });
    it('styles ordinary crowd motion by genre without replacing explicit cues', () => {
        const sample = (genre?: string) => Array.from({ length: 100 }, (_, i) => crowdMotion('bounce', .9, i / 100, 10, genre));
        const metal = sample('Heavy Metal'), acoustic = sample('Acoustic');
        expect(metal.some(mode => mode === 6 || mode === 7)).toBe(true);
        expect(acoustic.every(mode => [0, 1, 3].includes(mode))).toBe(true);
        expect(sample('unknown')).toEqual(sample());
        for (const reaction of ['still', 'phone_lights', 'wave', 'applause', 'mosh', 'tv_roaring']) {
            expect(crowdMotion(reaction, .9, .3, 10, 'Acoustic')).toBe(crowdMotion(reaction, .9, .3, 10));
        }
    });
    it('themes audience clothing without altering their identities or batch count', () => {
        const mixed = crowdAppearances(872);
        const metal = crowdAppearances(872, 'Heavy Metal');
        const jazz = crowdAppearances(872, 'Jazz');
        expect(metal).toHaveLength(mixed.length);
        expect(jazz).toHaveLength(mixed.length);
        expect(metal.map(a => a.body)).toEqual(mixed.map(a => a.body));
        expect(metal.map(a => a.head)).toEqual(mixed.map(a => a.head));
        expect(metal.filter(a => /combat-boots|black-boots|\.punk$/.test(a.equipment.footwear.itemId)).length)
            .toBeGreaterThan(jazz.filter(a => /combat-boots|black-boots|\.punk$/.test(a.equipment.footwear.itemId)).length);
        expect(metal.slice(12)).toEqual(mixed.slice(12));
        expect(crowdAppearances(872, 'unknown')).toEqual(mixed);
        expect(crowdAppearances(872, 'Heavy Metal')).toEqual(metal);
        for (const appearance of [...metal, ...jazz]) expect(appearanceSchema.safeParse(appearance).success).toBe(true);
    });
    it('always produces valid initial and backwards-boundary poses', () => {
        for (const time of [-20, -2.731, -.001, 0, .001, 2, NaN, Infinity]) {
            for (let index = 0; index < 100; index++) {
                const mode = crowdMotion('bounce', .9, index / 100, time);
                expect(Number.isInteger(mode)).toBe(true);
                expect(mode).toBeGreaterThanOrEqual(0);
                expect([0,1,2,3,4,5,6,7,10,11]).toContain(mode);
            }
        }
    });
    it('keeps television choreography isolated from ordinary gig reactions', () => {
        const nervous = Array.from({ length: 12 }, (_, index) => crowdMotion('tv_nervous', .8, index / 12, index * 2.75));
        const roaring = Array.from({ length: 12 }, (_, index) => crowdMotion('tv_roaring', .8, index / 12, index * 2.75));
        expect(nervous.every(motion => [0, 1, 3].includes(motion))).toBe(true);
        expect(nervous.some(motion => motion === 0)).toBe(true);
        expect(roaring.some(motion => motion === 6)).toBe(true);
        expect(roaring.some(motion => motion === 7)).toBe(true);
        expect(crowdMotion('still', .9, .2, 20)).toBe(0);
        expect(crowdMotion('phone_lights', .9, .2, 20)).toBe(5);
        expect(crowdMotion('jump', .9, .2, 20)).toBe(6);
        expect(crowdMotion('cheer', .9, .2, 20)).toBe(11);
        expect(crowdMotion('cheer', .9, .1, 20)).toBe(10);
        expect(crowdMotion('cheer', .9, .4, 20)).toBe(2);
    });
    it('bakes articulated poses, preserves exact attendance and reconstructs phone lights and motion on seek', async () => {
        const library: ModelLibrary = new Map();
        for (const file of requiredModelFiles(crowdAppearances(42))) {
            const b = readFileSync(`public/gig-demo-3d/${file}`);
            library.set(file, (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, '')).scene);
        }
        const scene = new T.Scene(), crowd = new DemoCrowd([...library.values()], scene, 42, undefined, library);
        const meshes = scene.children.filter((o): o is T.InstancedMesh => o instanceof T.InstancedMesh && o.name.startsWith('crowd-variant'));
        const phones = scene.getObjectByName('crowd-phone-screens') as T.InstancedMesh;
        for (const mesh of meshes) {
            const g = mesh.geometry;
            expect(Object.keys(g.attributes).length + 4).toBeLessThanOrEqual(16);
            expect(g.attributes.poseRaised.count).toBe(g.attributes.position.count);
            expect(Array.from(g.attributes.poseRaised.array)).not.toEqual(Array.from(g.attributes.position.array));
            expect(Array.from(g.attributes.poseClapClosed.array)).not.toEqual(Array.from(g.attributes.poseClapOpen.array));
        }
        for (const count of [0, 1, 2, 7, 15, 38, 81, 159, 160]) {
            crowd.update(10, count / 160, .8, false, {}, 'phone_lights');
            expect(meshes.reduce((n, m) => n + m.count, 0)).toBe(count);
            expect(phones.count).toBeLessThanOrEqual(count);
        }
        const snapshot = () => meshes.map(m => ({ matrices: Array.from(m.instanceMatrix.array), motion: Array.from(m.geometry.attributes.crowdMotion.array) }));
        crowd.update(10, 1, .9, false, {}, 'phone_lights');
        expect(phones.count).toBeGreaterThan(0);
        expect(phones.count).toBeLessThan(160);
        const state = snapshot();
        const phoneState = () => Array.from(phones.instanceMatrix.array).slice(0, phones.count * 16);
        const raisedPhones = phoneState();
        crowd.update(10, 1, .9, false, {}, 'phone_lights', undefined, { previousReaction: 'still', reactionElapsed: .3, rhythmSeconds: 5 });
        const transitioning = snapshot();
        const risingPhones = phoneState();
        expect(risingPhones).not.toEqual(raisedPhones);
        const firstY = (values: number[]) => values[13];
        expect(firstY(risingPhones)).toBeLessThan(firstY(raisedPhones));
        expect(transitioning).not.toEqual(state);
        crowd.update(90, 1, .9, false, {}, 'jump');
        crowd.update(10, 1, .9, false, {}, 'phone_lights', undefined, { previousReaction: 'still', reactionElapsed: .3, rhythmSeconds: 5 });
        expect(snapshot()).toEqual(transitioning);
        expect(phoneState()).toEqual(risingPhones);
        crowd.update(10, 1, .9, false, {}, 'phone_lights');
        crowd.update(90, 1, .9, false, {}, 'jump');
        expect(phones.count).toBe(0);
        expect(snapshot()).not.toEqual(state);
        crowd.update(10, 1, .9, false, {}, 'phone_lights');
        expect(snapshot()).toEqual(state);
        crowd.update(8, 1, .9, true, {}, 'bounce');
        const reduced = snapshot();
        crowd.update(88, 1, .9, true, {}, 'bounce');
        expect(snapshot()).toEqual(reduced);
        for (const seconds of [0, .001, .1, 1, 3]) {
            crowd.update(seconds, 1, .9, false, {}, 'bounce');
            expect(meshes.every(mesh => Array.from(mesh.geometry.attributes.crowdMotion.array).every(Number.isFinite))).toBe(true);
        }
        const modes = () => meshes.flatMap(mesh => Array.from({ length: mesh.count }, (_, i) => Math.floor(mesh.geometry.attributes.crowdMotion.getX(i) % 16)));
        crowd.update(12, 1, 1, false, {}, 'applause');
        const clappers = meshes.flatMap(mesh => {
            const motion = mesh.geometry.attributes.crowdMotion;
            return Array.from({ length: mesh.count }, (_, i) => ({
                mode: Math.floor(motion.getX(i) % 16),
                phase: motion.getY(i) % 16,
                pace: motion.getZ(i),
            })).filter(fan => fan.mode === 3);
        });
        expect(clappers.length).toBeGreaterThan(40);
        expect(clappers.length).toBeLessThan(160);
        expect(new Set(clappers.map(fan => fan.phase)).size).toBeGreaterThan(20);
        expect(new Set(clappers.map(fan => fan.pace)).size).toBeGreaterThan(20);
        expect(new Set(modes()).size).toBeGreaterThanOrEqual(3);
        const applause = snapshot();
        crowd.update(90, 1, .9, false, {}, 'jump');
        crowd.update(12, 1, 1, false, {}, 'applause');
        expect(snapshot()).toEqual(applause);
        crowd.update(12, 1, 1, false, {}, 'mosh_pit');
        expect(modes().filter(mode => mode === 8).length).toBeGreaterThan(3);
        expect(modes().filter(mode => mode === 8).length).toBeLessThan(40);
        const pit = snapshot();
        crowd.update(35, 1, 1, false, {}, 'crowd_surf', .5);
        expect(modes().filter(mode => mode === 9)).toHaveLength(1);
        expect(meshes.reduce((n, m) => n + m.count, 0)).toBe(160);
        const surfing = snapshot();
        crowd.update(12, 1, 1, false, {}, 'mosh_pit');
        expect(snapshot()).toEqual(pit);
        crowd.update(35, 1, 1, false, {}, 'crowd_surf', .5);
        expect(snapshot()).toEqual(surfing);
        crowd.update(35, 1, 1, true, {}, 'crowd_surf', .5);
        expect(modes().some(mode => mode >= 8)).toBe(false);
        crowd.update(35, 0, 1, false, {}, 'crowd_surf', .5);
        expect(meshes.every(mesh => mesh.count === 0)).toBe(true);
        crowd.dispose();
        disposeModel(scene);
        library.forEach(disposeModel);
    });
});
