// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { SKILL_TREE_DEFINITIONS } from '@/data/skillTree';
import { disposeModel } from '@/features/player-model/model';
import { STAGE_INSTRUMENTS, stageAssignment, type InstrumentId } from './instrumentCatalog';
import { Musician } from './performers';
import { stageJump } from './performanceAccents';
import { stageFlourish } from './stageFlourish';
import { buildInstrument, cymbalStrikeMotion, stringResonance, stringStrokePosition } from './instruments';
// Exercise both body frames in a DOM-enabled test environment.
const models: T.Object3D[] = [];
// Node Buffers and jsdom have different ArrayBuffer realms. Copy into the
// current test realm before GLTFLoader's instanceof ArrayBuffer check.
beforeAll(async () => { for (const name of ['casual', 'female-casual']) {
    const file = readFileSync(resolve(`public/gig-demo-3d/${name}.glb`));
    models.push((await new GLTFLoader().parseAsync(new Uint8Array(file).buffer as ArrayBuffer, '')).scene);
} });
describe('complete stage instrument coverage', () => {
    it('keeps cymbal accents within reach on both seated rigs', () => {
        for (const model of models) {
            const actor = new Musician(model, 'drums', [0, 0, 0], 0, undefined, undefined, 'rock_drums');
            actor.performanceSection = 'chorus';
            actor.sectionProgress = .05;
            actor.update(2, .9, false);
            const rig = actor.instrumentRig!;
            for (const [side, grip] of [['L', rig.left], ['R', rig.right]] as const) {
                const wrist = actor.bones.get(`Hand.${side}`)!.getWorldPosition(new T.Vector3());
                expect(wrist.distanceTo(grip.getWorldPosition(new T.Vector3()))).toBeLessThan(.13);
            }
            disposeModel(actor.root);
            disposeModel(rig.root);
        }
    });

    it('covers every instrument skill, tier, and displayed name', () => {
        const skills = SKILL_TREE_DEFINITIONS.filter(s => /^instruments_basic_/.test(s.slug));
        expect(skills).toHaveLength(98);
        expect(Object.keys(STAGE_INSTRUMENTS).sort()).toEqual(skills.map(s => s.slug.replace('instruments_basic_', '')).sort());
        for (const skill of skills) {
            const id = skill.slug.replace('instruments_basic_', '');
            for (const tier of ['basic', 'professional', 'mastery'])
                expect(stageAssignment(`instruments_${tier}_${id}`).instrument).toBe(id);
            expect(stageAssignment(skill.display_name ?? '').instrument).toBe(id);
        }
    });
    it.each(Object.keys(STAGE_INSTRUMENTS) as InstrumentId[])('%s has a finite stage model, reachable grips and stable replay poses on two shipped outfit rigs', id => {
        for (const model of models) {
            const spec = STAGE_INSTRUMENTS[id], actor = new Musician(model, spec.role, [0, 0, 0], 0, undefined, undefined, id);
            const rig = actor.instrumentRig!;
            expect(rig.root.userData.instrumentId).toBe(id);
            // Handheld microphones belong to the wrist after the musician is rigged.
            const bounds = new T.Box3().setFromObject(spec.family === 'voice' ? actor.root.getObjectByName('playing-handheld-microphone')! : rig.root);
            expect(bounds.isEmpty()).toBe(false);
            expect(bounds.getSize(new T.Vector3()).length()).toBeLessThan(4.5);
            // Keep the existing threshold and exercise the extremes of the
            // shared bowed-string motion in addition to the original times.
            const times = ['viola', 'cello', 'upright_bass'].includes(id)
                ? [0, .5, 1.5, 2.17, 18.4] : [0, 2.17, 18.4];
            for (const t of times) {
                actor.update(t, .8, false);
                for (const bone of actor.bones.values())
                    expect(bone.matrixWorld.elements.every(Number.isFinite)).toBe(true);
                for (const [side, grip] of [['L', rig.left], ['R', rig.right]] as const) {
                    if (spec.family === 'voice' && side === 'L')
                        continue;
                    const distance = actor.bones.get(`Hand.${side}`)!.getWorldPosition(new T.Vector3()).distanceTo(grip.getWorldPosition(new T.Vector3()));
                    expect(distance, `${id} ${model.name} ${side} grip error ${distance} at ${t}s`).toBeLessThan(.13);
                }
            }
            actor.update(2.17, .8, false);
            const pose = rig.right.getWorldPosition(new T.Vector3());
            actor.update(88, .8, false);
            actor.update(2.17, .8, false);
            expect(rig.right.getWorldPosition(new T.Vector3())).toEqual(pose);
            actor.update(4, .8, true);
            const still = actor.bones.get('Hand.R')!.matrixWorld.toArray();
            actor.update(9, .8, true);
            expect(actor.bones.get('Hand.R')!.matrixWorld.toArray()).toEqual(still);
            disposeModel(actor.root);
            if (actor.equipment)
                disposeModel(actor.equipment);
        }
    });
    it.each(['acoustic_guitar', 'electric_guitar', 'bass_guitar'] as const)('%s keeps both hand centres in front of the instrument surface', id => {
        const role = id === 'bass_guitar' ? 'bass' : 'guitar';
        const actor = new Musician(models[0], role, [0, 0, 0], 0, undefined, undefined, id);
        const rig = actor.instrumentRig!;
        const instrument = rig.left.parent!;
        for (const t of [0, 2.17, 18.4, 48]) {
            actor.update(t, .9, false);
            const left = instrument.worldToLocal(actor.bones.get('Hand.L')!.getWorldPosition(new T.Vector3()));
            const right = instrument.worldToLocal(actor.bones.get('Hand.R')!.getWorldPosition(new T.Vector3()));
            const leftForearm = instrument.worldToLocal(actor.bones.get('LowerArm.L')!.getWorldPosition(new T.Vector3()));
            const rightForearm = instrument.worldToLocal(actor.bones.get('LowerArm.R')!.getWorldPosition(new T.Vector3()));
            expect(left.z, `${id} fretting hand surface clearance`).toBeGreaterThan(id === 'acoustic_guitar' ? .22 : id === 'bass_guitar' ? .20 : .205);
            expect(right.z, `${id} picking hand surface clearance`).toBeGreaterThan(id === 'acoustic_guitar' ? .34 : .30);
            expect(leftForearm.z, `${id} fretting forearm clearance`).toBeGreaterThan(id === 'acoustic_guitar' ? .12 : .105);
            expect(rightForearm.z, `${id} picking forearm clearance`).toBeGreaterThan(id === 'acoustic_guitar' ? .17 : .145);

            // Shipped casual fingers start at joint 2, other rigs start at 1.
            const firstKnuckleZ = (side: 'L' | 'R') => ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb']
                .map(name => actor.bones.get(`${name}1.${side}`) ?? actor.bones.get(`${name}2.${side}`))
                .filter((bone): bone is T.Bone => !!bone)
                .map(bone => instrument.worldToLocal(bone.getWorldPosition(new T.Vector3())).z);
            const leftKnuckles = firstKnuckleZ('L');
            const rightKnuckles = firstKnuckleZ('R');
            expect(leftKnuckles.length).toBeGreaterThan(0);
            expect(rightKnuckles.length).toBeGreaterThan(0);
            expect(Math.min(...leftKnuckles), `${id} fretting knuckle envelope clearance`)
                .toBeGreaterThan(id === 'acoustic_guitar' ? .14 : .13);
            expect(Math.min(...rightKnuckles), `${id} picking knuckle envelope clearance`)
                .toBeGreaterThan(id === 'acoustic_guitar' ? .25 : id === 'bass_guitar' ? .21 : .22);
        }
        disposeModel(actor.root);
    });

    it('renders player-crafted guitar shape and colour on the normal stage instrument rig', () => {
        const rig = buildInstrument(
            'electric_guitar',
            '#ab713d',
            null,
            {
                instrumentName: 'Phase 6 Razor',
                instrumentKind: 'electric_guitar',
                shapeId: 'razor',
                shapeName: 'Razor',
                colour: '#e11d48',
                finalQuality: 93,
            },
        );
        const body = rig.root.getObjectByName('instrument-body') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
        expect(body).toBeTruthy();
        expect(body.material.color.getHexString()).toBe('e11d48');
        const instrument = body.parent!;
        expect(instrument.userData.luthieryInstrument).toMatchObject({
            instrumentName: 'Phase 6 Razor',
            shapeId: 'razor',
            colour: '#e11d48',
            finalQuality: 93,
        });
        const bounds = new T.Box3().setFromObject(body);
        expect(bounds.isEmpty()).toBe(false);
        expect(bounds.getSize(new T.Vector3()).x).toBeGreaterThan(.25);
        disposeModel(rig.root);
    });

    it('rebounds promptly after a drum stroke and returns towards the head', () => {
        const rig = buildInstrument('rock_drums');
        const height = (t: number) => { rig.animate(t, 1, false); return rig.right.position.y; };
        // Right hand contacts at .25s, rebounds after .12s, then returns.
        const contact = height(.25);
        expect(height(.37)).toBeGreaterThan(contact + .08);
        expect(height(.749)).toBeCloseTo(contact, 2);
        rig.animate(20, 1, true);
        const still = rig.right.position.clone();
        rig.animate(50, 1, true);
        expect(rig.right.position).toEqual(still);
        disposeModel(rig.root);
    });
    it('never targets the absent centre tom on a jazz kit during fills', () => {
        const rig = buildInstrument('jazz_drums');
        for (let t = 6.4; t < 8; t += .025) {
            rig.animate(t, 1, false);
            for (const stick of rig.tools) {
                const target = stick.userData.strikeTarget as T.Vector3;
                expect(target).toBeTruthy();
                expect(Math.abs(target.x)).toBeGreaterThan(.1);
            }
        }
        disposeModel(rig.root);
    });

    it.each(['rock_drums', 'jazz_drums', 'electronic_drums'] as const)('%s always has two visible sticks outside the palms', id => {
        const actor = new Musician(models[0], 'drums', [0, 0, 0], 0, undefined, undefined, id);
        actor.update(8, .9, false);
        const sticks = actor.instrumentRig!.tools.filter(tool => tool.name.startsWith('playing-stick'));
        expect(sticks).toHaveLength(2);
        for (const stick of sticks) {
            expect(stick.visible).toBe(true);
            expect(stick.position.z).toBeGreaterThanOrEqual(.05);
            const bounds = new T.Box3().setFromObject(stick);
            expect(bounds.isEmpty()).toBe(false);
            expect(bounds.getSize(new T.Vector3()).length()).toBeGreaterThan(.35);
            expect(stick.getObjectByName('playing-stick-shaft')).toBeTruthy();
            expect(stick.getObjectByName('playing-stick-tip')).toBeTruthy();
        }
        expect(sticks.map(stick => stick.parent)).toEqual([
            actor.instrumentRig!.root,
            actor.instrumentRig!.root,
        ]);
        for (const [index, side] of ['L', 'R'].entries()) {
            const hand = actor.bones.get(`Hand.${side}`)!;
            const distance = sticks[index].getWorldPosition(new T.Vector3())
                .distanceTo(hand.getWorldPosition(new T.Vector3()));
            expect(distance, `${id} ${side} stick grip must stay beside the hand`).toBeLessThan(.12);
            expect(sticks[index].userData.followsHand).toBe(true);
            expect(sticks[index].userData.handSide).toBe(side);
        }
        disposeModel(actor.root);
        if (actor.equipment) disposeModel(actor.equipment);
    });

    it('retains combined instrument and vocal duties and safely handles unknown labels', () => {
        expect(stageAssignment('Bass Guitar / Backing Vocals')).toMatchObject({ instrument: 'bass_guitar', role: 'bass', vocal: 'backing' });
        expect(stageAssignment('Lead Vocals + Acoustic Guitar')).toMatchObject({ instrument: 'acoustic_guitar', role: 'guitar', vocal: 'lead' });
        expect(stageAssignment('Bassoon')).toMatchObject({ instrument: 'bassoon', role: 'woodwind' });
        expect(stageAssignment('unknown')).toMatchObject({ instrument: null, role: 'other' });
        const actor = new Musician(models[0], 'bass', [0, 0, 0], 0, undefined, undefined, 'bass_guitar', 'backing');
        expect(actor.equipment?.children.length).toBeGreaterThan(0);
        expect(actor.instrumentRig?.root.parent).toBe(actor.root);
    });
});

