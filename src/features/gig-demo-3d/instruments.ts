import { bowedInstrument, bowContact } from './bowPhrasing';
import { windControlKind, windControl, windSlide } from './windPhrasing';
import { bassPluckCue } from './bassPhrasing';
import { keyboardPhrase, drumGripRebound } from './handPhrasing';
import { instrumentFinish, equipmentBump } from './instrumentSurfaceDetail';
import { LUTHIERY_BODY_PATHS } from "@/features/luthiery/bodyShapes";
import * as T from 'three';
import { batchStaticMeshes, box, cylinder, rod, matte, metal, buildGuitar, buildHandInstrument } from './stage';
import { STAGE_INSTRUMENTS, type InstrumentId, type PlayingStyle } from './instrumentCatalog';
import { fretPosition, smoothMotion } from './performanceMotion';
import { continuousStringStroke } from './performanceAccents';
import type { ResolvedInstrumentSkinVisual } from '@/features/instrument-skins/instrumentSkin';
import type { LuthieryInstrumentVisual } from '@/features/luthiery/luthieryInstrument';
type Point = [
    number,
    number,
    number
];
export interface InstrumentRig {
    root: T.Group;
    left: T.Object3D;
    right: T.Object3D;
    family: PlayingStyle;
    stationary: boolean;
    seated: boolean;
    tools: T.Object3D[];
    animate: (seconds: number, energy: number, reduced: boolean) => void;
}
/** Aim the stick up at high cymbals while keeping the seated wrist within reach. */
export function kitWristTarget(target: T.Vector3, lift: number) {
    const high = smoothMotion((target.y - 1.12) / .34);
    return new T.Vector3(target.x * (.72 - .24 * high), target.y + lift - .32 * high, target.z - .37 - .26 * high);
}

/** Shared strike schedule for grip targets and cymbal resonance. */
export function kitStrikeTarget(id: InstrumentId, t: number, sign: number): T.Vector3 {
    const barTime = ((t % 8) + 8) % 8;
    const fill = smoothMotion((barTime - 6.35) / .35) * (1 - smoothMotion((barTime - 7.85) / .15));
    const beatIndex = Math.floor(t * 2) % 16;
    const fillStep = Math.floor(Math.max(0, barTime - 6.35) * 5);
    let target: T.Vector3;
    if (fill > .05) {
        const fillTargets = sign === 1
            ? [new T.Vector3(.29, 1.12, .8), new T.Vector3(id === 'jazz_drums' ? .29 : 0, 1.12, id === 'jazz_drums' ? .8 : 1), new T.Vector3(.68, .86, .79), new T.Vector3(.7, 1.46, 1)]
            : [new T.Vector3(-.39, .94, .43), new T.Vector3(-.52, 1.04, .38), new T.Vector3(.29, 1.12, .8), new T.Vector3(-.75, 1.3, .65)];
        target = fillTargets[fillStep % fillTargets.length].clone();
    } else if (sign === 1) {
        target = (beatIndex === 0 || beatIndex === 8)
            ? new T.Vector3(.7, 1.46, 1)
            : new T.Vector3(.29, 1.12, .8);
    } else {
        target = (beatIndex === 4 || beatIndex === 12)
            ? new T.Vector3(-.52, 1.04, .38)
            : new T.Vector3(-.39, .94, .43);
    }
    return target;
}

export function cymbalStrikeMotion(id: InstrumentId, x: number, t: number, energy: number) {
    if (!Number.isFinite(t) || t < 0 || !Number.isFinite(energy) || energy <= 0) return 0;
    let vibration = 0;
    for (const sign of [1, -1]) {
        const phase = sign === 1 ? 0 : .25;
        const latest = Math.floor((t - phase) * 2) / 2 + phase;
        for (const strike of [latest, latest - .5]) {
            const age = t - strike;
            if (strike < 0 || age < 0 || age > .65 || Math.abs(kitStrikeTarget(id, strike, sign).x - x) > .01) continue;
            vibration += Math.sin(age * 48) * Math.exp(-age * 8) * (1 - smoothMotion((age - .5) / .15));
        }
    }
    return vibration * Math.min(1, energy) * (id === 'electronic_drums' ? .005 : .045);
}
/** Shared rhythmic envelope for hand motion and string resonance. */
export function stringPickingMotion(t: number, bass: boolean) {
    t = Number.isFinite(t) ? Math.max(0, t) : 0;
    if(bass)return bassPluckCue(t);
    const subdivision = 8;
    const step = Math.floor(t * subdivision) % 16;
    const phrase = Math.floor(t * subdivision / 16);
    const pattern = [1, .55, .82, 0, .72, .46, .92, .38, 1, 0, .68, .5, .86, .42, .96, .58];
    const pulse = Math.sin((t * subdivision % 1) * Math.PI);
    const accent = pattern[step] * (phrase % 4 === 3 && step >= 12 ? 1.12 : 1);
    const direction = step % 2 === 0 ? 1 : -1;
    return { pulse, accent, direction, step, fraction: t * subdivision % 1 };
}
/** The same stroke trajectory drives grip position and wrist rotation. */
export function stringStrokePosition(t: number, bass: boolean) {
    const time = Number.isFinite(t) ? Math.max(0,t) : 0;
    const subdivision = bass ? 4 : 8;
    const step = Math.floor(time*subdivision);
    const cue = stringPickingMotion(time,bass);
    // Bass is a short finger pluck and release, not a full chord strum.
    if (bass) { const pluck=bassPluckCue(time); return pluck.pluck>0 ? pluck.direction*pluck.pluck : 0; }
    let previousEnd = 0;
    for (let i=1;i<=Math.min(step,16);i++) {
        const previous = stringPickingMotion((step-i+.5)/subdivision,bass);
        if (previous.accent > 0) {
            previousEnd = previous.direction*Math.min(1,previous.accent);
            break;
        }
    }
    return continuousStringStroke(cue.direction,cue.accent,cue.fraction,previousEnd,bass);
}
export function stringResonance(t: number, bass: boolean, index: number, energy: number) {
    const { accent, fraction } = stringPickingMotion(t, bass);
    if (!Number.isFinite(energy) || energy <= 0 || accent === 0 || (bass && index !== bassPluckCue(t).stringIndex)) return 0;
    const attack = smoothMotion(fraction / .12);
    const decay = (1 - smoothMotion((fraction - .12) / .88)) * Math.exp(-fraction * 2);
    return Math.sin(fraction * Math.PI * 8 + index * .7) * attack * decay * accent * Math.min(1, energy) * (bass ? .007 : .004);
}
const marker = (root: T.Object3D, name: string, position: Point) => { const point = new T.Object3D(); point.name = name; point.position.set(...position); root.add(point); return point; };