it('rings only cymbals selected by the strike schedule and settles after contact', () => {
    expect(Math.abs(cymbalStrikeMotion('rock_drums', .7, .03, 1))).toBeGreaterThan(.01);
    expect(cymbalStrikeMotion('rock_drums', -.52, .03, 1)).toBe(0);
    expect(cymbalStrikeMotion('rock_drums', .7, 1, 1)).toBe(0);
    expect(cymbalStrikeMotion('rock_drums', .7, .03, 0)).toBe(0);
    expect(Math.abs(cymbalStrikeMotion('electronic_drums', .7, .03, 1))).toBeLessThan(Math.abs(cymbalStrikeMotion('rock_drums', .7, .03, 1)));
    const rig = buildInstrument('rock_drums');
    const cymbal = rig.root.children.find(o => o.name === 'playing-cymbal' && o.position.x === .7)!;
    rig.animate(.03, 1, false);
    expect(cymbal.rotation.z).toBeCloseTo(cymbalStrikeMotion('rock_drums', .7, .03, 1));
    rig.animate(.03, 1, true);
    expect(cymbal.rotation.z).toBe(0);
    disposeModel(rig.root);
});

it('animates anchored electric strings only during active picking', () => {
    expect(stringResonance(.04, false, 0, 0)).toBe(0);
    expect(stringResonance(3.2 / 8, false, 0, 1)).toBe(0);
    expect(stringResonance(.04, true, 1, 1)).toBe(0);
    const rig = buildInstrument('electric_guitar');
    const string = rig.root.getObjectByName('instrument-string-0') as T.Mesh;
    const rest = Array.from(string.geometry.attributes.position.array);
    rig.animate(.04, 1, false);
    const playing = Array.from(string.geometry.attributes.position.array);
    expect(playing).not.toEqual(rest);
    const positions = string.geometry.attributes.position;
    const maxY = Math.max(...rest.filter((_, i) => i % 3 === 1));
    for (let i = 0; i < positions.count; i++) {
        if (Math.abs(Math.abs(rest[i * 3 + 1]) - maxY) < .00001) expect(positions.getX(i)).toBeCloseTo(rest[i * 3], 5);
    }
    rig.animate(.04, 1, true);
    expect(Array.from(positions.array)).toEqual(rest);
    disposeModel(rig.root);
});