function applyElectricInstrumentSkin(root: T.Group, skin?: ResolvedInstrumentSkinVisual | null) {
    if (!skin) return;
    const body = root.getObjectByName('instrument-body') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> | undefined;
    const guard = root.getObjectByName('instrument-pickguard') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> | undefined;
    if (body?.material?.isMeshStandardMaterial) body.material.color.set(skin.bodyColor);
    if (guard?.material?.isMeshStandardMaterial) guard.material.color.set(skin.pickguardColor);
    root.traverse(object => {
        if (!(object instanceof T.Mesh) || object === body || object === guard) return;
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
            const mat = material as T.MeshStandardMaterial;
            if (mat.isMeshStandardMaterial && mat.metalness > .55) mat.color.set(skin.hardwareColor);
        }
    });
    if (skin.designKey === 'solid') return;
    const ink = new T.MeshStandardMaterial({ color: skin.secondaryColor, roughness: .34, metalness: .08, side: T.DoubleSide });
    const addPlate = (width: number, height: number, x: number, y: number, rotation = 0) => {
        const plate = new T.Mesh(new T.PlaneGeometry(width, height), ink);
        plate.position.set(x, y, .151); plate.rotation.z = rotation; plate.name = 'instrument-skin-graphic'; root.add(plate); return plate;
    };
    if (skin.designKey === 'two_tone') {
        const accent = new T.Mesh(new T.CircleGeometry(.19, 40), ink);
        accent.scale.set(1.25, .72, 1); accent.position.set(-.04, -.18, .151); accent.name = 'instrument-skin-graphic'; root.add(accent);
    } else if (skin.designKey === 'sunburst') {
        const centre = new T.Mesh(new T.CircleGeometry(.205, 48), ink);
        centre.scale.set(1.15, 1.42, 1); centre.position.set(0, -.04, .151); centre.name = 'instrument-skin-graphic'; root.add(centre);
    } else if (skin.designKey === 'racing_stripes') {
        addPlate(.055, .62, -.055, -.04, -.04); addPlate(.055, .62, .045, -.04, -.04);
    } else if (skin.designKey === 'checker') {
        const size = .072;
        for (let row = 0; row < 5; row++) for (let col = 0; col < 5; col++) if ((row + col) % 2 === 0) addPlate(size, size, -.145 + col * size, -.27 + row * size);
    } else if (skin.designKey === 'union_jack') {
        // Flag panel sized like the sunburst centre so it never overhangs the body.
        const white = new T.MeshStandardMaterial({ color: skin.pickguardColor, roughness: .34, metalness: .04, side: T.DoubleSide });
        const panel = new T.Group(); panel.name = 'instrument-skin-graphic'; panel.position.set(0, -.04, .151); root.add(panel);
        const w = .44, h = .56;
        const bar = (bw: number, bh: number, mat: T.Material, rot = 0, z = 0) => {
            const m = new T.Mesh(new T.PlaneGeometry(bw, bh), mat); m.rotation.z = rot; m.position.z = z; m.name = 'instrument-skin-graphic'; panel.add(m);
        };
        const diag = Math.atan2(h, w), len = Math.hypot(w, h) * .92;
        bar(len, .07, white, diag, 0); bar(len, .07, white, -diag, 0);
        bar(len, .025, ink, diag, .0004); bar(len, .025, ink, -diag, .0004);
        bar(w * .96, .1, white, 0, .0008); bar(.1, h * .96, white, 0, .0008);
        bar(w * .96, .06, ink, 0, .0012); bar(.06, h * .96, ink, 0, .0012);
    } else if (skin.designKey === 'lightning') {
        const shape = new T.Shape();
        shape.moveTo(-.035, .27); shape.lineTo(.10, .08); shape.lineTo(.025, .08); shape.lineTo(.13, -.25); shape.lineTo(-.08, -.02); shape.lineTo(0, -.02); shape.closePath();
        const bolt = new T.Mesh(new T.ShapeGeometry(shape), ink); bolt.position.set(-.03, -.02, .151); bolt.rotation.z = -.13; bolt.name = 'instrument-skin-graphic'; root.add(bolt);
    } else if (skin.designKey === 'flames') {
        for (const [x, height, lean] of [[-.13,.32,-.08],[-.04,.42,.04],[.055,.34,-.03],[.13,.27,.08]] as const) {
            const shape = new T.Shape();
            shape.moveTo(-.045, -.20); shape.bezierCurveTo(-.055, -.04, -.01, height * .22, lean, height); shape.bezierCurveTo(.045, height * .18, .07, -.05, .045, -.20); shape.closePath();
            const flame = new T.Mesh(new T.ShapeGeometry(shape), ink); flame.position.set(x, -.12, .151); flame.scale.set(.7, .7, 1); flame.name = 'instrument-skin-graphic'; root.add(flame);
        }
    }
}

function luthieryBodyShape(shapeId: string) {
    const path = LUTHIERY_BODY_PATHS[shapeId] ?? LUTHIERY_BODY_PATHS['double-cut'];
    const tokens = path.match(/[MLCZ]|-?\d+(?:\.\d+)?/g) ?? [];
    const shape = new T.Shape();
    // Rotate the horizontal workbench body into the stage's vertical neck axis.
    const point = (x: number, y: number) => [(y - 114.5) * .006, (x - 91) * .006] as const;
    let i = 0;
    while (i < tokens.length) {
        const command = tokens[i++];
        if (command === 'Z') { shape.closePath(); continue; }
        if (command === 'M' || command === 'L') {
            const p = point(Number(tokens[i++]), Number(tokens[i++]));
            if (command === 'M') shape.moveTo(...p); else shape.lineTo(...p);
        } else if (command === 'C') {
            const a = point(Number(tokens[i++]), Number(tokens[i++]));
            const b = point(Number(tokens[i++]), Number(tokens[i++]));
            const c = point(Number(tokens[i++]), Number(tokens[i++]));
            shape.bezierCurveTo(...a, ...b, ...c);
        }
    }
    return shape;
}

function applyLuthieryInstrumentVisual(root: T.Group, visual?: LuthieryInstrumentVisual | null) {
    if (!visual) return;
    const body = root.getObjectByName('instrument-body') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> | undefined;
    if (!body) return;
    const previous = body.geometry;
    body.geometry = new T.ExtrudeGeometry(luthieryBodyShape(visual.shapeId), {
        depth: .095,
        bevelEnabled: true,
        bevelSegments: 3,
        steps: 1,
        bevelSize: .025,
        bevelThickness: .025,
        curveSegments: 16,
    });
    previous.dispose();
    if (body.material?.isMeshStandardMaterial) body.material.color.set(visual.colour);
    // Generic oval pickguards can protrude beyond V/offset/compact bodies.
    const guard = root.getObjectByName('instrument-pickguard');
    if (guard) guard.visible = false;
    const spec = visual.buildSpec ?? {};
    const parts = spec.parts && typeof spec.parts === 'object' ? spec.parts as Record<string, unknown> : {};
    const option = (slot: string) => {
        const value = parts[slot];
        return typeof value === 'string' ? value : value && typeof value === 'object' ? String((value as Record<string, unknown>).optionId ?? '') : '';
    };
    const finish = String(spec.finishId ?? '');
    if (finish === 'finish-natural') body.material.color.set(option('body').includes('mahogany') ? '#74452f' : option('body').includes('korina') ? '#a67849' : '#9a6949');
    const finishDetail = instrumentFinish(finish);
    body.material.roughness = finishDetail.roughness;
    if (body.material instanceof T.MeshPhysicalMaterial) {
        body.material.clearcoat = finishDetail.clearcoat;
        body.material.clearcoatRoughness = finishDetail.clearcoatRoughness;
    }
    const neck = root.getObjectByName('instrument-neck') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> | undefined;
    if (neck) {
        neck.material.color.set(option('neck').includes('mahogany') ? '#74452f' : '#c4935d');
        neck.scale.x = option('neck') === 'neck-slim-maple' ? .9 : option('neck') === 'neck-chunky-mahogany' ? 1.1 : 1;
    }
    const board = root.getObjectByName('fretboard') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> | undefined;
    if (board) board.material.color.set(['fret-macassar', 'fret-richlite'].includes(option('fretboard')) || option('fretboard').includes('ebony') ? '#211f23' : option('fretboard').includes('maple') ? '#c89a62' : '#56372b');
    const single = ['elec-single', 'elec-alnico', 'elec-jazz', 'elec-noiseless', 'elec-bass-pj'].includes(option('electronics'));
    const p90 = ['elec-p90', 'elec-p90-set'].includes(option('electronics'));
    root.traverse(object => {
        if (object.name === 'instrument-inlay') object.visible = option('fretboard') !== 'fret-ebony-clean';
        if (!(object instanceof T.Mesh) || !object.name.startsWith('instrument-pickup-')) return;
        const material = object.material as T.MeshStandardMaterial;
        material.color.set(option('electronics') === 'elec-boutique' ? '#b58a3e' : single || p90 ? '#e7dfca' : '#111318');
        object.scale.y = single ? .6 : p90 ? .8 : 1;
    });
    for (const object of root.children) {
        if (!(object instanceof T.Mesh) || !object.name.startsWith('instrument-hardware-')) continue;
        (object.material as T.MeshStandardMaterial).color.set(['hw-black', 'hw-black-chrome'].includes(option('hardware')) ? '#111318' : ['hw-gold', 'hw-brass'].includes(option('hardware')) ? '#b58a3e' : option('hardware') === 'hw-aged' ? '#8f9189' : '#bdc2cb');
    }
    root.userData.luthieryInstrument = {
        instrumentName: visual.instrumentName,
        shapeId: visual.shapeId,
        shapeName: visual.shapeName,
        colour: visual.colour,
        finalQuality: visual.finalQuality,
    };
}