it('maintains a continuous guitar stroke across subdivision boundaries', () => {
    for (let step=1;step<=64;step++) {
        const time=step/8;
        expect(stringStrokePosition(time-.000001,false)).toBeCloseTo(stringStrokePosition(time,false),4);
    }
    expect(stringStrokePosition(.1,false)).toBeGreaterThan(.8);
    expect(stringStrokePosition(.23,false)).toBeLessThan(0);
});

it('keeps guitar grips and a planted crouch finite during expressive jumps', () => {
    for (const model of models) {
        const actor = new Musician(model,'guitar',[0,0,0],0,undefined,undefined,'electric_guitar');
        actor.performanceSection='chorus';
        actor.sectionProgress=.5;
        const rig=actor.instrumentRig!;
        const pose=(t:number)=>{
            actor.performanceAccent=stageJump(t,.19);
            actor.root.position.y=actor.performanceAccent.lift;
            actor.update(t,.9,false);
            for (const [side,grip] of [['L',rig.left],['R',rig.right]] as const) {
                const wrist=actor.bones.get(`Hand.${side}`)!.getWorldPosition(new T.Vector3());
                expect(wrist.distanceTo(grip.getWorldPosition(new T.Vector3()))).toBeLessThan(.17);
            }
            return actor.bones.get('Hips')!.matrixWorld.toArray();
        };
        const first=pose(.115);
        pose(.45);
        pose(.85);
        expect(pose(.115)).toEqual(first);
        disposeModel(actor.root);
        if(actor.equipment) disposeModel(actor.equipment);
    }
});


it('keeps guitar flourishes finite and resets instrument tilt on backward seeks', () => {
    for (const model of models) {
        const actor = new Musician(model,'guitar',[0,0,0],0,undefined,undefined,'electric_guitar');
        actor.performanceSection='chorus';
        actor.sectionProgress=.5;
        const rig=actor.instrumentRig!;
        const pose=(t:number)=>{
            actor.stageFlourish=stageFlourish(t,t,0,.95,'guitar','chorus',.5,'Heavy Metal',true);
            actor.update(t,.9,false);
            for (const [side,grip] of [['L',rig.left],['R',rig.right]] as const) {
                const wrist=actor.bones.get(`Hand.${side}`)!.getWorldPosition(new T.Vector3());
                expect(wrist.distanceTo(grip.getWorldPosition(new T.Vector3()))).toBeLessThan(.19);
            }
            return rig.left.parent!.quaternion.toArray();
        };
        const first=pose(11.4);
        pose(20.46);
        pose(25);
        expect(pose(11.4)).toEqual(first);
        disposeModel(actor.root);
        if(actor.equipment) disposeModel(actor.equipment);
    }
});

it('animates the actual wind controls and resets them without moving the support grips',()=>{
    for(const [id,name,axis] of [['trumpet','playing-valve-0','y'],['alto_sax','playing-wind-key-0','z'],['flute','playing-wind-key-0','z']] as const){
        const rig=buildInstrument(id);
        const control=rig.root.getObjectByName(name)!;
        expect(control).toBeDefined();
        rig.animate(0,0,true);
        const rest=control.position[axis];
        const grips=[rig.left.position.toArray(),rig.right.position.toArray()];
        rig.animate(.5,1,false);
        expect(control.position[axis]).toBeLessThan(rest);
        expect([rig.left.position.toArray(),rig.right.position.toArray()]).toEqual(grips);
        rig.animate(7,1,false);
        expect(control.position[axis]).toBeCloseTo(rest);
        rig.animate(.5,1,false);
        expect(control.position[axis]).toBeLessThan(rest);
        rig.animate(20,1,true);
        expect(control.position[axis]).toBeCloseTo(rest);
        disposeModel(rig.root);
    }
    const trombone=buildInstrument('trombone');
    expect(trombone.root.getObjectByName('playing-valve-0')).toBeUndefined();
    const slide=trombone.root.getObjectByName('playing-slide')!;
    trombone.animate(.4,0,false);
    const rest=slide.position.z;
    trombone.animate(.8,0,false);
    expect(slide.position.z).toBe(rest);
    disposeModel(trombone.root);
});