/** Stage-sized, locally generated instruments. Grip markers drive the same IK as the avatar preview. */
export function buildInstrument(id: InstrumentId, colour = '#ab713d', skin?: ResolvedInstrumentSkinVisual | null, luthiery?: LuthieryInstrumentVisual | null): InstrumentRig {
    const spec = STAGE_INSTRUMENTS[id], root = new T.Group();
    root.name = `instrument-${id}`;
    root.userData.instrumentId = id;
    const chrome = metal('#adb8c0'), brass = metal('#c9a151', .26), black = matte('#171b22', .44), ivory = matte('#e8debf', .51);
    const wood = new T.MeshPhysicalMaterial({ color: colour, roughness: .34, clearcoat: .72, clearcoatRoughness: .22 });
    const darkWood = matte('#482d22', .55), head = matte('#d8cfb7', .74);
    const stickWood = new T.MeshStandardMaterial({
        color: '#dfb47a',
        roughness: .4,
        emissive: '#3a2415',
        emissiveIntensity: .08,
    });
    let cymbalSurface: T.MeshStandardMaterial | null = null;
    const tools: T.Object3D[] = [];
    const moving: ((t: number, energy: number) => void)[] = [];
    let l: Point = [.23, 1.1, .4], r: Point = [-.23, 1.1, .4], seated = false;
    const ellipsoid = (g: T.Object3D, scale: Point, p: Point, mat: T.Material) => { const m = new T.Mesh(new T.SphereGeometry(1, 24, 16), mat); m.scale.set(...scale); m.position.set(...p); g.add(m); return m; };
    const tube = (g: T.Object3D, points: Point[], radius: number, mat: T.Material) => { const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p))); const m = new T.Mesh(new T.TubeGeometry(path, 32, radius, 8, false), mat); g.add(m); return m; };
    const bell = (g: T.Object3D, p: Point, radius: number, length: number, axis: 'y' | 'z' = 'z') => {
        const geometry = new T.LatheGeometry([new T.Vector2(.018, 0), new T.Vector2(.024, length * .4), new T.Vector2(radius * .5, length * .83), new T.Vector2(radius, length)], 28);
        const mesh = new T.Mesh(geometry, brass);
        mesh.material.side = T.DoubleSide;
        if (axis === 'z')
            mesh.rotation.x = Math.PI / 2;
        mesh.position.set(...p);
        g.add(mesh);
        const rim = new T.Mesh(new T.TorusGeometry(radius, .004, 8, 28), brass);
        rim.position.set(p[0], p[1] + (axis === 'y' ? length : 0), p[2] + (axis === 'z' ? length : 0));
        if (axis === 'y')
            rim.rotation.x = Math.PI / 2;
        g.add(rim);
    };
    const stand = (g: T.Object3D, x: number, z: number, height: number) => { rod(g, [x, 0, z], [x, height, z], .016, chrome); for (let i = 0; i < 3; i++)
        rod(g, [x, .25, z], [x + Math.cos(i * 2.094) * .22, .03, z + Math.sin(i * 2.094) * .22], .012, chrome); };
    const drum = (g: T.Object3D, x: number, y: number, z: number, radius: number, depth: number, shell: T.Material = wood) => {
        cylinder(g, radius, radius * .94, depth, [x, y - depth / 2, z], shell, 28);
        cylinder(g, radius + .01, radius + .01, .025, [x, y, z], chrome, 28);
        cylinder(g, radius - .012, radius - .012, .013, [x, y + .016, z], head, 28);
        for (let i = 0; i < 8; i++) {
            const a = i * Math.PI / 4;
            rod(g, [x + Math.cos(a) * radius, y - .025, z + Math.sin(a) * radius], [x + Math.cos(a) * radius, y - depth + .04, z + Math.sin(a) * radius], .009, chrome);
        }
    };
    const keys = (g: T.Object3D, width: number, y: number, z: number, n = 28) => { for (let i = 0; i < n; i++) {
        const x = -width / 2 + (i + .5) * width / n;
        const key = box(g, [width / n * .94, .026, .22], [x, y, z], ivory);
        if (spec.family === 'keys') {
            key.userData.animated = true;
            key.name = `playing-key-${i}`;
            moving.push((t, e) => {
                const left=keyboardPhrase(t,'L',e),right=keyboardPhrase(t,'R',e);
                const nearest=(value:number)=>Math.max(0,Math.min(n-1,Math.floor((value+width/2)/(width/n))));
                const press=y<1.1?Math.max(nearest(left.keyX)===i?left.press:0,nearest(right.keyX)===i?right.press:0):0;
                key.position.y = y - press*.011;
            });
        }
        if (![2, 6].includes(i % 7))
            box(g, [width / n * .6, .034, .13], [x + width / n * .5, y + .029, z + .045], black);
    } };
    const strings = (g: T.Object3D, count: number, from: Point, to: Point, spread: number) => { for (let i = 0; i < count; i++) {
        const dx = (i / (count - 1) - .5) * spread;
        rod(g, [from[0] + dx, from[1], from[2]], [to[0] + dx, to[1], to[2]], .001, chrome);
    } };
    const pluckedBody = (g: T.Object3D, variant: string, radius = .23) => {
        if (variant === 'banjo') {
            const m = cylinder(g, radius, radius, .09, [0, 0, .03], chrome, 40);
            m.rotation.x = Math.PI / 2;
            const skin = cylinder(g, radius * .94, radius * .94, .011, [0, 0, .085], head, 40);
            skin.rotation.x = Math.PI / 2;
        }
        else if (['balalaika', 'shamisen'].includes(variant)) {
            if (variant === 'shamisen')
                box(g, [.4, .35, .1], [0, 0, .035], ivory);
            else {
                const s = new T.Shape();
                s.moveTo(-.3, -.21);
                s.lineTo(.3, -.21);
                s.lineTo(0, .3);
                s.closePath();
                g.add(new T.Mesh(new T.ExtrudeGeometry(s, { depth: .08, bevelEnabled: true, bevelSize: .014, bevelThickness: .012, bevelSegments: 2, steps: 1 }), wood));
            }
        }
        else {
            const s = new T.Shape();
            s.moveTo(0, .33);
            s.bezierCurveTo(-radius * .8, .33, -radius * .8, .17, -radius * .59, .08);
            s.bezierCurveTo(-radius * .52, -.02, -radius * 1.45, -.07, -radius, -.26);
            s.bezierCurveTo(-radius * .66, -.39, radius * .66, -.39, radius, -.26);
            s.bezierCurveTo(radius * 1.45, -.07, radius * .52, -.02, radius * .59, .08);
            s.bezierCurveTo(radius * .8, .17, radius * .8, .33, 0, .33);
            const body = new T.Mesh(new T.ExtrudeGeometry(s, { depth: .1, bevelEnabled: true, bevelSegments: 3, bevelSize: .018, bevelThickness: .012, steps: 1, curveSegments: 16 }), wood);
            g.add(body);
            const hole = new T.Mesh(new T.CircleGeometry(.071, 24), black);
            hole.position.set(0, .045, .12);
            if (variant !== 'bowed')
                g.add(hole);
            else
                hole.geometry.dispose();
            const rosette = new T.Mesh(new T.TorusGeometry(.078, .005, 8, 32), ivory);
            rosette.position.copy(hole.position);
            if (variant !== 'bowed')
                g.add(rosette);
            else
                rosette.geometry.dispose();
            if (['oud', 'biwa', 'mandolin', 'bouzouki', 'charango'].includes(variant))
                ellipsoid(g, [radius, .3, .13], [0, -.04, 0], darkWood);
            if (variant === 'dobro') {
                const disc = cylinder(g, .14, .14, .012, [0, -.08, .135], chrome, 32);
                disc.rotation.x = Math.PI / 2;
                for (let i = 0; i < 12; i++)
                    box(g, [.06, .008, .006], [Math.sin(i) * .08, -.08 + Math.cos(i) * .08, .146], black);
            }
        }
        box(g, [.075, .67, .045], [0, .59, .075], darkWood).name = 'fretboard';
        box(g, [.12, .18, .052], [0, .99, .07], wood);
        const n = variant === '12_string_guitar' ? 12 : variant === 'bowed' ? 4 : variant === 'banjo' ? 5 : ['ukulele', 'bass_guitar'].includes(variant) ? 4 : ['balalaika', 'shamisen'].includes(variant) ? 3 : variant === 'charango' ? 10 : variant === 'sitar' ? 13 : 6;
        strings(g, n, [0, -.2, .13], [0, 1.07, .112], .057);
        box(g, [.18, .028, .035], [0, -.2, .125], darkWood);
        if (variant !== 'bowed')
            for (let i = 0; i < 15; i++)
                rod(g, [-.039, .28 + i * .039, .104], [.039, .28 + i * .039, .104], .0018, chrome);
        for (let i = 0; i < n; i++)
            cylinder(g, .009, .009, .05, [(i % 2 ? 1 : -1) * .079, .94 + Math.floor(i / 2) * .022, .065], ivory, 8).rotation.z = Math.PI / 2;
        if (variant === 'sitar') {
            ellipsoid(g, [.13, .14, .14], [0, .76, -.04], wood);
            for (let i = 0; i < 9; i++)
                rod(g, [-.05, .3 + i * .06, .07], [-.105, .3 + i * .06, .07], .008, ivory);
        }
    };
    if (spec.family === 'strum') {
        const electric = id === 'electric_guitar' || id === 'bass_guitar';
        const g = electric ? buildGuitar(id === 'bass_guitar') : new T.Group();
        if (!electric) {
            pluckedBody(g, id);
            g.scale.setScalar(['ukulele', 'charango', 'mandolin'].includes(id) ? .47 : id === 'sitar' ? .78 : .67);
            g.name = 'instrument';
        }
        if (electric) {
            const body = g.getObjectByName('instrument-body') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
            body.material.color.set(skin?.bodyColor || luthiery?.colour || colour);
            applyElectricInstrumentSkin(g, skin);
            // The crafted body silhouette/paint are part of the immutable build.
            // Apply them after optional store skins so the selected instrument
            // remains recognisably the player's custom Luthiery build.
            applyLuthieryInstrumentVisual(g, luthiery);
        }
        // Keep the instrument body in front of the torso. The previous .16 depth
        // could put acoustic/electric bodies inside broader player-model chests.
        const compact = g.scale.x < .5;
        const tilt = compact ? .035 : -.30;
        const yaw = electric || compact ? 0 : .045;
        g.position.set(compact ? -.07 : -.14, 1.10, compact ? .29 : electric ? .18 : .17);
        g.rotation.set(tilt, yaw, -1.01);
        root.add(g);
        // Keep wrist centres on the audience side of the strings/body. Acoustic
        // instruments have a deeper body, so their picking hand needs more space.
        const bass = id === 'bass_guitar';
        const acoustic = !electric;
        const leftRestZ = acoustic ? .18 : .17;
        const rightRestZ = acoustic ? .335 : .298;
        const left = marker(g, 'grip-left', [.015, .71, leftRestZ]);
        // The wrist sits above the strings. The thumb and pick extend to the contact point.
        const wristX = -.045;
        const right = marker(g, 'grip-right', [wristX, .03, rightRestZ]);
        if (['electric_guitar', 'bass_guitar', 'acoustic_guitar'].includes(id)) {
            marker(g, 'strap-upper-anchor', [-.16, .24, .035]);
            marker(g, 'strap-lower-anchor', [0, -.32, .035]);
            if (electric) marker(g, 'cable-output-anchor', [.13, -.27, .055]);
        }
        const vibratingStrings = electric ? g.children.filter(o => o.name.startsWith('instrument-string-')) : [];
        moving.push((t, e) => {
            vibratingStrings.forEach((string, index) => {
                if (!(string instanceof T.Mesh)) return;
                const rest = string.userData.stringRestPositions as number[];
                const position = string.geometry.attributes.position;
                const length = bass ? Math.hypot(1.3, .03) : Math.hypot(1.17, .03);
                const displacement = stringResonance(t, bass, index, e);
                for (let vertex = 0; vertex < position.count; vertex++) {
                    const y = rest[vertex * 3 + 1];
                    const u = T.MathUtils.clamp(y / length + .5, 0, 1);
                    position.setX(vertex, rest[vertex * 3] + Math.sin(Math.PI * u) * displacement);
                }
                position.needsUpdate = true;
            });
            const { pulse, accent } = stringPickingMotion(t, bass);
            const stroke = stringStrokePosition(t, bass);
            left.position.y = .71 + (fretPosition(t, bass) - .71) * e;
            left.position.x = .015 + (Math.cos(t * .72) * .009 + Math.sin(t * 1.37) * .004) * e;
            left.position.z = leftRestZ + Math.sin(t * .58 + .8) * .004 * e;
            const bassCue=bass?bassPluckCue(t):null;
            const stringReach=bassCue?(bassCue.stringIndex-1.5)*.018*bassCue.pluck:0;
            right.position.x = wristX + (stroke * (bass ? .035 : .105)+stringReach) * e;
            right.position.y = .03 + (stroke * (bass ? .009 : .021) + pulse * accent * .009) * e;
            right.position.z = rightRestZ + (Math.sin(t * .9) * .006 + pulse * accent * .005) * e;
            g.rotation.y = yaw + (Math.sin(t * .55) * .018 + Math.sin(t * .21 + 1.4) * .01) * e;
            g.rotation.x = tilt + Math.cos(t * .7) * .009 * e;
            g.rotation.z = -1.01 + (Math.sin(t * 1.05) * (bass ? .025 : .045) + stroke * .012) * e;
        });
        return finish(left, right);
    }
    if (spec.family === 'bow' || spec.family === 'upright') {
        const upright = spec.family === 'upright', erhu = id === 'erhu', size = id === 'upright_bass' ? 1.38 : id === 'cello' ? 1.02 : id === 'viola' ? .48 : .42;
        const g = new T.Group();
        root.add(g);
        if (erhu) {
            const body = cylinder(g, .065, .065, .15, [0, 0, 0], wood, 6);
            body.rotation.x = Math.PI / 2;
            box(g, [.024, .85, .025], [0, .4, .01], darkWood);
            strings(g, 2, [0, -.03, .08], [0, .83, .05], .01);
        }
        else {
            pluckedBody(g, 'bowed', .23);
            const hole = g.children.find(o => o instanceof T.Mesh && o.geometry instanceof T.CircleGeometry);
            hole?.removeFromParent();
            for (const x of [-.095, .095])
                tube(g, [[x - .02, -.13, .12], [x, -.08, .12], [x, .05, .12], [x + .02, .12, .12]], .006, black);
        }
        g.scale.setScalar(erhu ? 1 : size);
        // The new string-local bow/neck targets extended farther forward and
        // lower than the previously reachable wrists on both shipped rigs.
        // Move the instrument itself (not just its grip markers) toward the
        // player. Keep the cello's endpin on the floor and the bow in contact.
        const bodyX = upright ? .1 : id === 'viola' ? .17 : .19;
        const bodyY = upright ? (id === 'upright_bass' ? .68 : id === 'cello' ? .53 : .43) : 1.4;
        const bodyZ = erhu ? .38 : id === 'upright_bass' ? .22 : upright ? .28 : id === 'viola' ? .21 : .25;
        g.position.set(bodyX, bodyY, bodyZ);
        if (!upright)
            g.rotation.set(Math.PI / 2, 0, -.9);
        else
            rod(root, [bodyX, 0, bodyZ], [bodyX, .35, bodyZ], .009, chrome);
        l = upright ? [.13, id === 'upright_bass' ? 1.35 : 1.06, .44] : [.42, 1.37, .48];
        r = upright ? [-.12, id === 'upright_bass' ? 1.1 : .79, .44] : [-.1, 1.43, .4];
        seated = id === 'cello' || erhu;
        const bow = new T.Group();
        bow.name = 'playing-bow';
        root.add(bow);
        if (upright)
            tools.push(bow);
        if(bowedInstrument(id)){
            g.name='bowed-string-body';
            const length=bowContact(id,0,0).length;
            rod(bow,[0,0,.025],[length,0,.025],.005,darkWood);
            rod(bow,[.03,0,0],[length-.015,0,0],.002,ivory);
            box(bow,[.045,.018,.028],[.025,0,.012],black);
            rod(bow,[length-.015,0,0],[length,0,.025],.004,darkWood);
            moving.push((t,e)=>{
                const cue=bowContact(id,t,e);
                g.updateMatrix();
                const contact=new T.Vector3(...cue.contact).applyMatrix4(g.matrix);
                const axis=new T.Vector3(1,0,0).applyQuaternion(g.quaternion);
                bow.quaternion.copy(g.quaternion);
                bow.position.copy(contact).addScaledVector(axis,-cue.length*cue.stroke);
                right.position.copy(bow.position).add(new T.Vector3(.015,0,.035).applyQuaternion(bow.quaternion));
                left.position.set(...cue.neck).applyMatrix4(g.matrix);
            });
        } else {
            rod(bow, [-.29, 0, 0], [.29, 0, 0], .006, darkWood);
            rod(bow, [-.28, -.012, .007], [.28, -.012, .007], .002, ivory);
            moving.push((t,e) => { bow.position.set(r[0] + (upright ? 0 : .16) + Math.sin(t * 3) * .09*e, r[1], r[2]); });
        }
    }
    else if (spec.family === 'harp') {
        const kora = id === 'kora';
        if (kora) {
            ellipsoid(root, [.25, .26, .23], [.05, .68, .4], wood);
            rod(root, [.05, .58, .41], [.05, 1.66, .41], .028, darkWood);
            for (let i = 0; i < 21; i++)
                rod(root, [(i / 20 - .5) * .31, .7, .58], [.05, 1 + i * .03, .43], .001, chrome);
        }
        else {
            rod(root, [-.43, .08, .6], [-.43, 1.75, .6], .037, wood);
            rod(root, [-.43, .08, .6], [.48, 1.39, .6], .065, wood);
            tube(root, [[-.43, 1.75, .6], [-.06, 1.7, .6], [.2, 1.39, .6], [.48, 1.39, .6]], .04, wood);
            for (let i = 0; i < 28; i++) {
                const x = -.39 + i * .03;
                rod(root, [x, .14 + (x + .39) * 1.43, .6], [x, 1.62 - (x + .39) * .22, .6], .001, i % 7 === 0 ? matte('#ad3b35') : chrome);
            }
        }
        l = [.24, 1.14, .54];
        r = [-.18, 1.07, .52];
    }
    else if (spec.family === 'steel') {
        const wide = id === 'guzheng', g = new T.Group();
        root.add(g);
        box(g, [wide ? 1.65 : 1.1, .12, .35], [0, .91, .48], wood);
        strings(g, wide ? 21 : 10, [-.48, .985, .35], [.48, .985, .64], .11);
        for (const x of [-.48, .48])
            for (const z of [.34, .62])
                rod(g, [x, 0, z], [x, .87, z], .021, chrome);
        if (wide)
            for (let i = 0; i < 21; i++)
                box(g, [.016, .032, .025], [-.5 + i * .048, .99, .39 + i * .009], ivory);
        if (id === 'pedal_steel')
            for (let i = 0; i < 4; i++) {
                rod(g, [-.3 + i * .15, .05, .31], [-.3 + i * .15, .85, .31], .006, chrome);
                box(g, [.06, .02, .18], [-.3 + i * .15, .04, .3], black);
            }
        l = [.3, 1.02, .44];
        r = [-.27, 1.02, .44];
        seated = !wide;
    }
    else if (spec.family === 'keys') {
        const grand = ['classical_piano', 'jazz_piano', 'harpsichord'].includes(id), organ = /organ/.test(id), acoustic = grand || organ || id === 'celesta';
        box(root, [1.4, .16, grand ? .85 : .47], [0, .88, grand ? .72 : .53], acoustic ? wood : black);
        keys(root, 1.3, .986, .4, 35);
        if (grand) {
            box(root, [1.4, .15, .9], [0, .85, 1.1], wood);
            const lid = box(root, [1.42, .035, 1.25], [0, 1.25, 1.01], wood);
            lid.rotation.x = -.38;
            rod(root, [.55, .94, 1.36], [.55, 1.41, 1.36], .011, darkWood);
        }
        if (organ || ['mellotron', 'celesta', 'wurlitzer'].includes(id))
            box(root, [1.38, .65, .34], [0, .5, .65], wood);
        if (organ) {
            keys(root, 1.25, 1.14, .62);
            for (let i = 0; i < 9; i++)
                box(root, [.016, .025, .11], [-.36 + i * .09, 1.23, .77], i % 2 ? ivory : black);
        }
        if (id === 'pipe_organ')
            for (let i = 0; i < 13; i++) {
                const h = .75 + Math.abs(i - 6) * .11;
                rod(root, [-.62 + i * .103, 1.15, .97], [-.62 + i * .103, 1.15 + h, .97], .034, chrome);
            }
        if (!grand && !organ) {
            for (let i = 0; i < 12; i++)
                cylinder(root, .011, .011, .021, [-.53 + i * .095, 1.01, .68], chrome, 8);
            box(root, [.14, .013, .06], [.36, 1.008, .68], matte(id === 'digital_synth' ? '#65cdbb' : '#485b7f'));
        }
        for (const x of [-.59, .59])
            rod(root, [x, 0, .63], [x, .85, .63], .027, chrome);
        if (id === 'vocoder') {
            rod(root, [.58, .94, .69], [.4, 1.47, .35], .012, chrome);
            root.add(buildHandInstrument('vocals'));
            root.children[root.children.length - 1].position.set(.4, 1.47, .35);
        }
        // Aim the wrist just behind the key centre so the fingers can reach the pressed key.
        l = [.24, 1.03, .36];
        r = [-.24, 1.03, .36];
    }
    else if (spec.family === 'kit') {
        seated = true;
        const electronic = id === 'electronic_drums', jazz = id === 'jazz_drums';
        if (!electronic) {
            const kick = new T.Group();
            kick.rotation.x = Math.PI / 2;
            kick.position.set(0, .38, .95);
            root.add(kick);
            drum(kick, 0, 0, 0, jazz ? .3 : .4, .4);
        }
        for (const [x, y, z, rad] of [[-.39, .92, .43, .23], [.29, 1.1, .8, .19], [.68, .85, .79, .27], ...(!jazz ? [[0, 1.12, 1, .21]] : [])]) {
            drum(root, x, y, z, rad, electronic ? .045 : .23, electronic ? black : wood);
            stand(root, x, z, y - .25);
        }
        for (const [x, y, z, rad] of [[-.75, 1.3, .65, .3], [.7, 1.46, 1, .34], [-.52, 1.04, .38, .2]]) {
            stand(root, x, z, y);
            if (!electronic && !cymbalSurface) {
                cymbalSurface = brass.clone();
                cymbalSurface.roughness = .38;
                cymbalSurface.bumpMap = equipmentBump('cymbal');
                cymbalSurface.bumpScale = .00065;
            }
            const cymbal = cylinder(root, rad * .2, rad, .035, [x, y, z], electronic ? black : cymbalSurface!, 32);
            cymbal.name = 'playing-cymbal';
            moving.push((t, e) => {
                const ring = cymbalStrikeMotion(id, x, t, e);
                cymbal.rotation.z = ring;
                cymbal.rotation.x = ring * .35;
            });
        }
        if (electronic) {
            rod(root, [-.7, .6, .8], [.7, .6, .8], .022, chrome);
            box(root, [.2, .07, .16], [-.78, 1.08, .77], black);
        }
        l = [.22, 1.02, .4];
        r = [-.32, .98, .3];
    }
    else if (spec.family === 'handDrum' || spec.family === 'mallets') {
        if (id === 'cajon') {
            box(root, [.42, .49, .38], [0, .245, .17], wood);
            seated = true;
            l = [.15, .49, .34];
            r = [-.15, .49, .34];
        }
        else if (['marimba', 'vibraphone', 'xylophone', 'glockenspiel', 'gamelan'].includes(id)) {
            const bars = id === 'glockenspiel' ? 18 : 25, width = id === 'marimba' ? 1.7 : 1.35;
            for (let i = 0; i < bars; i++) {
                const x = -width / 2 + i * width / bars, len = .47 - i * .009;
                box(root, [width / bars * .88, .035, len], [x, .94, .53], ['vibraphone', 'glockenspiel'].includes(id) ? chrome : darkWood);
                if (id !== 'glockenspiel')
                    cylinder(root, .022, .022, .55 - i * .011, [x, .64, .56], id === 'vibraphone' ? chrome : brass, 10);
            }
            for (const x of [-width * .43, width * .43])
                rod(root, [x, 0, .52], [x, .9, .52], .025, chrome);
            l = [.27, 1.04, .43];
            r = [-.27, 1.04, .43];
            if (id === 'gamelan') {
                const gong = cylinder(root, .24, .24, .025, [.8, 1.24, .74], brass, 32);
                gong.rotation.x = Math.PI / 2;
                stand(root, .8, .75, 1.5);
            }
        }
        else {
            const count = ['tabla', 'timpani', 'latin_percussion'].includes(id) ? 2 : 1;
            for (let i = 0; i < count; i++) {
                const x = count === 2 ? (i - .5) * .53 : 0, y = id === 'tabla' ? .76 : 1, rad = id === 'taiko' ? .39 : id === 'timpani' ? .32 : id === 'snare' ? .24 : .21;
                if (id === 'steelpan') {
                    const pan = new T.Mesh(new T.SphereGeometry(rad, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), brass);
                    pan.rotation.x = Math.PI;
                    pan.position.set(x, y, .52);
                    root.add(pan);
                    for (let k = 0; k < 10; k++)
                        ellipsoid(root, [.038, .005, .047], [x + Math.cos(k) * .13, y - .045, .52 + Math.sin(k) * .13], chrome);
                }
                else
                    drum(root, x, y, .52, rad, id === 'snare' ? .17 : id === 'tabla' ? .34 : .6);
                stand(root, x, .52, y - .3);
                if (id === 'tabla')
                    cylinder(root, .055, .055, .01, [x, y + .025, .52], black, 24);
                if (id === 'african_drums')
                    cylinder(root, .1, .17, .25, [x, .27, .52], wood, 20);
            }
            l = [.19, id === 'tabla' ? .84 : 1.09, .52];
            r = [-.19, l[1], .52];
            seated = id === 'tabla';
        }
    }
    else if (spec.family === 'bellows') {
        const small = id === 'concertina', g = new T.Group();
        g.position.set(0, 1.18, .32);
        root.add(g);
        g.name = 'playing-bellows';
        for (let i = 0; i < 12; i++)
            box(g, [.014, small ? .21 : .35, small ? .18 : .22], [-.16 + i * .03, 0, 0], i % 2 ? darkWood : black);
        for (const x of [-.24, .24]) {
            box(g, [.14, small ? .23 : .39, small ? .2 : .25], [x, 0, .012], wood);
            for (let i = 0; i < 8; i++) {
                if (small || x < 0)
                    cylinder(g, .008, .008, .018, [x, (i - 3.5) * .025, .15], ivory, 8).rotation.x = Math.PI / 2;
                else
                    box(g, [.12, .025, .015], [x, (i - 3.5) * .044, .145], i % 3 ? ivory : black);
            }
        }
        moving.push(t => { g.scale.x = 1 + Math.sin(t * 2) * .12; });
        l = [.24, 1.18, .49];
        r = [-.24, 1.18, .49];
    }
    else if (spec.family === 'brass') {
        const low = ['tuba', 'euphonium', 'sousaphone', 'french_horn'].includes(id), g = new T.Group();
        g.position.set(0, 1.46, .23);
        root.add(g);
        marker(g,'wind-mouthpiece-anchor',[0,0,0]);
        if (low) {
            const size = id === 'sousaphone' ? .45 : id === 'tuba' ? .29 : id === 'euphonium' ? .22 : .18;
            const loop = new T.Mesh(new T.TorusGeometry(size, .029, 10, 48), brass);
            loop.position.set(0, -size, .12);
            g.add(loop);
            tube(g, [[0, 0, 0], [.07, -.08, .1], [size, -size, .12], [size, 0, .12]], .027, brass);
            bell(g, [size, -.01, .12], id === 'sousaphone' ? .26 : .16, .28, 'y');
            l = [.15, 1.19, .38];
            r = [-.13, 1.23, .4];
        }
        else {
            const length = id === 'trombone' ? .72 : id === 'cornet' ? .3 : .4;
            tube(g, [[0, 0, 0], [.04, -.06, .11], [.04, -.06, length], [.1, -.06, length], [.1, -.06, .1]], .015, brass);
            bell(g, [.04, -.04, length - .05], id === 'flugelhorn' ? .13 : .095, .2);
            l = [.12, 1.35, .42];
            r = [-.07, 1.34, id === 'trombone' ? .49 : .44];
            if (id === 'trombone') {
                const slide = new T.Group();
                slide.name = 'playing-slide';
                g.add(slide);
                tube(slide, [[.1, -.07, .15], [.1, -.07, .7], [.15, -.07, .7], [.15, -.07, .15]], .01, chrome);
                moving.push((t,e) => { slide.position.z = -.1 + windSlide(t,e); });
            }
        }
        if(id!=='trombone') for (let i = 0; i < 3; i++) {
            const valveX=low ? .12 : .09, valveY=low?-.19:-.05, valveZ=.12+i*.05;
            cylinder(g,.013,.013,.07,[valveX,valveY,valveZ],chrome,12);
            if(windControlKind(id,spec.family)==='valve'){
                const cap=cylinder(g,.017,.017,.012,[valveX,valveY+.045,valveZ],chrome,12);
                cap.name='playing-valve-'+i;cap.userData.animated=true;
                moving.push((t,e)=>{cap.position.y=valveY+.045-.012*windControl(t,e,'valve',i);});
            }
        }
    }
    else if (spec.family === 'flute' || spec.family === 'reed' || spec.family === 'drone') {
        const g = new T.Group();
        g.position.set(0, 1.49, .2);
        root.add(g);
        if(spec.family!=='drone' && id!=='ewi')marker(g,'wind-mouthpiece-anchor',[0,0,0]);
        const sax = /sax/.test(id), transverse = spec.family === 'flute', len = id === 'piccolo' ? .31 : id === 'bassoon' || id === 'didgeridoo' ? 1.06 : id === 'bari_sax' ? .77 : id === 'tenor_sax' ? .62 : .48;
        if (sax && id !== 'soprano_sax') {
            tube(g, [[0, 0, 0], [.04, -.1, .1], [.08, -len, .2], [.08, -len + .05, .34], [.08, -len + .23, .37]], .022, brass);
            bell(g, [.08, -len + .15, .37], .095, .17, 'y');
        }
        else if (transverse)
            rod(g, [0, 0, 0], [len, -.04, .11], .013, id === 'piccolo' ? darkWood : chrome);
        else
            rod(g, [0, 0, 0], [id === 'didgeridoo' ? .15 : .02, -len, .28], id === 'didgeridoo' ? .04 : .018, ['ewi'].includes(id) ? ivory : darkWood);
        if(windControlKind(id,spec.family)==='key') for (let i = 0; i < 8; i++) {
            const f = (i + 1) / 10;
            const p: Point = transverse ? [len * f, -.04 * f, .11 * f + .017] : sax && id!=='soprano_sax' ? [.04+.04*f,-len*f,.1+.1*f+.024] : [.025, -len * f, .28 * f + .018];
            const key = cylinder(g, .009, .009, .009, p, chrome, 10);
            key.rotation.x = Math.PI / 2;
            key.name='playing-wind-key-'+i;key.userData.animated=true;
            moving.push((t,e)=>{key.position.z=p[2]-.006*windControl(t,e,'key',i);});
        }
        l = transverse ? [Math.min(.42, len * .83), 1.45, .27] : [.04, 1.31, .32];
        r = transverse ? [.09, 1.44, .23] : [.02, 1.12, .4];
    }
    else if (spec.family === 'mouth') {
        if (id === 'harmonica') {
            box(root, [.13, .035, .04], [0, 1.46, .25], chrome);
            for (let i = 0; i < 10; i++)
                box(root, [.008, .016, .008], [-.052 + i * .011, 1.46, .274], black);
        }
        else
            for (let i = 0; i < 11; i++)
                rod(root, [-.16 + i * .03, 1.49, .28], [-.16 + i * .03, 1.49 - (.14 + i * .019), .28], .012, wood);
        l = [.09, 1.41, .28];
        r = [-.09, 1.41, .28];
    }
    else if (spec.family === 'pipes') {
        ellipsoid(root, [.19, .17, .13], [-.15, 1.14, .32], wood);
        for (let i = 0; i < 3; i++)
            rod(root, [-.23 + i * .06, 1.12, .29], [-.3 + i * .08, 1.78 + i * .055, .22], .016, darkWood);
        rod(root, [-.1, 1.2, .34], [0, 1.49, .2], .013, darkWood);
        rod(root, [-.02, 1.15, .39], [.06, .82, .5], .016, darkWood);
        l = [0, 1.12, .41];
        r = [.035, 1.07, .39];
        if (id === 'uilleann') {
            box(root, [.12, .21, .14], [.27, 1.03, .23], darkWood);
            seated = true;
        }
    }
    else if (spec.family === 'decks' || spec.family === 'pads' || spec.family === 'modular' || spec.family === 'theremin') {
        box(root, [1.2, .1, .5], [0, .92, .53], black);
        for (const x of [-.48, .48])
            rod(root, [x, 0, .5], [x, .88, .5], .022, chrome);
        if (spec.family === 'decks') {
            for (const x of [-.34, .34]) {
                cylinder(root, .2, .2, .021, [x, .99, .53], chrome, 36);
                cylinder(root, .18, .18, .01, [x, 1.01, .53], black, 36);
                cylinder(root, .052, .052, .011, [x, 1.018, .53], wood, 24);
                rod(root, [x + .16, 1.03, .68], [x + .09, 1.03, .43], .007, chrome);
            }
        }
        else if (spec.family === 'pads') {
            const n = id === 'push_launchpad' ? 8 : id === 'mpc' ? 4 : 3;
            for (let y = 0; y < n; y++)
                for (let x = 0; x < n; x++)
                    box(root, [.48 / n, .014, .33 / n], [-.26 + x * .55 / n, .986, .36 + y * .38 / n], matte(['#6ca9a2', '#bd7096', '#d3a86d'][(x + y) % 3]));
            box(root, [.23, .014, .09], [.31, .985, .64], matte('#82b6b0'));
        }
        else if (spec.family === 'modular') {
            box(root, [1.13, .4, .12], [0, 1.19, .74], darkWood);
            for (let i = 0; i < 8; i++) {
                box(root, [.125, .36, .025], [-.48 + i * .135, 1.19, .66], chrome);
                for (let j = 0; j < 4; j++)
                    cylinder(root, .009, .009, .02, [-.48 + i * .135, 1.06 + j * .07, .634], black, 8).rotation.x = Math.PI / 2;
                tube(root, [[-.48 + i * .135, 1.12, .63], [-.4 + i * .11, .98, .46], [.4 - i * .1, 1.24, .63]], .003, matte(['#b76565', '#d0b367', '#6995b2'][i % 3]));
            }
        }
        else {
            rod(root, [.46, .98, .54], [.46, 1.63, .54], .008, chrome);
            tube(root, [[-.4, 1.02, .5], [-.67, 1.02, .5], [-.67, 1.02, .75], [-.4, 1.02, .75]], .008, chrome);
        }
        l = spec.family === 'theremin' ? [.37, 1.47, .51] : spec.family === 'modular' ? [.25, 1.25, .61] : [.26, 1.04, .39];
        r = spec.family === 'theremin' ? [-.5, 1.18, .5] : [-.25, l[1], l[2]];
    }
    else if (spec.family === 'keytar') {
        const g = new T.Group();
        g.rotation.z = -.3;
        g.position.set(0, 1.08, .32);
        root.add(g);
        box(g, [.7, .1, .27], [0, 0, 0], wood);
        keys(g, .61, .071, 0, 18);
        box(g, [.33, .06, .1], [.48, 0, .07], black);
        l = [.35, 1.07, .33];
        r = [-.12, 1.15, .33];
    }
    else if (spec.family === 'frame') {
        const drumGroup = new T.Group();
        root.add(drumGroup);
        drum(drumGroup, 0, 0, 0, .19, .06);
        drumGroup.rotation.x = Math.PI / 2;
        drumGroup.position.set(.14, 1.22, .34);
        l = [.3, 1.25, .37];
        r = [.01, 1.2, .41];
    }
    else if (spec.family === 'thumb') {
        box(root, [.17, .22, .06], [0, 1.17, .34], wood);
        for (let i = 0; i < 15; i++)
            box(root, [.006, .07 + Math.abs(i - 7) * .008, .006], [-.07 + i * .01, 1.18, .376], chrome);
        l = [.065, 1.16, .4];
        r = [-.065, 1.16, .4];
    }
    else if (spec.family === 'voice') {
        const mic = buildHandInstrument('vocals');
        mic.name = 'playing-handheld-microphone';
        mic.position.set(-.025, 1.48, .27);
        root.add(mic);
        l = [.27, .86, .12];
        r = [-.025, 1.48, .27];
    }
    const left = marker(root, 'grip-left', l), right = marker(root, 'grip-right', r);
    if (['kit', 'mallets'].includes(spec.family))
        for (const [grip, sign] of [[left, 1], [right, -1]] as const) {
            const stick = new T.Group();
            stick.name = 'playing-stick';
            tools.push(stick);
            grip.add(stick);
            // Kit sticks use their group origin as the actual hand grip and point
            // along local +Z. This lets the performer place/aim them in stage space
            // without inheriting the imported avatar wrist's arbitrary local axes.
            if (spec.family === 'kit') {
                const shaft = rod(stick, [0, 0, .012], [0, 0, .47], .014, stickWood);
                shaft.name = 'playing-stick-shaft';
                const tip = ellipsoid(stick, [.018, .018, .03], [0, 0, .485], stickWood);
                tip.name = 'playing-stick-tip';
                stick.userData.shaftAxis = new T.Vector3(0, 0, 1);
                stick.userData.gripOffset = new T.Vector3(0, 0, 0);
            } else {
                const shaft = rod(stick, [0, .018, .03], [0, -.22, .39], .008, stickWood);
                shaft.name = 'playing-stick-shaft';
                stick.userData.shaftAxis = new T.Vector3(0, -.238, .36).normalize();
                stick.userData.gripOffset = new T.Vector3(0, .018, .03);
                ellipsoid(stick, [.025, .025, .025], [0, -.13, .19], id === 'vibraphone' ? head : ivory);
            }
            moving.push((t, e) => {
                const base = sign === 1 ? l[1] : r[1];
                const barTime = ((t % 8) + 8) % 8;
                const fill = smoothMotion((barTime - 6.35) / .35) * (1 - smoothMotion((barTime - 7.85) / .15));
                const stroke = t * Math.PI * 4 + (sign === 1 ? 0 : Math.PI);
                // Fast rebound after contact, then a controlled return to the head.
                const rebound = drumGripRebound(t,sign===1?'L':'R',1);
                const hit = spec.family === 'kit' ? rebound : Math.pow(Math.max(0, Math.sin(stroke)), .72);
                const accent = spec.family === 'kit' ? .13 + fill * .065 : .06 + fill * .025;
                grip.position.y = base + hit * accent * e;
                grip.position.x = (sign === 1 ? l[0] : r[0]) + Math.sin(t * 3.1 + sign) * (spec.family === 'kit' ? .045 : .022) * e;
                if (spec.family === 'kit') {
                    const target = kitStrikeTarget(id, t, sign);
                    stick.userData.strikeTarget = target;
                    const lift = .09 + hit * accent * e + (fill > .05 ? .035 * e : 0);
                    grip.position.copy(kitWristTarget(target, lift));
                }
            });
        }
    else if (!['voice', 'strum'].includes(spec.family) && !bowedInstrument(id))
        moving.push((t, e) => {
            const wind=spec.family==='brass'||spec.family==='flute'||spec.family==='reed'||spec.family==='drone';
            const amount = wind ? 0 : spec.family === 'handDrum' ? .065 : spec.family === 'keys' ? .009 : .025;
            left.position.y = l[1] + Math.sin(t * 4) * amount * e;
            right.position.y = r[1] + Math.cos(t * 4) * amount * e;
            if (spec.family === 'keys') {
                const lp=keyboardPhrase(t,'L',e),rp=keyboardPhrase(t,'R',e);
                left.position.x=lp.centre;right.position.x=rp.centre;
                left.position.y=l[1]-lp.press*.012;right.position.y=r[1]-rp.press*.012;
            }
            if (spec.family === 'bow' || spec.family === 'upright')
                right.position.x = r[0] + Math.sin(t * 3) * .09 * e;
            if (id === 'trombone')
                right.position.z = r[2] + windSlide(t,e);
        });
    if (seated && id !== 'cajon') {
        cylinder(root, .22, .22, .08, [0, .58, -.06], black, 24);
        stand(root, 0, -.06, .54);
    }
    return finish(left, right);
    function finish(left: T.Object3D, right: T.Object3D): InstrumentRig {
        // Static hardware is batched; grip-owned sticks and moving slides/bows remain independent.
        root.traverse(o => { if (!(o instanceof T.Mesh))
            return; let parent = o.parent; while (parent && parent !== root) {
            if (parent.name.startsWith('grip-') || parent.name.startsWith('playing-'))
                o.userData.animated = true;
            parent = parent.parent;
        } });
        batchStaticMeshes(root);
        if (['harp', 'handDrum', 'mallets', 'steel', 'modular', 'theremin'].includes(spec.family))
            root.position.z = -.12;
        return { root, left, right, family: spec.family, stationary: spec.stationary, seated, tools, animate: (seconds, energy, reduced) => { for (const move of moving)
                move(reduced ? 0 : seconds, reduced ? 0 : energy); root.updateWorldMatrix(true, true); } };
    }
}
