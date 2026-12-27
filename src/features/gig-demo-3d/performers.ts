import { songEndingPose, songEndingPlayingGain } from './songEnding';
import { soloSupportPose } from './soloSupport';
import { featuredFanGesture } from './featuredFanGesture';
import { windPosture, windFollowOffset } from './windPosture';
import { bassTechnique } from './bassTechniques';
import { drumGripRebound } from './handPhrasing';
import { buildAudienceContact } from './audienceContact';
import { planCrowdNeighbours, neighbourCheer, type NeighbourPair } from './crowdNeighbours';
import { performanceHem, sleeveCreases } from './garmentPerformance';
import { crowdDance, crowdDanceStyle, ordinaryCrowdDance } from './crowdDance';
import { performerExpression, expressionMorph, type ExpressionMorph } from './performerExpressions';
import { equipmentBump } from './instrumentSurfaceDetail';
import { finaleBowPitch, finaleAcknowledgement } from "./finalePose";
import { blendedCrowdHand, type CrowdPoseAnchors } from './crowdPoseAnchor';
import { reactionBlend, waveAmount, ease, featuredCrowdResponse, singerCrowdResponse, type CrowdTransition, individualCrowdBounce, performerBodyClock, crowdArrivalOffset } from './showMotion';
import { detailedCrowdArea, isTvStudioAudienceBlocked } from './venueAudience';
import { resolveTotpStudioStageGeometry } from './totpStudioGeometry';
import * as T from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { microphone } from './stage';
import { buildInstrument, kitWristTarget, stringStrokePosition, type InstrumentRig } from './instruments';
import { stageAssignment, type InstrumentId, type VocalRole } from './instrumentCatalog';
import { crowdAppearances, crowdMaterial, crowdMotion, localCrowdEnergy, CROWD_LIMIT, CROWD_VARIANTS } from './crowdAnimation';
import { circlePitPosition, circlePitSlots, crowdEventPlan, crowdSurfPose, crowdSurfSupport } from './crowdChoreography';
import { stageGait, stagePivotFoot, type StageTurn } from './stageLocomotion';
import type { PerformanceAccent } from './performanceAccents';
import { guitarSweep, singerFlourishTarget, type StageFlourish } from './stageFlourish';
import { drumPhrase } from './drumPhrases';
import { kneelGeometry } from './soloKneel';
import { secondaryMotion, blendHem } from './secondaryMotion';
import { stageCablePath, animateStrapSpans } from './instrumentSecondaryMotion';
import { performanceStyle } from './genrePerformance';
import { expressiveVocal, stickFlourish } from './expressivePerformance';
import { singalongPose } from './audienceInteraction';
import { phoneLight } from './phoneLights';
import { guitarTechnique, frettedStringDeflection } from './guitarTechniques';
import { singerGesture, smoothMotion, ensembleVocalPhrase, stageExpression, stageBlink, audienceSingerGesture, stageHairMotion, hoodieCordSway, skirtHemMotion, outerwearHemMotion, drumTransitionAccent, portableClothingClearance, sleeveBendWeight, sleeveRaiseWeight, pairedFootLock, stageWalkEnvelope } from './performanceMotion';
import { createVocalMouth } from './vocalFace';
import { applyInstrumentFingerPose, fingerEnvelopeBones, handContactPoint } from './instrumentHandPose';
import { seededRandom } from './config';
import { djBoothGripTargets } from './djBoothMotion';
import { visibleTattoosForPresentation } from '@/features/player-model/tattoos';
import { assemblePlayerModel, disposeModel, loadModelLibrary, requiredModelFiles } from '@/features/player-model/model';
import type { ModelLibrary } from '@/features/player-model/model';
import type { PlayerAppearance } from '@/features/player-model/appearance';
import type { AvatarVisualQuality } from '@/features/player-model/avatarVisualQuality';
import { buildProceduralGarment, type GarmentRigAnchor } from '@/features/clothing-preview/proceduralGarmentRenderer';
import { buildCuratedGarment, isCuratedClothing, isCuratedClothingRenderable, isAvatarV1HeadAccessory, loadOptionalCuratedGarments, requiredCuratedGarmentFiles } from '@/features/clothing-preview/curatedGarmentAssets';
import { curatedDonorSource, requiredCuratedDonorModelFiles } from '@/features/clothing-preview/curatedDonorGarments';
import type { ResolvedEquippedClothing } from '@/features/clothing-preview/equippedClothing';
import type { ResolvedInstrumentSkinVisual } from '@/features/instrument-skins/instrumentSkin';
import type { LuthieryInstrumentVisual } from '@/features/luthiery/luthieryInstrument';
import type { CrowdTuningOptions } from '@/features/gig-experience/viewer/engine/CrowdTuning';
import type { VenueProfile } from './venueProfile';
import type { ConcertPerformer, MerchCrowdSignal, PerformanceSection, StageRole } from './liveTypes';
import { crowdMerchChance, fanWearsBandMerch, type ResolvedMerchWearable } from '@/features/player-model/merchWearables';
/** Approximate torso route with fixed attachment endpoints and bounded clothing ease. */
/** Cable from output jack to the stage floor and a fixed offstage feed. */
/** Small stage backline cabinet with a low input patch point. */
/** Small deterministic woven grille texture, with speaker shadows. */
export function stageAmplifierGrille(bass: boolean) {
    const size = 64, data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const dx = (x + .5) / size - .5, dy = (y + .5) / size - .5;
        const radius = bass ? Math.min(Math.hypot(dx, dy - .23), Math.hypot(dx, dy + .23)) : Math.hypot(dx, dy);
        const shadow = 1 - T.MathUtils.smoothstep(radius, bass ? .19 : .32, bass ? .24 : .39);
        const weave = (x + y) % 2 === 0 ? 12 : -9;
        const shade = Math.round(91 - 24 * shadow + weave);
        data.set([shade, shade - 3, shade - 8, 255], (y * size + x) * 4);
    }
    const texture = new T.DataTexture(data, size, size, T.RGBAFormat);
    texture.colorSpace = T.SRGBColorSpace;
    texture.magFilter = T.LinearFilter;
    texture.minFilter = T.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    return texture;
}

type StageGearVisual = { role: 'amplifier' | 'accessory' | 'vocals_microphone'; name?: string; brand?: string; category?: string; subcategory?: string };

/** Only explicitly identified instrument wireless systems replace the guitar cable. */
export function hasInEarMonitoring(gear?: StageGearVisual[]) {
    return (gear ?? []).some(item => item.role === 'accessory' &&
        [item.category, item.subcategory].some(value =>
            /^(iem|in_ear_monitor|in_ear_monitors|in_ear_monitoring)$/.test((value ?? '').trim().toLowerCase().replace(/[ -]+/g, '_'))));
}

/** Attach in normalized avatar space before parenting to animated bones. */
export function attachInEarMonitoring(root: T.Object3D, head: T.Object3D, hips: T.Object3D) {
    root.updateWorldMatrix(true, true);
    const headCentre = root.worldToLocal(head.getWorldPosition(new T.Vector3()));
    const hipCentre = root.worldToLocal(hips.getWorldPosition(new T.Vector3()));
    const dark = new T.MeshStandardMaterial({ color: '#28292e', roughness: .66 });
    const earpieces: T.Mesh[] = [];
    for (const sign of [-1, 1]) {
        const ear = new T.Mesh(new T.SphereGeometry(1, 10, 8), dark);
        ear.name = sign < 0 ? 'iem-earpiece-right' : 'iem-earpiece-left';
        ear.scale.set(.012, .019, .014);
        ear.position.copy(headCentre).add(new T.Vector3(sign * .076, .075, .006));
        root.add(ear);
        root.updateWorldMatrix(true, true);
        head.attach(ear);
        earpieces.push(ear);
    }
    const pack = new T.Mesh(new T.BoxGeometry(.065, .085, .028), dark);
    pack.name = 'iem-receiver-pack';
    pack.position.copy(hipCentre).add(new T.Vector3(-.115, .045, -.125));
    root.add(pack);
    root.updateWorldMatrix(true, true);
    hips.attach(pack);
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(6 * 3), 3).setUsage(T.DynamicDrawUsage));
    const cable = new T.Line(geometry, new T.LineBasicMaterial({ color: '#24252a' }));
    cable.name = 'iem-monitor-cable';
    cable.frustumCulled = false;
    root.add(cable);
    return { earpieces, pack, cable };
}

export function updateInEarCable(root: T.Object3D, head: T.Object3D, monitor: ReturnType<typeof attachInEarMonitoring>) {
    const ears = monitor.earpieces.map(ear => root.worldToLocal(ear.getWorldPosition(new T.Vector3())));
    const neck = root.worldToLocal(head.getWorldPosition(new T.Vector3())).add(new T.Vector3(0, -.045, -.07));
    const pack = root.worldToLocal(monitor.pack.getWorldPosition(new T.Vector3()));
    const back = neck.clone().lerp(pack, .55);
    back.z = Math.min(neck.z, pack.z) - .015;
    const points = [ears[0], neck, ears[1], neck, back, pack];
    const positions = monitor.cable.geometry.getAttribute('position');
    points.forEach((point, i) => positions.setXYZ(i, point.x, point.y, point.z));
    positions.needsUpdate = true;
}

export function hasWirelessVocalMic(gear?: StageGearVisual[]) {
    return (gear ?? []).some(item => item.role === 'vocals_microphone' &&
        [item.category, item.subcategory].some(value =>
            /^(wireless_mic|wireless_microphone)$/.test((value ?? '').trim().toLowerCase().replace(/[ -]+/g, '_'))));
}

/** Add wireless transmitter housing and status light without moving the grip or capsule. */
export function decorateWirelessMicrophone(mic: T.Object3D) {
    const body = new T.Mesh(new T.CylinderGeometry(.026, .026, .065, 12),
        new T.MeshStandardMaterial({ color: '#272b30', roughness: .6 }));
    body.rotation.x = Math.PI / 2;
    body.position.z = .095;
    body.name = 'wireless-mic-transmitter';
    mic.add(body);
    const indicator = new T.Mesh(new T.BoxGeometry(.009, .003, .014),
        new T.MeshStandardMaterial({ color: '#65d59a', emissive: '#65d59a', emissiveIntensity: .6 }));
    indicator.position.set(0, .027, .095);
    indicator.name = 'wireless-mic-status';
    mic.add(indicator);
}

export function hasInstrumentWireless(gear?: StageGearVisual[]) {
    return (gear ?? []).some(item => item.role === 'accessory' &&
        [item.category, item.subcategory].some(value =>
            /^(wireless_guitar|wireless_bass|wireless_instrument)$/.test((value ?? '').trim().toLowerCase().replace(/[ -]+/g, '_'))));
}

export function buildInstrumentWirelessUnit(receiver: boolean) {
    const group = new T.Group();
    group.name = receiver ? 'instrument-wireless-receiver' : 'instrument-wireless-transmitter';
    const width = receiver ? .12 : .034;
    const body = new T.Mesh(new T.BoxGeometry(width, receiver ? .038 : .065, .025),
        new T.MeshStandardMaterial({ color: '#25262a', roughness: .72 }));
    group.add(body);
    const light = new T.Mesh(new T.SphereGeometry(.004, 8, 6),
        new T.MeshStandardMaterial({ color: '#65d59a', emissive: '#65d59a', emissiveIntensity: .7 }));
    light.position.set(width * .25, 0, .014);
    group.add(light);
    return group;
}

export function stageAmplifierStyle(gear: StageGearVisual | undefined, bass: boolean) {
    const label = [gear?.subcategory, gear?.name].filter(Boolean).join(' ').toLowerCase();
    if (/stadium|stack|half.stack/.test(label)) return { kind: 'stack', width: .65, height: .92, head: true };
    if (/tube.head|amp.head|valve.head/.test(label)) return { kind: 'head', width: .56, height: .65, head: true };
    if (/practice|compact|mini/.test(label)) return { kind: 'compact', width: .36, height: .36, head: false };
    if (/modeler|modeller|modeling|modelling/.test(label)) return { kind: 'modeler', width: .46, height: .42, head: false };
    return { kind: bass ? 'bass' : 'combo', width: bass ? .56 : .46, height: bass ? .65 : .48, head: false };
}

export function buildStageAmplifier(bass: boolean, gear?: StageGearVisual) {
    const group = new T.Group();
    group.name = 'playing-stage-amplifier';
    const style = stageAmplifierStyle(gear, bass);
    const { width, height } = style;
    group.userData.amplifierStyle = style.kind;
    const panelY = style.head ? height + .085 : height - .045;
    const cabinetSurface = new T.MeshStandardMaterial({ color: '#242326', roughness: .89, bumpMap: equipmentBump('cabinet'), bumpScale: .003 });
    if (style.head) {
        const head = new T.Mesh(new T.BoxGeometry(width * .86, .17, .26), cabinetSurface);
        head.name = 'amplifier-head';
        head.position.y = height + .085;
        group.add(head);
    }
    const cabinet = new T.Mesh(new T.BoxGeometry(width, height, .28), cabinetSurface);
    cabinet.position.y = height / 2;
    group.add(cabinet);
    const grille = new T.Mesh(new T.BoxGeometry(width - .055, height - .115, .012), new T.MeshStandardMaterial({ color: '#ffffff', map: stageAmplifierGrille(bass), roughness: 1 }));
    grille.position.set(0, height / 2 - .025, .145);
    group.add(grille);
    const panel = new T.Mesh(new T.BoxGeometry(width - .035, .065, .015), new T.MeshStandardMaterial({ color: '#807c70', roughness: .42, metalness: .5 }));
    panel.position.set(0, panelY, .145);
    group.add(panel);
    // Merge small dark hardware into one draw rather than one mesh per knob.
    const parts: T.BufferGeometry[] = [];
    for (let i = 0; i < 5; i++) {
        const knob = new T.CylinderGeometry(.012, .012, .018, 12);
        knob.rotateX(Math.PI / 2);
        knob.translate(width * (.08 + i * .075), panelY, .165);
        parts.push(knob);
    }
    const handle = new T.BoxGeometry(width * .38, .025, .045);
    handle.translate(0, height + (style.head ? .197 : .027), 0);
    parts.push(handle);
    for (const sign of [-1, 1]) {
        const mount = new T.BoxGeometry(.035, .035, .045);
        mount.translate(sign * width * .17, height + (style.head ? .182 : .012), 0);
        parts.push(mount);
    }
    const hardwareGeometry = mergeGeometries(parts, false);
    parts.forEach(part => part.dispose());
    if (hardwareGeometry) {
        const hardware = new T.Mesh(hardwareGeometry, new T.MeshStandardMaterial({ color: '#171719', roughness: .68 }));
        hardware.name = 'amplifier-knobs-and-handle';
        group.add(hardware);
    }
    const indicator = new T.Mesh(new T.SphereGeometry(.008, 8, 6), new T.MeshStandardMaterial({ color: '#d83b24', emissive: '#d83b24', emissiveIntensity: .7 }));
    indicator.name = 'amplifier-power-light';
    indicator.position.set(-width * .34, panelY, .162);
    group.add(indicator);
    const jack = new T.Object3D();
    jack.name = 'amplifier-input-anchor';
    jack.position.set(0, panelY, .16);
    group.add(jack);
    return group;
}

/** Compact generic effects board, kept in fixed stage equipment space. */
/** Replay-time pedal tap envelope; no gameplay or audio effects. */
export function pedalTap(seconds: number, enabled: boolean) {
    if (!enabled || !Number.isFinite(seconds)) return 0;
    const cycle = ((seconds % 16) + 16) % 16;
    return smoothMotion((cycle - 1) / .35) * (1 - smoothMotion((cycle - 1.65) / .35));
}

/** Only explicit effects categories or recognized effect subcategories qualify.
 * Unknown accessories must not be rendered as pedals. */
export function stagePedalStyles(gear: StageGearVisual[] | undefined, bass: boolean) {
    const fallback = bass ? ['#426552', '#a3a6a3'] : ['#b28737', '#526b91', '#a3a6a3'];
    const styles: { kind: string; colour: string }[] = [];
    const palette: [RegExp, string, string][] = [
        [/multi.effects|multifx|multi.fx/, 'multi-effects', '#343945'],
        [/overdrive|boost/, 'overdrive', '#527b45'],
        [/distortion|fuzz/, 'distortion', '#9a513b'],
        [/delay|echo/, 'delay', '#526b91'],
        [/reverb/, 'reverb', '#705b91'],
        [/compressor|compression/, 'compression', '#426552'],
        [/chorus|flanger|phaser|modulation/, 'modulation', '#3c8182'],
        [/tuner/, 'tuner', '#a3a6a3'],
        [/wah|expression/, 'expression', '#353539'],
    ];
    for (const item of gear ?? []) {
        if (item.role !== 'accessory') continue;
        const category = (item.category ?? '').toLowerCase().trim();
        const subcategory = (item.subcategory ?? '').toLowerCase().trim();
        const explicit = /^(effects|effect|pedal|effects.pedal|effect.pedal|multi.effects)$/.test(category);
        const subMatch = palette.find(([pattern]) => pattern.test(subcategory));
        if (!explicit && !subMatch && !/^(pedal|effects.pedal|effect.pedal)$/.test(subcategory)) continue;
        const match = subMatch ?? palette.find(([pattern]) => pattern.test((item.name ?? '').toLowerCase()));
        styles.push(match ? { kind: match[1], colour: match[2] } : { kind: 'effect', colour: '#66676d' });
        if (styles.length === 3) break;
    }
    return styles.length ? styles : fallback.map(colour => ({ kind: 'generic', colour }));
}

/** Dedicated digital floor processor. Same connector footprint as the compact board. */
export function buildDigitalFloorboard() {
    const group = new T.Group();
    group.name = 'playing-stage-pedalboard';
    group.userData.pedalStyles = ['multi-effects'];
    const box = (name: string, dimensions: [number, number, number], position: [number, number, number], colour: string, emissive = false) => {
        const mesh = new T.Mesh(new T.BoxGeometry(...dimensions), new T.MeshStandardMaterial({
            color: colour, roughness: .65, ...(emissive ? { emissive: colour, emissiveIntensity: .45 } : {}),
        }));
        mesh.name = name;
        mesh.position.set(...position);
        group.add(mesh);
        return mesh;
    };
    box('stage-effect-multi-effects', [.38, .065, .23], [0, .036, 0], '#343945');
    box('floorboard-display-bezel', [.16, .008, .065], [-.075, .072, -.058], '#151619');
    box('floorboard-display', [.14, .004, .05], [-.075, .078, -.058], '#69b8b2', true);
    box('floorboard-expression-pedal', [.095, .028, .175], [.125, .083, 0], '#242529').rotation.x = -.07;
    const parts: T.BufferGeometry[] = [];
    const lights: T.Vector3[] = [];
    for (const x of [-.14, -.07, 0, .07]) {
        const button = new T.CylinderGeometry(.012, .012, .015, 12);
        button.translate(x, .078, .065);
        parts.push(button);
        lights.push(new T.Vector3(x, .079, .035));
    }
    for (let i = 0; i < 7; i++) {
        const rib = new T.BoxGeometry(.082, .006, .009);
        const z = -.06 + i * .02;
        rib.translate(.125, .101 + z * .07, z);
        parts.push(rib);
    }
    const merged = mergeGeometries(parts, false);
    parts.forEach(part => part.dispose());
    if (merged) {
        const hardware = new T.Mesh(merged, new T.MeshStandardMaterial({ color: '#74767a', metalness: .45, roughness: .6 }));
        hardware.name = 'floorboard-switches-and-tread';
        group.add(hardware);
    }
    const indicators = new T.Points(new T.BufferGeometry().setFromPoints(lights), new T.PointsMaterial({ color: '#79e78b', size: .012 }));
    indicators.name = 'pedalboard-indicators';
    group.add(indicators);
    for (const [name, x, y, z] of [
        ['pedalboard-input-anchor', -.19, .055, 0],
        ['pedalboard-output-anchor', .19, .055, 0],
        ['pedalboard-tap-target', -.07, .095, .065],
    ] as const) {
        const marker = new T.Object3D();
        marker.name = name;
        marker.position.set(x, y, z);
        group.add(marker);
    }
    return group;
}

export function buildStagePedalboard(bass: boolean, gear?: StageGearVisual[]) {
    if (stagePedalStyles(gear, bass).some(style => style.kind === 'multi-effects')) return buildDigitalFloorboard();
    const group = new T.Group();
    group.name = 'playing-stage-pedalboard';
    const base = new T.Mesh(new T.BoxGeometry(.38, .035, .23), new T.MeshStandardMaterial({ color: '#222226', roughness: .9 }));
    base.position.y = .022;
    group.add(base);
    const controls: T.BufferGeometry[] = [];
    const styles = stagePedalStyles(gear, bass);
    const colours = styles.map(style => style.colour);
    group.userData.pedalStyles = styles.map(style => style.kind);
    colours.forEach((colour, i) => {
        const x = (i - (colours.length - 1) / 2) * .11;
        const pedal = new T.Mesh(new T.BoxGeometry(.09, .045, .15), new T.MeshStandardMaterial({ color: colour, roughness: .65 }));
        pedal.name = 'stage-effect-' + styles[i].kind;
        pedal.position.set(x, .062, 0);
        group.add(pedal);
        const switchGeometry = new T.CylinderGeometry(.011, .011, .012, 10);
        switchGeometry.translate(x, .09, .04);
        controls.push(switchGeometry);
        if (i === 0) {
            const target = new T.Object3D();
            target.name = 'pedalboard-tap-target';
            target.position.set(x, .105, .04);
            group.add(target);
        }
        for (const offset of [-.022, .022]) {
            const knob = new T.CylinderGeometry(.008, .008, .009, 8);
            knob.translate(x + offset, .089, -.045);
            controls.push(knob);
        }
    });
    const merged = mergeGeometries(controls, false);
    controls.forEach(geometry => geometry.dispose());
    if (merged) group.add(new T.Mesh(merged, new T.MeshStandardMaterial({ color: '#25272a', roughness: .5, metalness: .4 })));
    const lights = new T.BufferGeometry().setFromPoints(colours.map((_, i) => new T.Vector3((i - (colours.length - 1) / 2) * .11, .087, -.013)));
    const indicators = new T.Points(lights, new T.PointsMaterial({ color: '#79e78b', size: .012 }));
    indicators.name = 'pedalboard-indicators';
    group.add(indicators);
    for (const [name, x] of [['pedalboard-input-anchor', -.19], ['pedalboard-output-anchor', .19]] as const) {
        const anchor = new T.Object3D();
        anchor.name = name;
        anchor.position.set(x, .055, 0);
        group.add(anchor);
    }
    return group;
}

export function guitarCableRoute(jack: T.Vector3, feed: T.Vector3) {
    const drop = new T.Vector3(jack.x - .15, feed.y + .025, jack.z);
    return [jack.clone(), jack.clone().add(new T.Vector3(-.08, -.12, 0)),
        drop.clone().lerp(jack, .35), drop,
        drop.clone().lerp(feed, .35), feed.clone()];
}

export function guitarStrapRoute(a: T.Vector3, b: T.Vector3, s: T.Vector3, clearance: number) {
    const extra = Number.isFinite(clearance) ? T.MathUtils.clamp(clearance, 0, .055) : 0;
    const lift = .065 + extra * .65;
    return [
        a.clone(),
        new T.Vector3(s.x * .75 + a.x * .25, s.y - .16, Math.max(a.z, s.z + .16 + extra)),
        s.clone().add(new T.Vector3(0, lift, .13 + extra)),
        s.clone().add(new T.Vector3(0, lift, -.055 - extra)),
        s.clone().add(new T.Vector3(0, -.10, -.17 - extra)),
        new T.Vector3(b.x, b.y + .10, -.20 - extra),
        b.clone(),
    ];
}

/** Project a consistently lateral width axis perpendicular to the route.
 * This avoids a zero width vector where the strap crosses front to back. */
/** Compact strap artwork: leather grain, two stitch rows and a rear adjuster.
 * The adjuster is surface artwork, not separate metal hardware. */
export function guitarStrapTexture() {
    const width = 32, height = 256;
    const data = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const grain = ((x * 17 + y * 31 + x * y * 7) % 17) - 8;
        const edge = x < 2 || x > 29;
        const stitch = (x === 4 || x === 27) && y % 9 < 5;
        const buckle = y >= 184 && y <= 201 && (x === 3 || x === 28 || y === 184 || y === 201 || y === 193);
        const base = buckle ? [153, 145, 130] : stitch ? [116, 103, 85] : edge ? [31, 26, 24] : [57, 48, 43];
        const i = (y * width + x) * 4;
        for (let k = 0; k < 3; k++) data[i + k] = base[k] + grain;
        data[i + 3] = 255;
    }
    const texture = new T.DataTexture(data, width, height, T.RGBAFormat);
    texture.name = 'stage-guitar-strap-leather';
    texture.colorSpace = T.SRGBColorSpace;
    texture.magFilter = T.LinearFilter;
    texture.minFilter = T.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    return texture;
}

export function guitarStrapAcross(tangent: T.Vector3) {
    const direction = tangent.clone().normalize();
    const across = new T.Vector3(1, 0, 0).addScaledVector(direction, -direction.x);
    if (across.lengthSq() < 1e-8) across.set(0, 1, 0).addScaledVector(direction, -direction.y);
    return across.normalize().multiplyScalar(.023);
}
type Role = StageRole;

interface RestBone {
    bone: T.Bone;
    quaternion: T.Quaternion;
    position: T.Vector3;
}
const UP = new T.Vector3(0, 1, 0);
/** Aim in world space so the imported rig's unusual bind axes are preserved. */
function aim(bone: T.Bone, child: T.Bone, target: T.Vector3) {
    const start = bone.getWorldPosition(new T.Vector3());
    const current = child.getWorldPosition(new T.Vector3()).sub(start).normalize();
    const desired = target.clone().sub(start).normalize();
    const world = new T.Quaternion().setFromUnitVectors(current, desired).multiply(bone.getWorldQuaternion(new T.Quaternion()));
    bone.quaternion.copy(bone.parent!.getWorldQuaternion(new T.Quaternion()).invert().multiply(world));
    bone.updateWorldMatrix(false, true);
}
function reach(upper: T.Bone | undefined, lower: T.Bone | undefined, hand: T.Bone | undefined, target: T.Vector3, pole: T.Vector3) {
    if (!upper || !lower || !hand)
        return;
    const start = upper.getWorldPosition(new T.Vector3());
    const middle = lower.getWorldPosition(new T.Vector3()), end = hand.getWorldPosition(new T.Vector3());
    const a = start.distanceTo(middle), b = middle.distanceTo(end);
    const direction = target.clone().sub(start);
    const distance = T.MathUtils.clamp(direction.length(), Math.abs(a - b) + 0.001, a + b - 0.001);
    direction.normalize();
    const along = (a * a + distance * distance - b * b) / (2 * distance);
    const bend = pole.clone().sub(start);
    bend.addScaledVector(direction, -bend.dot(direction)).normalize();
    if (bend.lengthSq() < 0.01)
        bend.crossVectors(direction, UP).normalize();
    const elbow = start.clone().addScaledVector(direction, along).addScaledVector(bend, Math.sqrt(Math.max(0, a * a - along * along)));
    aim(upper, lower, elbow);
    aim(lower, hand, target);
}
function aimAttachedTool(tool: T.Object3D, localAxis: T.Vector3, worldTarget: T.Vector3) {
    if (!tool.parent) return;
    const start = tool.getWorldPosition(new T.Vector3());
    const direction = worldTarget.clone().sub(start);
    if (direction.lengthSq() < 1e-6) return;
    direction.normalize();
    const worldRotation = new T.Quaternion().setFromUnitVectors(localAxis, direction);
    const parentWorld = tool.parent.getWorldQuaternion(new T.Quaternion());
    tool.quaternion.copy(parentWorld.invert().multiply(worldRotation));
    tool.updateWorldMatrix(false, true);
}
export class Musician {
    root = new T.Group();
    model: T.Object3D;
    bones = new Map<string, T.Bone>();
    private rest: RestBone[] = [];
    instrumentRig: InstrumentRig | null = null;
    equipment: T.Group | null = null;
    private equipmentStageAnchor: T.Vector3 | null = null;
    fanPose: 'idle' | 'raised' | 'clapOpen' | 'clapClosed' | 'danceLeft' | 'danceRight' | 'runLeft' | 'runRight' = 'idle';
    id = '';
    performing = true;
    walking = false;
    walkProgress: number | undefined;
    travelSpeed: number | undefined;
    travelDistance: number | undefined;
    action: string | null = null;
    /** Immutable source-frame progress for DJ deck gestures and deterministic replay. */
    actionProgress = 0;
    interactionTarget: T.Vector3 | null = null;
    interactionStrength = 0;
    soloAcknowledgement = 0;
    songEndingActive = false;
    sharedMicTarget: T.Vector3 | null = null;
    sharedMicBlend = 0;
    sharedMicGuest = false;
    pairedStep: { origin: T.Vector3; dx: number; dz: number } | null = null;
    performanceSection: PerformanceSection = 'idle';
    sectionProgress = 0;
    performanceGenre: string | null = null;
    performanceAccent: PerformanceAccent | null = null;
    stageFlourish: StageFlourish | null = null;
    stageTurn?: StageTurn;
    soloKneel = 0;
    responsiveCloth = false;
    featuredGuitarSolo = false;
    expressiveVocals = false;
    audienceInvitation: {progress:number;strength:number}|null = null;
    private portableRigRestY = 0;
    private windRigRest: T.Vector3|null=null;
    private windHeadMark: T.Vector3|null=null;
    private scale: number;
    private bodyBuild = 1;
    private inEarMonitor: ReturnType<typeof attachInEarMonitoring> | null = null;
    private vocalRole: VocalRole = null;
    private mouth: T.Mesh | null = null;
    private trouserTargets: { mesh: T.Mesh; left: number; right: number }[] = [];
    private sleeveTargets: { mesh: T.Mesh; left: number; right: number; raiseL?: number; raiseR?: number }[] = [];
    private hairTargets: { mesh: T.Mesh; sway: number; swing: number }[] = [];
    private hoodieCords: { mesh: T.Mesh; side: number; rest: number }[] = [];
    private hemTargets: { mesh: T.Mesh; a: number; b: number }[] = [];
    private outerwearTargets: { mesh: T.Mesh; index: number }[] = [];
    private necklaceTargets: { mesh: T.Mesh; index: number }[] = [];
    private blinkTargets: { mesh: T.Mesh; index: number }[] = [];
    private expressionTargets: {mesh:T.Mesh;index:number;kind:ExpressionMorph;rest:number}[]=[];
    private guitarPick: T.Mesh | null = null;
    private strapClearance = 0;
    private stagePedalboard: T.Group | null = null;
    private stageAmplifier: T.Group | null = null;
    private guitarCable: T.Line | null = null;
    private cableFeed = new T.Vector3();
    private guitarStrap: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> | null = null;
    constructor(source: T.Object3D, public role: Role, position: [
        number,
        number,
        number
    ], public phase = 0, tint = '#728092', appearance?: PlayerAppearance, instrument?: InstrumentId | null, vocal?: VocalRole, richClothing: ResolvedEquippedClothing[] = [], instrumentSkin?: ResolvedInstrumentSkinVisual | null, curatedLibrary?: ModelLibrary, luthieryInstrument?: LuthieryInstrumentVisual | null, stageEquipment?: StageGearVisual[]) {
        this.vocalRole = vocal ?? null;
        this.model = clone(source);
        this.root.add(this.model);
        this.root.position.set(...position);
        this.model.updateMatrixWorld(true);
        const bounds = new T.Box3().setFromObject(this.model), height = bounds.max.y - bounds.min.y;
        this.scale = 1.78 / Math.max(0.01, height);
        this.model.scale.multiplyScalar(this.scale);
        this.model.position.y -= bounds.min.y * this.scale;
        this.model.traverse(object => {
            if (object instanceof T.Bone) {
                this.bones.set(object.name.replace(/([a-z0-9])([LR])$/, '$1.$2').replace(/_/g, '.').replace(/^Wrist\./, 'Hand.'), object);
                this.rest.push({ bone: object, quaternion: object.quaternion.clone(), position: object.position.clone() });
            }
            if (object instanceof T.Mesh) {
                if (role !== 'fan' && object.morphTargetInfluences && object.morphTargetDictionary) {
                    for (const [name, index] of Object.entries(object.morphTargetDictionary)) {
                        if (/^(eyeblink|blink)(left|right|l|r)?$/.test(name.toLowerCase().replace(/[^a-z]/g, ''))) {
                            this.blinkTargets.push({ mesh: object, index });
                        } else {
                            const kind=expressionMorph(name);
                            if(kind) this.expressionTargets.push({mesh:object,index,kind,rest:object.morphTargetInfluences[index]??0});
                        }
                    }
                }
                if (role !== 'fan' && object.name === 'avatar-hairstyle' && object.morphTargetDictionary && object.morphTargetInfluences) {
                    const { hairSway, hairSwing } = object.morphTargetDictionary;
                    if (hairSway !== undefined && hairSwing !== undefined) this.hairTargets.push({ mesh: object, sway: hairSway, swing: hairSwing });
                }
                if (role !== 'fan' && /^avatar-v1-hoodie-drawstring-(left|right)$/.test(object.name)) {
                    this.hoodieCords.push({ mesh: object, side: object.name.endsWith('left') ? -1 : 1, rest: object.rotation.z });
                }
                if (role !== 'fan' && object.name === 'avatar-v1-fitted-skirt' && object.morphTargetDictionary && object.morphTargetInfluences) {
                    const { hemRippleA, hemRippleB } = object.morphTargetDictionary;
                    if (hemRippleA !== undefined && hemRippleB !== undefined) this.hemTargets.push({ mesh: object, a: hemRippleA, b: hemRippleB });
                }
                if (role !== 'fan' && object.morphTargetInfluences && object.morphTargetDictionary?.outerwearHem !== undefined) {
                    this.outerwearTargets.push({ mesh: object, index: object.morphTargetDictionary.outerwearHem });
                }
                if (role !== 'fan' && object.morphTargetInfluences && object.morphTargetDictionary?.necklaceSway !== undefined) {
                    this.necklaceTargets.push({ mesh: object, index: object.morphTargetDictionary.necklaceSway });
                }
                if (role !== 'fan' && object.morphTargetInfluences && object.morphTargetDictionary) {
                    const { trouserBendL, trouserBendR } = object.morphTargetDictionary;
                    if (trouserBendL !== undefined && trouserBendR !== undefined) this.trouserTargets.push({ mesh: object, left: trouserBendL, right: trouserBendR });
                    const { sleeveBendL, sleeveBendR } = object.morphTargetDictionary;
                    if (sleeveBendL !== undefined && sleeveBendR !== undefined) this.sleeveTargets.push({ mesh: object, left: sleeveBendL, right: sleeveBendR, raiseL: object.morphTargetDictionary.sleeveRaiseL, raiseR: object.morphTargetDictionary.sleeveRaiseR });
                }
                object.geometry = object.geometry.clone();
                const cornea = object.name.endsWith('-cornea');
                object.castShadow = !cornea;
                object.receiveShadow = !cornea;
                object.frustumCulled = false;
                const configure = (sourceMat: T.Material) => {
                    const mat = sourceMat.clone() as T.MeshStandardMaterial;
                    if (mat.isMeshStandardMaterial) {
                        type TextureMapKey = 'map' | 'normalMap' | 'roughnessMap' | 'bumpMap' | 'metalnessMap' | 'alphaMap' | 'aoMap' | 'emissiveMap';
                        const textureMaterial = mat as T.MeshStandardMaterial & Partial<Record<TextureMapKey, T.Texture | null>>;
                        for (const key of ['map','normalMap','roughnessMap','bumpMap','metalnessMap','alphaMap','aoMap','emissiveMap'] as const satisfies readonly TextureMapKey[]) {
                            const value = textureMaterial[key];
                            if (value instanceof T.Texture) textureMaterial[key] = value.clone();
                        }
                        const skin = /skin|eye|hair/i.test(mat.name);
                        if (!appearance) {
                            mat.metalness = /earring/i.test(mat.name) ? 0.6 : 0;
                            mat.roughness = skin ? 0.69 : 0.82;
                        }
                        if (!appearance && /lightblue|blue|green|red_dark/i.test(mat.name))
                            mat.color.set(tint);
                        if (!appearance && /black/i.test(mat.name)) {
                            mat.color.set('#222630');
                            mat.roughness = 0.55;
                        }
                    }
                    return mat;
                };
                object.material = Array.isArray(object.material) ? object.material.map(configure) : configure(object.material);
            }
        });
        // Curated clothing is authored as skinned GLB geometry against the same
        // Rockmundo skeleton as the performer. Legacy clothing keeps the old
        // procedural fallback so existing player inventories remain compatible.
        // A curated item that has not passed validation is never procedurally
        // reconstructed: skipping it is safer than showing malformed geometry.
        if (richClothing.length) {
            this.root.updateMatrixWorld(true);
            for (const resolved of richClothing) {
                // Avatar V1 head accessories have already been attached by
                // assemblePlayerModel to the animated head bone.
                if (isAvatarV1HeadAccessory(resolved.item)) continue;
                if (isCuratedClothing(resolved.item)) {
                    if (curatedDonorSource(resolved.item))
                        continue;
                    if (!appearance || !curatedLibrary || !isCuratedClothingRenderable(resolved.item))
                        continue;
                    try {
                        const garment = buildCuratedGarment(curatedLibrary, this.model, resolved.item, appearance.body.frame);
                        this.root.add(garment);
                    }
                    catch (error) {
                        console.warn('[curated-clothing] could not attach garment', resolved.item.curated_asset_key, error);
                    }
                    continue;
                }

                const garment = buildProceduralGarment(resolved.item, resolved.variant);
                this.root.add(garment);
                this.root.updateMatrixWorld(true);
                const pieces: T.Mesh[] = [];
                garment.traverse(object => {
                    if (object instanceof T.Mesh)
                        pieces.push(object);
                });
                for (const piece of pieces) {
                    piece.frustumCulled = false;
                    if (role !== 'fan' && piece.morphTargetInfluences && piece.morphTargetDictionary?.necklaceSway !== undefined) {
                        this.necklaceTargets.push({ mesh: piece, index: piece.morphTargetDictionary.necklaceSway });
                    }
                    const anchorName = String(piece.userData.rigAnchor || 'Torso') as GarmentRigAnchor;
                    const anchor = this.bones.get(anchorName);
                    if (anchor)
                        anchor.attach(piece);
                    else
                        this.root.attach(piece);
                }
                garment.removeFromParent();
            }
        }
        if (this.hasVocals() && this.bones.has('Head')) {
            this.mouth = createVocalMouth(this.root, this.model, this.bones.get('Head')!);
        }
        if (appearance) {
            this.bodyBuild = appearance.body.build;
            const widthScale = appearance.body.build;
            this.root.scale.set(widthScale, appearance.body.height, widthScale);
        }
        const monitorHead = this.bones.get('Head'), monitorHips = this.bones.get('Hips');
        if (role !== 'fan' && monitorHead && monitorHips && hasInEarMonitoring(stageEquipment)) {
            this.inEarMonitor = attachInEarMonitoring(this.root, monitorHead, monitorHips);
        }
        const assignment = stageAssignment(instrument, role);
        if (assignment.instrument && role !== 'fan') {
            this.instrumentRig = buildInstrument(assignment.instrument, appearance?.equipment.instrument.color, instrumentSkin, luthieryInstrument);
            if (this.instrumentRig.stationary) {
                this.equipment = new T.Group();
                this.equipment.add(this.instrumentRig.root);
            } else {
                // Handheld instruments need a little more chest clearance on wider
                // avatars. Move the whole rig forward so its grips and IK targets
                // remain coherent with the visual instrument.
                const family = this.instrumentRig.family;
                const forward = family === 'strum' || family === 'bow' || family === 'upright'
                    ? Math.max(0, this.bodyBuild - 1) * .16
                    : family === 'brass' || family === 'reed' || family === 'flute'
                        ? Math.max(0, this.bodyBuild - 1) * .08
                        : 0;
                this.strapClearance = portableClothingClearance(family, appearance?.equipment.top.itemId, richClothing.map(layer => layer.item));
                this.instrumentRig.root.position.z += forward + this.strapClearance;
                this.root.add(this.instrumentRig.root);
                this.portableRigRestY = this.instrumentRig.root.position.y;
                const windAnchor=this.instrumentRig.root.getObjectByName('wind-mouthpiece-anchor');
                const windHead=this.bones.get('Head');
                if(windAnchor && windHead){
                    this.root.updateMatrixWorld(true);
                    this.windRigRest=this.instrumentRig.root.position.clone();
                    this.windHeadMark=windHead.worldToLocal(windAnchor.getWorldPosition(new T.Vector3()));
                }
                const cableOutput = this.instrumentRig.root.getObjectByName('cable-output-anchor');
                if (cableOutput) {
                    const wireless = hasInstrumentWireless(stageEquipment);
                    if (wireless) {
                        const transmitter = buildInstrumentWirelessUnit(false);
                        transmitter.position.set(0, -.035, .018);
                        cableOutput.add(transmitter);
                    } else {
                    const geometry = new T.BufferGeometry();
                    geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(25 * 3), 3).setUsage(T.DynamicDrawUsage));
                    this.guitarCable = new T.Line(geometry, new T.LineBasicMaterial({ color: '#171719' }));
                    this.guitarCable.name = 'playing-instrument-cable';
                    this.guitarCable.frustumCulled = false;
                    this.cableFeed.copy(this.root.position).add(new T.Vector3(-.65, .025, -.65));
                    }
                    this.stageAmplifier = buildStageAmplifier(assignment.instrument === 'bass_guitar', stageEquipment?.find(item => item.role === 'amplifier'));
                    this.stageAmplifier.position.set(-.65, 0, -.81);
                    this.equipment ??= new T.Group();
                    this.equipment.add(this.stageAmplifier);
                    this.stagePedalboard = buildStagePedalboard(assignment.instrument === 'bass_guitar', stageEquipment);
                    this.stagePedalboard.position.set(-.42, 0, .38);
                    this.equipment.add(this.stagePedalboard);
                    if (wireless) {
                        const receiver = buildInstrumentWirelessUnit(true);
                        receiver.position.copy(this.stagePedalboard.position).add(new T.Vector3(-.12, .035, -.15));
                        this.equipment.add(receiver);
                        const input = this.stagePedalboard.position.clone().add(this.stagePedalboard.getObjectByName('pedalboard-input-anchor')!.position);
                        const receiverPatch = new T.Line(new T.BufferGeometry().setFromPoints([
                            receiver.position.clone().add(new T.Vector3(-.06, 0, 0)),
                            input.clone().add(new T.Vector3(-.045, -.025, -.04)), input,
                        ]), new T.LineBasicMaterial({ color: '#171719' }));
                        receiverPatch.name = 'wireless-receiver-pedalboard-patch';
                        this.equipment.add(receiverPatch);
                    }
                    const patchStart = this.stagePedalboard.position.clone().add(new T.Vector3(.19, .055, 0));
                    const patchEnd = this.stageAmplifier.position.clone().add(this.stageAmplifier.getObjectByName('amplifier-input-anchor')!.position);
                    const patchGeometry = new T.BufferGeometry().setFromPoints([
                        patchStart, new T.Vector3(patchStart.x + .08, .025, patchStart.z),
                        new T.Vector3(patchEnd.x + .12, .025, patchEnd.z), patchEnd,
                    ]);
                    const patch = new T.Line(patchGeometry, new T.LineBasicMaterial({ color: '#171719' }));
                    patch.name = 'pedalboard-amplifier-patch';
                    this.equipment.add(patch);
                    if (this.guitarCable) this.root.add(this.guitarCable);
                }
                if (this.instrumentRig.root.getObjectByName('strap-upper-anchor') && this.bones.has('UpperArm.L')) {
                    const geometry = new T.BufferGeometry();
                    geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(7 * 2 * 3), 3).setUsage(T.DynamicDrawUsage));
                    geometry.setIndex(Array.from({ length: 6 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat());
                    geometry.setAttribute('uv', new T.BufferAttribute(new Float32Array(14 * 2), 2).setUsage(T.DynamicDrawUsage));
                    this.guitarStrap = new T.Mesh(geometry, new T.MeshStandardMaterial({ color: '#ffffff', map: guitarStrapTexture(), roughness: .83, side: T.DoubleSide }));
                    this.guitarStrap.name = 'playing-guitar-strap';
                    this.guitarStrap.frustumCulled = false;
                    this.root.add(this.guitarStrap);
                }
            }
            if (vocal && assignment.instrument !== 'vocal_performance') {
                this.equipment ??= new T.Group();
                microphone(this.equipment, [.02, 0, .44], 1.50 * (appearance?.body.height ?? 1));
            }
            if (this.instrumentRig?.family === 'strum' && assignment.instrument !== 'bass_guitar') {
                const pickMaterial = new T.MeshStandardMaterial({
                    color: '#d8b45c',
                    roughness: .46,
                    metalness: .04,
                    side: T.DoubleSide,
                });
                pickMaterial.name = 'InstrumentPick';
                this.guitarPick = new T.Mesh(new T.CircleGeometry(.017, 3), pickMaterial);
                this.guitarPick.name = 'playing-guitar-pick';
                this.guitarPick.castShadow = true;
                this.guitarPick.frustumCulled = false;
                this.root.add(this.guitarPick);
            }
            if (this.instrumentRig?.family === 'voice') {
                const handheld = this.instrumentRig.root.getObjectByName('playing-handheld-microphone');
                const hand = this.bones.get('Hand.R');
                if (handheld && hand) {
                    this.root.updateMatrixWorld(true);
                    hand.attach(handheld);
                    handheld.position.set(.015, -.015, -.06);
                    handheld.rotation.set(-.15, 0, .08);
                    handheld.userData.attachedToHand = true;
                    if (hasWirelessVocalMic(stageEquipment)) decorateWirelessMicrophone(handheld);
                }
            }
            if (this.instrumentRig?.family === 'kit') {
                const sticks = this.instrumentRig.tools.filter(tool => tool.name === 'playing-stick');
                (['L', 'R'] as const).forEach((side, index) => {
                    const hand = this.bones.get(`Hand.${side}`);
                    const stick = sticks[index];
                    if (!hand || !stick) return;
                    // Keep the stick under the drum rig, not the wrist bone. Imported
                    // avatar wrists use different local axes, which could rotate or bury
                    // the stick inside the palm. Each frame we copy the hand's world
                    // position into drum-rig space and aim the shaft at its strike target.
                    this.instrumentRig!.root.attach(stick);
                    stick.name = `playing-stick-${side.toLowerCase()}`;
                    stick.visible = true;
                    stick.traverse(object => { object.frustumCulled = false; });
                    stick.userData.followsHand = true;
                    stick.userData.handSide = side;
                });
            }
            if (this.equipment) {
                this.equipmentStageAnchor = new T.Vector3(...position);
                this.equipment.position.copy(this.equipmentStageAnchor);
                // Stage hardware is authored in world scale. Do not stretch drum
                // kits, keyboards or stand microphones to match avatar body size.
                this.equipment.scale.set(1, 1, 1);
                this.equipment.updateMatrixWorld(true);
            }
        }
        this.root.updateMatrixWorld(true);
        this.update(0, 0.7, false);
    }
    point(x: number, y: number, z: number) { return this.root.localToWorld(new T.Vector3(x, y, z)); }
    hasVocals() { return !!this.vocalRole || this.role === 'vocals' || this.instrumentRig?.family === 'voice'; }
    equipmentAnchor() { return this.equipmentStageAnchor?.clone() ?? null; }
    restoreEquipmentAnchor() {
        if (!this.equipment || !this.equipmentStageAnchor) return;
        this.equipment.position.copy(this.equipmentStageAnchor);
        this.equipment.rotation.set(0, 0, 0);
        this.equipment.scale.set(1, 1, 1);
        this.equipment.updateMatrixWorld(true);
    }
    private hand(side: 'L' | 'R', target: T.Vector3, pole: T.Vector3) {
        reach(this.bones.get(`UpperArm.${side}`), this.bones.get(`LowerArm.${side}`), this.bones.get(`Hand.${side}`), target, pole);
    }
    update(seconds: number, energy: number, reduced: boolean, rhythm = seconds) {
        const t = reduced ? 0 : rhythm;
        // Portable string instruments can remain in playing position during stage travel.
        const walkingWithInstrument = this.walking && this.instrumentRig?.family === 'strum';
        const performing = this.performing && (!this.walking || walkingWithInstrument || this.instrumentRig?.family === 'voice');
        const motionEnergy = reduced ? 0 : energy;
        const swayEnergy = performing ? motionEnergy : 0;
        const styleSway = this.responsiveCloth && performing && this.role!=='fan' ? performanceStyle(this.performanceGenre).sway : 1;
        const performanceScale = (this.role === 'fan' ? 1 : this.role === 'drums' ? .7 : this.role === 'vocals' ? 1.5 : this.role === 'guitar' || this.role === 'bass' ? 1.2 : 1.1)*styleSway;
        const swayRate = this.role === 'vocals' ? 1.05 : this.role === 'drums' ? .92 : this.role === 'bass' ? .76 : 1.35;
        const bodyTime = performerBodyClock(seconds, this.phase, reduced);
        const sway = (Math.sin(bodyTime * swayRate + this.phase) * .036 + Math.sin(bodyTime * .41 + this.phase * 1.7) * .016) * swayEnergy * performanceScale;
        this.rest.forEach(({ bone, quaternion, position }) => { bone.quaternion.copy(quaternion); bone.position.copy(position); });

        const accent = performing && !this.walking && !reduced ? this.performanceAccent : null;
        const gesture = performing && !this.walking && !reduced ? this.stageFlourish : null;
        const secondary = secondaryMotion(seconds,this.phase,this.travelSpeed,this.travelDistance,this.stageTurn,accent,gesture,this.soloKneel,
            this.responsiveCloth && !reduced && this.role!=='fan' && (performing || this.walking || !!this.stageTurn));
        if (this.hairTargets.length) {
            const hair = stageHairMotion(seconds, this.phase, energy, this.walking, performing, reduced);
            for (const { mesh, sway, swing } of this.hairTargets) {
                if (mesh.morphTargetInfluences) {
                    mesh.morphTargetInfluences[sway] = T.MathUtils.lerp(hair[0],secondary.hairSide,secondary.blend);
                    mesh.morphTargetInfluences[swing] = T.MathUtils.lerp(hair[1],secondary.hairBack,secondary.blend);
                }
            }
        }
        for (const { mesh, side, rest } of this.hoodieCords) {
            mesh.rotation.z = rest + T.MathUtils.lerp(hoodieCordSway(seconds, this.phase, side, energy, this.walking, performing, reduced),secondary.cord,secondary.blend);
        }
        if (this.hemTargets.length) {
            const baseHem = skirtHemMotion(seconds, this.phase, energy, this.walking, performing, reduced);
            const hem = secondary.blend>0 ? blendHem(baseHem,secondary,seconds,this.phase) : baseHem;
            for (const { mesh, a, b } of this.hemTargets) {
                if (mesh.morphTargetInfluences) {
                    mesh.morphTargetInfluences[a] = hem[0];
                    mesh.morphTargetInfluences[b] = hem[1];
                }
            }
        }
        if (this.outerwearTargets.length) {
            const hemMotion = outerwearHemMotion(seconds, this.phase, energy, this.walking, performing, reduced);
            for (const { mesh, index } of this.outerwearTargets) {
                if (mesh.morphTargetInfluences) mesh.morphTargetInfluences[index] = this.responsiveCloth ? performanceHem(hemMotion,secondary,this.travelSpeed,reduced) : hemMotion;
            }
        }
        if (this.necklaceTargets.length) {
            const chainSway = reduced || (!this.walking && !performing) ? 0 : Math.sin(seconds * (this.walking ? 6.2 : 3.1) + this.phase - .7) * (this.walking ? .8 : .5 * T.MathUtils.clamp(energy, 0, 1));
            for (const { mesh, index } of this.necklaceTargets) {
                if (mesh.morphTargetInfluences) mesh.morphTargetInfluences[index] = T.MathUtils.lerp(chainSway,secondary.necklace,secondary.blend);
            }
        }

        const endingActive=this.songEndingActive && this.performanceSection==='release' && performing && !reduced && !this.walking && !this.action;
        const endingGain=endingActive?songEndingPlayingGain(this.sectionProgress):1;
        const vocalActive = this.hasVocals() && performing;
        const expression = stageExpression(this.performanceSection, this.sectionProgress, t, this.phase, energy,
            performing && !reduced && !this.walking && !vocalActive && (this.role === 'guitar' || this.role === 'bass'), this.performanceGenre);
        const baseVocals = ensembleVocalPhrase(t, this.phase, this.performanceSection, this.sectionProgress, this.vocalRole);
        const vocals = expressiveVocal(baseVocals,t,this.phase,this.performanceSection,this.sectionProgress,energy,
            this.expressiveVocals && vocalActive && !reduced && !this.walking && !this.action && this.instrumentRig?.family==='voice' && this.sharedMicBlend<.01);
        const singalong = !reduced && !this.walking && performing && this.audienceInvitation ? singalongPose(this.audienceInvitation.progress,this.audienceInvitation.strength) : {invite:0,response:0};
        vocals.opening *= (1-singalong.response)*endingGain;
        vocals.singing *= (1-singalong.response)*endingGain;
        const windPose=windPosture(String(this.instrumentRig?.root.userData.instrumentId??''),this.instrumentRig?.family,t,motionEnergy,this.sectionProgress,
            performing && !reduced && !this.walking && !this.action && !this.stageTurn && !this.interactionTarget && !accent?.lift && !vocalActive && this.performanceSection!=='release');
        const contextualGaze=this.responsiveCloth && performing && !reduced && !this.walking && !this.action && !this.stageTurn && !this.interactionTarget && this.sharedMicBlend<.01 && !this.audienceInvitation && !this.soloKneel && !(gesture?.head) && !(accent?.lift);
        const facial=performerExpression(seconds,this.phase,this.role,this.performanceSection,this.sectionProgress,energy,vocalActive?vocals.singing:0,this.performanceGenre,contextualGaze);
        const blink=stageBlink(seconds,this.phase,reduced);
        const squintFallback=this.expressionTargets.some(target=>target.kind==='squint')?0:facial.squint*.45;
        for(const {mesh,index} of this.blinkTargets){
            if(mesh.morphTargetInfluences)mesh.morphTargetInfluences[index]=Math.max(blink,squintFallback);
        }
        for(const {mesh,index,kind,rest} of this.expressionTargets){
            if(mesh.morphTargetInfluences)mesh.morphTargetInfluences[index]=T.MathUtils.clamp(rest+(1-rest)*facial[kind],0,1);
        }
        const stickCue = stickFlourish(t,this.phase,this.performanceSection,this.sectionProgress,energy,
            !!gesture?.drumPhraseEnabled && (gesture?.drum ?? 0)<.01 && drumTransitionAccent(this.performanceSection,this.sectionProgress)<.01
            && this.instrumentRig?.family==='kit' && this.instrumentRig.root.userData.instrumentId!=='electronic_drums');
        const phrase = Math.sin(t * .54 + this.phase);
        const vocalAccent = vocalActive ? Math.max(0, Math.sin(t * 1.08 + this.phase)) : 0;
        const emphasis = performing && !reduced ? Math.pow(Math.max(0, Math.sin(t * .71 + this.phase)), 3) * energy : 0;
        const supportTarget=this.interactionTarget && this.soloAcknowledgement>0 ? this.root.worldToLocal(this.interactionTarget.clone()) : null;
        const supportPose=soloSupportPose(t,supportTarget && performing && !reduced && !this.walking && !this.action && !accent?.lift && !gesture?.head ? this.soloAcknowledgement : 0,supportTarget?.x??0,supportTarget?.z??0);
        const torso = this.bones.get('Torso') ?? this.bones.get('Spine2') ?? this.bones.get('Spine1');
        if (torso)
            torso.quaternion.multiply(new T.Quaternion().setFromEuler(new T.Euler(
                (Math.sin(bodyTime * 2.4 + this.phase) * .036 + Math.sin(bodyTime * .63 + this.phase) * .019) * energy * performanceScale
                  + (this.vocalRole && this.instrumentRig?.family !== 'voice' ? -0.032 - vocalAccent * .016 : 0)
                  + (this.role === 'guitar' || this.role === 'bass' ? emphasis * .045 : 0),
                sway + (vocalActive ? phrase * .018 * energy : 0),
                (Math.sin(bodyTime * 1.35 + this.phase) * .021 + Math.sin(bodyTime * .48 + this.phase * .5) * .012) * energy * performanceScale,
            )));
        if (torso && performing && !reduced) {
            torso.rotation.x += expression.torsoPitch + (accent?.pitch ?? 0) + (gesture?.torso ?? 0) - vocals.chest;
            torso.rotation.z += accent?.roll ?? 0;
            torso.rotation.x-=windPose.chest;
            torso.rotation.y += gesture?.torsoTurn ?? 0;
            const section = this.performanceSection;
            const sectionProgress = T.MathUtils.clamp(this.sectionProgress, 0, 1);
            if (section === 'chorus') {
                torso.rotation.x -= .025 * motionEnergy;
                torso.rotation.y += Math.sin(t * .9 + this.phase) * .025 * motionEnergy;
            } else if (section === 'breakdown') {
                torso.rotation.x += (this.role === 'drums' ? .035 : .07) * motionEnergy;
                torso.rotation.z += Math.sin(t * .55 + this.phase) * .018 * motionEnergy;
            } else if (section === 'outro') {
                const finish = smoothMotion((sectionProgress - .72) / .28);
                torso.rotation.x -= finish * (this.role === 'vocals' ? .09 : .055) * motionEnergy;
                torso.rotation.z += Math.sin(this.phase + 1.1) * finish * .035 * motionEnergy;
            } else if (section === 'release') {
                const settle = 1 - smoothMotion(sectionProgress);
                if (this.role === 'vocals') {
                    torso.rotation.x -= .045 * settle;
                    torso.rotation.y += Math.sin(this.phase + .6) * .035 * settle;
                } else if (this.role === 'guitar' || this.role === 'bass') {
                    torso.rotation.x -= (this.role === 'bass' ? .025 : .035) * settle;
                    torso.rotation.z += Math.sin(this.phase + 1.1) * .02 * settle;
                } else if (this.role === 'drums') {
                    torso.rotation.x += .025 * settle;
                }
            }
            const flourishClock = ((t + this.phase * 1.7) % 13 + 13) % 13;
            const flourish = smoothMotion((flourishClock - 9.7) / .35) * (1 - smoothMotion((flourishClock - 11.15) / .45));
            if (this.interactionTarget && this.interactionStrength > 0) {
                const localTarget = this.root.worldToLocal(this.interactionTarget.clone());
                const interactionTurn = T.MathUtils.clamp(Math.atan2(localTarget.x, Math.max(.001, localTarget.z)), -.48, .48);
                torso.rotation.y += interactionTurn * this.interactionStrength * .65;
                torso.rotation.z -= interactionTurn * this.interactionStrength * .055;
            }
            if (this.role === 'guitar' || this.role === 'bass') {
                torso.rotation.x += flourish * (this.role === 'bass' ? -.035 : -.055) * motionEnergy;
                torso.rotation.y += flourish * (this.role === 'bass' ? .035 : .055) * Math.sin(this.phase + 1.2);
            } else if (this.role === 'vocals') {
                torso.rotation.x -= flourish * .045 * motionEnergy;
                torso.rotation.y += flourish * .07 * Math.sin(this.phase * 1.3 + .4);
            } else if (this.role === 'drums') {
                torso.rotation.z += flourish * .028 * Math.sin(this.phase + .7);
            }
        }
        if (torso && this.action === 'finale_bow' && !this.walking && !performing) {
            torso.rotateX(finaleBowPitch(this.actionProgress, reduced, !!this.instrumentRig?.stationary || !!this.instrumentRig?.seated));
        }
        const stationary=!!this.instrumentRig?.stationary || !!this.instrumentRig?.seated;
        const acknowledgement=endingActive ? songEndingPose(this.sectionProgress,this.phase,this.role,this.instrumentRig?.family,stationary,true) : finaleAcknowledgement(this.actionProgress,this.role,stationary,reduced || this.action!=='finale_acknowledgement' || this.walking || performing);
        if(torso && acknowledgement.bow>0) torso.rotateX(acknowledgement.bow);
        const head = this.bones.get('Head');
        if (head) {
            const singingLean = this.vocalRole && this.instrumentRig?.family !== 'voice' ? -0.075 : vocalActive ? -0.025 : 0;
            const phraseSlot = Math.floor((t + this.phase * .83) / 5.5);
            const phraseTime = ((t + this.phase * .83) % 5.5 + 5.5) % 5.5;
            const glanceWindow = !contextualGaze && !reduced && performing
                ? smoothMotion((phraseTime - 3.55) / .35) * (1 - smoothMotion((phraseTime - 4.75) / .35))
                : 0;
            const glanceSide = phraseSlot % 3 === 0 ? 1 : phraseSlot % 3 === 1 ? -1 : 0;
            const fretLook = !contextualGaze && (this.role === 'guitar' || this.role === 'bass') && phraseSlot % 4 === 2
                ? smoothMotion((phraseTime - 1.1) / .28) * (1 - smoothMotion((phraseTime - 2.35) / .3))
                : 0;
            const drummerNod = this.role === 'drums' && !reduced && performing
                ? Math.pow(Math.max(0, Math.sin(t * Math.PI * 2 + this.phase)), 2) * .055 * motionEnergy
                : 0;
            const sectionLook = this.performanceSection === 'chorus' ? -.035 * motionEnergy
                : this.performanceSection === 'breakdown' ? .055 * motionEnergy
                : this.performanceSection === 'outro' ? -.06 * smoothMotion((this.sectionProgress - .7) / .3) * motionEnergy
                : this.performanceSection === 'release' ? -.035 * (1 - smoothMotion(this.sectionProgress))
                : 0;
            let interactionYaw = 0;
            let interactionPitch = 0;
            if (this.interactionTarget && this.interactionStrength > 0 && performing && !reduced) {
                const localTarget = this.root.worldToLocal(this.interactionTarget.clone());
                interactionYaw = T.MathUtils.clamp(Math.atan2(localTarget.x, Math.max(.001, localTarget.z)), -.65, .65) * this.interactionStrength;
                const horizontal = Math.max(.001, Math.hypot(localTarget.x, localTarget.z));
                interactionPitch = T.MathUtils.clamp(-Math.atan2(localTarget.y - 1.42, horizontal), -.14, .14) * this.interactionStrength;
            }
            head.quaternion.multiply(new T.Quaternion().setFromEuler(new T.Euler(
                Math.sin(bodyTime * 3.2 + this.phase) * 0.049 * energy + singingLean - vocalAccent * .025 + emphasis * (vocalActive ? -.035 : .07) + fretLook * .12 + drummerNod + sectionLook + interactionPitch + expression.headPitch + (gesture?.head ?? 0) + vocals.head + acknowledgement.nod + facial.pitch - windPose.head + supportPose.nod,
                Math.sin(t * 0.58 + this.phase) * (vocalActive ? .075 : .11) + glanceSide * glanceWindow * .18 + interactionYaw + facial.yaw,
                (vocalActive ? Math.sin(t * .42 + this.phase) * .018 : 0) + glanceSide * glanceWindow * .025,
            )));
        }
        if (this.role === 'drums' && performing && !reduced) {
            const shoulderPulse = Math.pow(Math.max(0, Math.sin(t * Math.PI * 4 + this.phase)), 1.4) * motionEnergy;
            const leftShoulder = this.bones.get('Shoulder.L') ?? this.bones.get('Clavicle.L');
            const rightShoulder = this.bones.get('Shoulder.R') ?? this.bones.get('Clavicle.R');
            const oppositePulse = Math.pow(Math.max(0, Math.sin(t * Math.PI * 4 + Math.PI)), 1.4) * motionEnergy;
            const fill = drumTransitionAccent(this.performanceSection ?? '', this.sectionProgress);
            leftShoulder?.rotateZ(.018 + shoulderPulse * .048 + fill * .022);
            rightShoulder?.rotateZ(-.018 - oppositePulse * .048 - fill * .022);
            torso?.rotateY((shoulderPulse - oppositePulse) * .035);
        }
        const jaw = this.bones.get('Jaw') ?? this.bones.get('jaw') ?? this.bones.get('Mouth');
        if (jaw && vocalActive && !reduced) {
            jaw.rotation.x += vocals.opening * .13 * energy;
        }
        if (this.mouth) {
            const restScale = this.mouth.userData.restScale as T.Vector3;
            const opening = vocals.opening * (.65 + .35 * T.MathUtils.clamp(energy, 0, 1));
            this.mouth.visible = vocalActive && !reduced && opening > .025;
            this.mouth.scale.copy(restScale);
            this.mouth.scale.y *= .18 + opening * 2.5;
            this.mouth.scale.x *= vocals.width * (1 - opening * .10);
        }
        const hips = this.bones.get('Hips');
        const kneelAmount = performing && !this.walking && !reduced && !this.stageTurn ? this.soloKneel : 0;
        const rearSide = 'R';
        const rearHip = this.bones.get(`UpperLeg.${rearSide}`), rearKnee = this.bones.get(`LowerLeg.${rearSide}`), rearAnkle = this.bones.get(`Foot.${rearSide}`);
        const kneePlan = kneelAmount>0 && rearHip && rearKnee && rearAnkle ? kneelGeometry(
            this.root.worldToLocal(rearHip.getWorldPosition(new T.Vector3())).y,
            this.root.worldToLocal(rearHip.getWorldPosition(new T.Vector3())).distanceTo(this.root.worldToLocal(rearKnee.getWorldPosition(new T.Vector3()))),
            this.root.worldToLocal(rearKnee.getWorldPosition(new T.Vector3())).distanceTo(this.root.worldToLocal(rearAnkle.getWorldPosition(new T.Vector3())))
        ) : null;
        const ordinaryDrop = Math.min(.19,(accent?.crouch ?? 0)+(gesture?.lowPose ?? 0));
        const bodyDrop = kneePlan ? T.MathUtils.lerp(ordinaryDrop,kneePlan.drop,kneelAmount) : ordinaryDrop;
        if (hips && bodyDrop > 0) {
            const p = hips.getWorldPosition(new T.Vector3());
            p.y -= bodyDrop * this.root.scale.y;
            hips.position.copy(hips.parent!.worldToLocal(p));
            hips.updateWorldMatrix(false, true);
        }
        if (hips && this.role !== 'fan' && this.role !== 'drums' && !this.walking && !reduced) {
            const roleTwist = this.role === 'vocals' ? .055 : this.role === 'guitar' || this.role === 'bass' ? .035 : .018;
            hips.rotation.y += Math.sin(t * (this.role === 'vocals' ? .82 : 1.12) + this.phase) * roleTwist * energy * (1-kneelAmount);

            if (this.role === 'guitar' || this.role === 'bass' || this.role === 'vocals' && accent) {
                const bass = this.role === 'bass';
                const voice = this.role === 'vocals';
                const weight = Math.sin(t * (bass ? .46 : .62) + this.phase);
                const settle = Math.sin(t * (bass ? .91 : 1.18) + this.phase * .7);
                hips.rotation.z += weight * (bass ? .024 : .034) * energy * (1-kneelAmount);
                hips.rotation.x += (Math.max(0, settle) * (bass ? .015 : .024) - .008) * energy * (1-kneelAmount);

                // Keep both shoes planted while the body shifts its weight between them.
                for (const side of ['L', 'R'] as const) {
                    const sign = side === 'L' ? 1 : -1;
                    const stance = (voice ? .14 : bass ? .19 : .22) + expression.stanceWidth;
                    const forward = sign * weight * (bass ? .018 : .028) + settle * .014;
                    const stanceStep = gesture?.side === sign ? gesture.stance : 0;
                    const stepLift = gesture?.side === sign ? gesture.stepLift : 0;
                    const forwardStep = gesture?.side === sign ? gesture.forwardStep : 0;
                    const tap = gesture?.side === sign ? gesture.toeTap : 0;
                    const footTarget = this.point(sign * (stance + stanceStep), .045 + (accent?.tuck ?? 0) + stepLift + tap, .035 + forward + forwardStep - (accent?.tuck ?? 0) * .45);
                    const kneePole = this.point(sign * (stance + .07), .48, .36);
                    if (kneePlan && rearHip) {
                        if (side === rearSide) {
                            const upper=this.root.worldToLocal(rearHip.getWorldPosition(new T.Vector3()));
                            const kneeZ=upper.z+kneePlan.kneeForward;
                            footTarget.lerp(this.point(upper.x,kneePlan.ankleY,kneeZ-kneePlan.rearReach),kneelAmount);
                            kneePole.lerp(this.point(upper.x,kneePlan.kneeY,kneeZ),kneelAmount);
                        } else {
                            footTarget.lerp(this.point(.19,.045,.43),kneelAmount);
                            kneePole.lerp(this.point(.23,.46,.48),kneelAmount);
                        }
                    }
                    if (this.pairedStep) {
                        const step = pairedFootLock(this.sectionProgress, this.pairedStep.dx, this.pairedStep.dz, sign);
                        // Use stable stage axes rather than the rotating avatar frame.
                        footTarget.copy(this.pairedStep.origin).add(new T.Vector3(sign * (bass ? .19 : .22) * this.root.scale.x + step.x, (.045 + step.lift) * this.root.scale.y, .035 * this.root.scale.z + step.z));
                    }
                    reach(
                        this.bones.get(`UpperLeg.${side}`),
                        this.bones.get(`LowerLeg.${side}`),
                        this.bones.get(`Foot.${side}`),
                        footTarget,
                        kneePole,
                    );
                }
            }
        }
        if (this.walking && !reduced && this.travelDistance !== undefined && this.travelSpeed !== undefined) {
            const gait = stageGait(this.travelDistance, this.travelSpeed, 1);
            if (hips) {
                const p = hips.getWorldPosition(new T.Vector3());
                p.y += gait.bob;
                hips.position.copy(hips.parent!.worldToLocal(p));
                hips.updateWorldMatrix(false, true);
            }
            if (torso) {
                torso.rotateX(gait.lean);
                torso.updateWorldMatrix(false, true);
            }
        }
        this.root.updateMatrixWorld(true);
        const rig = this.instrumentRig;
        const releaseHold = endingActive ? 1-endingGain : this.performanceSection === 'release' ? 1 - smoothMotion(this.sectionProgress) : 0;
        const playingEnergy=performing?motionEnergy*(endingActive?endingGain:1-releaseHold*.72):0;
        const technique = guitarTechnique(t,this.phase,energy,this.sectionProgress,this.featuredGuitarSolo && performing && !this.walking && !reduced && !this.action && rig?.root.userData.instrumentId==='electric_guitar');
        const bassAccent=bassTechnique(t,playingEnergy,this.performanceSection,this.sectionProgress,this.performanceGenre,
            performing && !this.walking && !reduced && !this.action && !gesture?.windmill && !accent?.lift && rig?.root.userData.instrumentId==='bass_guitar');
        // The portable instrument follows the knee bend before grips and IK are evaluated.
        if (rig && !rig.stationary) {
            if(this.windRigRest)rig.root.position.copy(this.windRigRest);
            rig.root.position.y = this.portableRigRestY - bodyDrop * .86;
            if(this.windHeadMark && head && windPose.follow>0){
                const anchor=rig.root.getObjectByName('wind-mouthpiece-anchor');
                if(anchor){
                    const desired=this.root.worldToLocal(head.localToWorld(this.windHeadMark.clone()));
                    const current=this.root.worldToLocal(anchor.getWorldPosition(new T.Vector3()));
                    const delta=desired.sub(current);
                    rig.root.position.add(new T.Vector3(...windFollowOffset(delta.x,delta.y,delta.z,windPose.follow,windPose.withdraw)));
                }
            }
        }
        rig?.tools.forEach(tool => { tool.visible = this.root.visible && !this.walking; });
        if (rig && (!this.walking || !rig.stationary)) {
            rig.animate(t, playingEnergy, reduced || !performing);
            if (rig.family === 'strum' && gesture && rig.left.parent === rig.right.parent && rig.left.parent) {
                // Apply the instrument tilt before world-space grip IK, so the neck and fret hand move together.
                rig.left.parent.rotation.z += gesture.neckRaise;
                if (gesture.windmill > 0) {
                    const [x,y,z] = guitarSweep(gesture.arc);
                    rig.right.position.x += x * gesture.windmill;
                    rig.right.position.y += y * gesture.windmill;
                    rig.right.position.z += z * gesture.windmill;
                }
                rig.root.updateWorldMatrix(true, true);
            }
            if (rig.family==='strum' && rig.root.userData.instrumentId==='electric_guitar' && rig.left.parent) {
                rig.left.position.y += technique.neckOffset;
                rig.left.position.x += technique.lateral;
                if (technique.bend>0) {
                    const string=rig.left.parent.getObjectByName('instrument-string-'+technique.stringIndex);
                    if(string instanceof T.Mesh) {
                        const position=string.geometry.attributes.position;
                        const rest=string.userData.stringRestPositions as number[]|undefined;
                        if(rest && position) {
                            const length=Math.hypot(1.17,.03), fret=(rig.left.position.y+.19)/1.17;
                            for(let i=0;i<position.count;i++) {
                                const u=rest[i*3+1]/length+.5;
                                position.setX(i,position.getX(i)+frettedStringDeflection(u,fret,technique.bend));
                            }
                            position.needsUpdate=true;
                        }
                    }
                }
                rig.root.updateWorldMatrix(true,true);
            }
            if(rig.root.userData.instrumentId==='bass_guitar'){
                rig.left.position.y=T.MathUtils.clamp(rig.left.position.y+bassAccent.neckOffset,.48,.96);
                rig.right.position.y+=.012*bassAccent.slap-.009*bassAccent.pop;
                rig.right.position.z+=-.018*bassAccent.slap+.014*bassAccent.pop;
                rig.root.updateWorldMatrix(true,true);
            }
            // Only the opt-in DJ booth sends dj_* presentation actions. Reset
            // the grips each frame before applying the bounded visual pulse, so
            // a replay seek or a paused tab never leaves a hand stuck on a knob.
            // Normal gig rigs and audio playback are completely unaffected.
            if (rig.family === 'decks' && this.role === 'dj' && this.action?.startsWith('dj_')) {
                rig.left.position.set(.26, 1.04, .44);
                rig.right.position.set(-.25, 1.04, .44);
                const pose = !reduced && performing
                    ? djBoothGripTargets(this.action, this.actionProgress)
                    : null;
                if (pose) {
                    rig.left.position.lerp(new T.Vector3(...pose.left), pose.influence);
                    rig.right.position.lerp(new T.Vector3(...pose.right), pose.influence);
                }
                rig.root.updateWorldMatrix(true, true);
            }
            if (rig.family === 'strum' && releaseHold > .02) {
                // Hold the final fretted note/chord while the picking hand relaxes
                // instead of continuing to strum through the applause gap.
                rig.right.position.x *= 1 - releaseHold;
                rig.right.position.y *= 1 - releaseHold;
                rig.right.position.z = T.MathUtils.lerp(rig.right.position.z, .225, releaseHold);
            }
            if (rig.family === 'kit' && !reduced && performing) {
                const crash = drumTransitionAccent(this.performanceSection ?? '', this.sectionProgress);
                const fill = gesture?.drum ?? 0;
                const sticks = rig.tools.filter(tool => tool.name.startsWith('playing-stick'));
                const phraseId = String(rig.root.userData.instrumentId ?? '');
                if (gesture?.drumPhraseEnabled && crash < .05 && fill < .05) {
                    [rig.left, rig.right].forEach((grip,index) => {
                        const phrase = drumPhrase(t,index===0?1:-1,this.performanceSection ?? '',this.sectionProgress,energy,true,phraseId==='jazz_drums');
                        if (!phrase) return;
                        const target = new T.Vector3(...phrase.target);
                        grip.position.lerp(kitWristTarget(target,phrase.lift),phrase.strength);
                        const stick = sticks[index];
                        if (stick?.userData.strikeTarget instanceof T.Vector3) stick.userData.strikeTarget = stick.userData.strikeTarget.clone().lerp(target,phrase.strength);
                    });
                }
                if (stickCue) {
                    const grip=stickCue.side==='L'?rig.left:rig.right;
                    grip.position.y += stickCue.lift;
                    grip.position.z -= .035*stickCue.weight;
                }
                if (crash > 0 || fill > 0) {
                    const targets = [new T.Vector3(.7, 1.46, 1), new T.Vector3(-.75, 1.3, .65)];
                    [rig.left, rig.right].forEach((grip, index) => {
                        const target = targets[index];
                        const pulse = .5 + .5 * Math.cos(t * Math.PI * 4 + index * Math.PI);
                        const blend = Math.max(crash, fill * pulse * .72);
                        grip.position.lerp(kitWristTarget(target, .16 * blend), blend);
                        const stick = sticks[index];
                        if (stick && stick.userData.strikeTarget instanceof T.Vector3) {
                            stick.userData.strikeTarget = stick.userData.strikeTarget.clone().lerp(target, blend);
                        }
                    });
                }
            }
            if (rig.family==='kit' && acknowledgement.stickRaise>0) {
                // Seated drummer acknowledges applause without standing through the kit.
                rig.left.position.y += .15*acknowledgement.stickRaise;
                rig.left.position.z -= .05*acknowledgement.stickRaise;
            }
            if (rig.family === 'voice' && this.mouth) {
                const target = this.mouth.getWorldPosition(new T.Vector3());
                const offset = new T.Vector3(-.015, -.025 - (vocalActive ? vocals.breath * .08 * motionEnergy : .25), .14 + vocals.micDistance);
                offset.applyQuaternion(this.root.getWorldQuaternion(new T.Quaternion()));
                target.add(offset);
                if (singalong.response>0) target.lerp(this.point(-.27,1.53,.63),singalong.response);
                if (this.sharedMicTarget && this.sharedMicBlend > 0) {
                    const shared = this.sharedMicGuest ? this.point(-.28, 1.05, .18) : this.sharedMicTarget;
                    target.lerp(shared, this.sharedMicBlend);
                }
                rig.right.position.copy(rig.root.worldToLocal(target));
                rig.root.updateWorldMatrix(true, true);
            }
            if (rig.seated && !this.walking) {
                const hips = this.bones.get('Hips');
                if (hips) {
                    const point = hips.getWorldPosition(new T.Vector3());
                    point.y -= rig.root.userData.instrumentId === 'cajon' ? .43 : .33;
                    hips.position.copy(hips.parent!.worldToLocal(point));
                    hips.updateWorldMatrix(false, true);
                }
                for (const side of ['L', 'R'] as const) {
                    const sign = side === 'L' ? 1 : -1;
                    const kit = rig.family === 'kit';
                    const pedal = kit && !reduced && performing
                        ? Math.pow(Math.max(0, Math.sin(t * Math.PI * (side === 'R' ? 4 : 2) + (side === 'L' ? 1.1 : 0))), 2) * .055 * motionEnergy
                        : 0;
                    const footX = sign * (kit ? .24 : .22);
                    const footZ = kit ? (side === 'R' ? .42 : .34) : .34;
                    reach(
                        this.bones.get(`UpperLeg.${side}`),
                        this.bones.get(`LowerLeg.${side}`),
                        this.bones.get(`Foot.${side}`),
                        this.point(footX, .07 + pedal, footZ),
                        this.point(sign * .29, .55, kit ? .76 : .8),
                    );
                }
            }
            const poleSpread = .65 + Math.max(0, this.bodyBuild - 1) * .32;
            const poleDrift = reduced ? 0 : Math.sin(t * .72 + this.phase) * .035 * motionEnergy;
            const poleLift = reduced ? 0 : Math.sin(t * .51 + this.phase * 1.4) * .025 * motionEnergy;
            const poleForward = (rig.family === 'bow' || rig.family === 'upright' ? .22 : .15) + poleDrift;
            const leftTarget = rig.left.getWorldPosition(new T.Vector3());
            const rightTarget = rig.right.getWorldPosition(new T.Vector3());
            const leftPole = this.point(poleSpread, .96 + poleLift, poleForward);
            const rightPole = this.point(-poleSpread, .96 - poleLift * .6, poleForward - poleDrift * .45);
            if (rig.family === 'strum') {
                // Keep both wrists and elbows on the audience side of the instrument.
                // A second guarded IK solve catches poses where arm reach would otherwise
                // pull a hand back through a deep acoustic body or fretboard.
                const instrumentSurface = rig.left.parent ?? rig.root;
                const instrumentId = String(rig.root.userData.instrumentId ?? '');
                const acoustic = instrumentId !== 'electric_guitar' && instrumentId !== 'bass_guitar';
                const buildExtra = Math.max(0, this.bodyBuild - 1) * .02;
                const faceNormal = new T.Vector3(0, 0, 1)
                    .applyQuaternion(instrumentSurface.getWorldQuaternion(new T.Quaternion()))
                    .normalize();
                // Bend toward the audience to clear the fretboard and body.
                leftPole.copy(this.point(.05, 1.18, .96));
                rightPole.copy(this.point(-.15, .86, .93));
                leftTarget.addScaledVector(faceNormal, (acoustic ? .038 : .031) + buildExtra);
                rightTarget.addScaledVector(faceNormal, (acoustic ? .014 : .007) + buildExtra);

                const solveOutside = (
                    side: 'L' | 'R',
                    target: T.Vector3,
                    pole: T.Vector3,
                    minimumHandZ: number,
                    minimumForearmZ: number,
                ) => {
                    this.hand(side, target, pole);
                    const hand = this.bones.get(`Hand.${side}`);
                    const forearm = this.bones.get(`LowerArm.${side}`);
                    if (!hand || !forearm) return;

                    const localHand = instrumentSurface.worldToLocal(hand.getWorldPosition(new T.Vector3()));
                    const localForearm = instrumentSurface.worldToLocal(forearm.getWorldPosition(new T.Vector3()));
                    const handCorrection = Math.max(0, minimumHandZ - localHand.z);
                    const forearmCorrection = Math.max(0, minimumForearmZ - localForearm.z);
                    if (handCorrection <= 0 && forearmCorrection <= 0) return;

                    // Correct the wrist target and, crucially, move the elbow pole farther
                    // forward. Fixing only the hand centre still allowed the forearm to cut
                    // straight through large acoustic bodies in front-three-quarter views.
                    const correctedTarget = target.clone().addScaledVector(faceNormal, handCorrection);
                    const correctedPole = pole.clone().addScaledVector(faceNormal, .1 + forearmCorrection * 1.35);
                    this.hand(side, correctedTarget, correctedPole);
                };
                solveOutside('L', leftTarget, leftPole, acoustic ? .18 : .16, acoustic ? .12 : .105);
                solveOutside('R', rightTarget, rightPole, acoustic ? .27 : instrumentId === 'bass_guitar' ? .23 : .24, acoustic ? .17 : .145);
            } else {
                this.hand('L', leftTarget, leftPole);
                this.hand('R', rightTarget, rightPole);
            }
            if (rig.family === 'voice' && !reduced && performing) {
                if (this.performanceSection === 'chorus') {
                    // Keep the free left arm on its own side; smoothly vary the
                    // gesture instead of snapping it across the microphone arm.
                    const gesture = .5 + .5 * Math.sin(t * .7 + this.phase);
                    this.hand('L', this.point(.28 + gesture * .22, 1.46 + gesture * .19, .34), this.point(.66, 1.36, .24));
                } else if (this.performanceSection === 'outro' && this.sectionProgress > .74) {
                    const finish = smoothMotion((this.sectionProgress - .74) / .26);
                    this.hand('L', this.point(.34, 1.36 + finish * .52, .22), this.point(.68, 1.38, .18));
                } else if (this.performanceSection === 'release') {
                    const acknowledge = 1 - smoothMotion((this.sectionProgress - .58) / .42);
                    const height = 1.48 + acknowledge * .24;
                    this.hand('L', this.point(.34, height, .25), this.point(.67, 1.4, .18));
                } else {
                    this.hand('L', this.point(...singerGesture(t, this.phase)), this.point(.68, 1.18, .12));
                }
                if(supportPose.arm>0 && !this.audienceInvitation && this.sharedMicBlend<=.001 && !(gesture && gesture.singer>0)){
                    const hand=this.bones.get('Hand.L');
                    if(hand){
                        const target=hand.getWorldPosition(new T.Vector3()).lerp(this.point(...supportPose.target),supportPose.arm);
                        this.hand('L',target,this.point(.68,1.37,.22));
                    }
                }
                if (gesture && gesture.singer > 0) {
                    const hand = this.bones.get('Hand.L');
                    if (hand) {
                        const base = hand.getWorldPosition(new T.Vector3());
                        base.lerp(this.point(...singerFlourishTarget(gesture.singerKind, gesture.arc)), gesture.singer);
                        this.hand('L', base, this.point(.68, 1.37, .22));
                    }
                }
            }
        }
        else {
            for (const side of ['L', 'R'] as const) {
                const sign = side === 'L' ? 1 : -1;
                let target: [
                    number,
                    number,
                    number
                ] = [sign * .28, .84, .1];
                if (this.role === 'fan') {
                    if (this.fanPose === 'raised')
                        target = [sign * .25, 1.98, .15];
                    if (this.fanPose === 'clapOpen')
                        target = [sign * .26, 1.35, .4];
                    if (this.fanPose === 'clapClosed')
                        target = [sign * .035, 1.35, .44];
                    if (this.fanPose === 'danceLeft' || this.fanPose === 'danceRight') {
                        const d = this.fanPose === 'danceLeft' ? 1 : -1;
                        target = [sign * .27 + d * .12, 1.04 + sign * d * .13, .25];
                    }
                    if (this.fanPose === 'runLeft' || this.fanPose === 'runRight') {
                        const stride = this.fanPose === 'runLeft' ? 1 : -1;
                        target = [sign * .27, 1.14, .18 + sign * stride * .22];
                        reach(this.bones.get(`UpperLeg.${side}`), this.bones.get(`LowerLeg.${side}`), this.bones.get(`Foot.${side}`),
                            this.point(sign * .12, .06 + (sign * stride > 0 ? .14 : 0), sign * stride * .25), this.point(sign * .17, .52, .5));
                    }
                }
                this.hand(side, this.point(...target), this.point(sign * .55, this.fanPose === 'raised' ? 1.58 : 1.1, .1));
            }
        }
        if (this.walking && !reduced && this.travelDistance !== undefined && this.travelSpeed !== undefined) {
            for (const side of ['L', 'R'] as const) {
                const sign = side === 'L' ? 1 : -1;
                const foot = stageGait(this.travelDistance, this.travelSpeed, sign);
                reach(this.bones.get(`UpperLeg.${side}`), this.bones.get(`LowerLeg.${side}`), this.bones.get(`Foot.${side}`),
                    this.point(sign * .12, .045 + foot.lift, foot.z), this.point(sign * .17, .52, .48));
            }
        } else if (this.walking && !reduced) {
            const walkAmount = this.walkProgress === undefined ? 1 : stageWalkEnvelope(this.walkProgress);
            const hips = this.bones.get('Hips');
            if (hips) {
                const p = hips.getWorldPosition(new T.Vector3());
                p.y += Math.abs(Math.sin(seconds * 6.2)) * .025 * walkAmount;
                hips.position.copy(hips.parent!.worldToLocal(p));
                hips.updateWorldMatrix(false, true);
            }
            for (const side of ['L', 'R'] as const) {
                const sign = side === 'L' ? 1 : -1;
                // Swing forward while the foot is raised, then return along the floor.
                // Opposite legs are half a cycle apart; use elapsed time, not BPM.
                const cycle = seconds * 6.2 + (sign > 0 ? 0 : Math.PI);
                const stride = -Math.cos(cycle);
                const lift = Math.max(0, Math.sin(cycle)) * .095 * walkAmount;
                reach(
                    this.bones.get(`UpperLeg.${side}`),
                    this.bones.get(`LowerLeg.${side}`),
                    this.bones.get(`Foot.${side}`),
                    this.point(sign * .12, .045 + lift, stride * .22 * walkAmount),
                    this.point(sign * .17, .52, .48),
                );
            }
        }
        if (this.stageTurn && !this.walking && !reduced) {
            for (const side of ['L','R'] as const) {
                const sign=side==='L'?1:-1;
                const stance=this.role==='vocals'?.14:this.role==='bass'?.19:.22;
                const foot=stagePivotFoot(this.stageTurn,sign,stance);
                reach(this.bones.get(`UpperLeg.${side}`),this.bones.get(`LowerLeg.${side}`),this.bones.get(`Foot.${side}`),
                    this.point(foot.x,.045+foot.lift,foot.z+.035),this.point(sign*.24,.48,.42));
            }
        }
        if (this.stagePedalboard) {
            const marker = this.stagePedalboard.getObjectByName('pedalboard-tap-target');
            const indicators = this.stagePedalboard.getObjectByName('pedalboard-indicators') as T.Points<T.BufferGeometry, T.PointsMaterial> | undefined;
            const foot = this.bones.get('Foot.R');
            const target = marker?.getWorldPosition(new T.Vector3());
            const rest = foot?.getWorldPosition(new T.Vector3());
            const available = !!(target && rest && target.distanceTo(rest) < .45 && !this.walking && !this.stageTurn && kneelAmount<.01 && !this.pairedStep && performing && !this.action && !reduced && !(accent && (accent.lift > 0 || accent.crouch > .035)) && !(gesture && (gesture.stance > 0 || gesture.stepLift > 0 || gesture.lowPose > 0 || gesture.forwardStep > 0 || gesture.toeTap > 0)));
            const amount = pedalTap(seconds, available);
            if (target && rest && amount > 0) {
                target.y += .035 + .045 * Math.sin(Math.PI * amount);
                reach(this.bones.get('UpperLeg.R'), this.bones.get('LowerLeg.R'), foot,
                    rest.lerp(target, amount), this.point(-.29, .48, .45));
            }
            if (indicators) indicators.material.color.set(amount > .95 ? '#f6c64c' : '#79e78b');
        }
        if (this.walking && !reduced && (!this.instrumentRig || this.instrumentRig.family === 'voice')) {
            const armSwing = this.travelDistance !== undefined && this.travelSpeed !== undefined
                ? stageGait(this.travelDistance, this.travelSpeed, 1).arm
                : Math.sin(seconds * 6.2) * .14 * (this.walkProgress === undefined ? 1 : stageWalkEnvelope(this.walkProgress));
            this.hand('L', this.point(.28, .94, .12 + armSwing), this.point(.58, 1.12, .18));
            if (this.instrumentRig?.family !== 'voice' || !performing) this.hand('R', this.point(-.28, .94, .12 - armSwing), this.point(-.58, 1.12, .18));
        }
        if (this.action && !reduced && !this.walking && (!rig || rig.family === 'voice') && /wave|singalong|crowd_interaction|storytelling|mic_trick/.test(this.action)) {
            const gesture = audienceSingerGesture(this.action, this.actionProgress, seconds);
            const hand = this.bones.get('Hand.L');
            if (gesture && hand && gesture.blend > 0) {
                const target = hand.getWorldPosition(new T.Vector3()).lerp(this.point(...gesture.target), gesture.blend);
                this.hand('L', target, this.point(.65, 1.4, .2));
            }
        }
        if (singalong.invite>0 && (!rig || rig.family==='voice')) {
            const hand=this.bones.get('Hand.L');
            if(hand) this.hand('L',hand.getWorldPosition(new T.Vector3()).lerp(this.point(.48,1.62,.46),singalong.invite),this.point(.65,1.4,.22));
        }
        if (acknowledgement.wave>0 && (!rig || rig.family==='voice')) {
            const hand=this.bones.get('Hand.L');
            if(hand) {
                const wave=endingActive ? this.point(.42+.05*Math.sin(this.sectionProgress*18),1.59,.29) : this.point(.42+.11*Math.sin(this.actionProgress*55),1.78,.24);
                this.hand('L',hand.getWorldPosition(new T.Vector3()).lerp(wave,acknowledgement.wave),this.point(.65,1.4,.22));
            }
        }
        // Use the complete finger chains when they exist. V2 rigs therefore wrap
        // around the specific instrument contact while legacy rigs simply use the
        // joints they already expose.
        const strum = rig?.family === 'strum';
        const kit = rig?.family === 'kit';
        const bass = rig?.root.userData.instrumentId === 'bass_guitar' || (!rig?.root.userData.instrumentId && this.role === 'bass');
        applyInstrumentFingerPose(this.bones, {
            family: rig?.family,
            role: this.role,
            instrumentId: String(rig?.root.userData.instrumentId ?? ''),
            seconds: t,
            energy: endingActive ? playingEnergy : rig?.family==='keys' || rig?.family==='kit' || rig?.family==='brass' || rig?.family==='flute' || rig?.family==='reed' || rig?.family==='bow' || rig?.family==='upright' || rig?.root.userData.instrumentId==='bass_guitar' ? playingEnergy : motionEnergy,
            reduced,
            phase: this.phase,
            guitarTechnique: technique,
            bassTechnique: bassAccent,
        });

        if (strum && (!this.walking || walkingWithInstrument)) {
            const leftHand = this.bones.get('Hand.L');
            const rightHand = this.bones.get('Hand.R');
            if (leftHand) {
                leftHand.rotateZ((bass ? -.08 : -.11) + Math.sin(t * .7 + this.phase) * .018 * motionEnergy);
                leftHand.rotateY(.035);
            }
            if (rightHand) {
                const stroke = stringStrokePosition(t, bass);
                rightHand.rotateZ((bass ? .055 : .075) + stroke * (bass ? .035 : .085) * (bass || endingActive ? playingEnergy : motionEnergy));
                rightHand.rotateX(bass ? -.035-.075*bassAccent.slap+.055*bassAccent.pop : -.018);
            }
        } else if (kit && !this.walking) {
            for (const side of ['L', 'R'] as const) {
                const hand = this.bones.get(`Hand.${side}`);
                if (!hand) continue;
                const sign = side === 'L' ? 1 : -1;
                const rebound=drumGripRebound(t,side,playingEnergy);
                hand.rotateZ(sign*(.06+rebound*.035));
                hand.rotateX(-.025+rebound*.025);
            }
        }
        this.root.updateMatrixWorld(true);
        if (strum && rig && (!this.walking || walkingWithInstrument)) {
            const instrumentSurface = rig.left.parent ?? rig.root;
            const instrumentId = String(rig.root.userData.instrumentId ?? '');
            const acoustic = instrumentId !== 'electric_guitar' && instrumentId !== 'bass_guitar';
            const faceNormal = new T.Vector3(0, 0, 1)
                .applyQuaternion(instrumentSurface.getWorldQuaternion(new T.Quaternion()))
                .normalize();

            const keepVisibleHandOutside = (side: 'L' | 'R', minimumKnuckleZ: number, minimumForearmZ: number, minimumWristZ: number) => {
                const hand = this.bones.get(`Hand.${side}`);
                const elbow = this.bones.get(`LowerArm.${side}`);
                const shoulder = this.bones.get(`UpperArm.${side}`);
                if (!hand || !elbow || !shoulder) return;
                const envelopeBones = fingerEnvelopeBones(this.bones, side);
                const scaleZ = instrumentSurface.getWorldScale(new T.Vector3()).z;
                // The earlier grip solve can be invalidated by finger/hand corrections.
                // Recheck both the visible knuckles AND the elbow in the final pose.
                for (let pass = 0; pass < 3; pass++) {
                    let minimumZ = Infinity;
                    for (const bone of envelopeBones) {
                        const local = instrumentSurface.worldToLocal(bone.getWorldPosition(new T.Vector3()));
                        minimumZ = Math.min(minimumZ, local.z);
                    }
                    const elbowZ = instrumentSurface.worldToLocal(elbow.getWorldPosition(new T.Vector3())).z;
                    const wristZ = instrumentSurface.worldToLocal(hand.getWorldPosition(new T.Vector3())).z;
                    const knuckleCorrection = Math.max(0, minimumKnuckleZ - minimumZ, minimumWristZ - wristZ);
                    const elbowCorrection = Math.max(0, minimumForearmZ + .006 - elbowZ);
                    if (knuckleCorrection <= .002 && elbowCorrection <= .002) break;

                    const target = hand.getWorldPosition(new T.Vector3())
                        .addScaledVector(faceNormal, Math.min(.018, (knuckleCorrection + .004) * scaleZ));
                    // An almost straight arm cannot raise its elbow merely by changing
                    // the pole. Shorten the reach slightly along the arm axis first.
                    if (elbowCorrection > .002 && knuckleCorrection <= .002) {
                        const towardShoulder = shoulder.getWorldPosition(new T.Vector3()).sub(target).normalize();
                        target.addScaledVector(towardShoulder, Math.min(.022, elbowCorrection * scaleZ * .85));
                    }
                    // Project the pole toward the instrument face normal. For a fixed
                    // wrist this selects the forward elbow solution, rather than
                    // pushing the elbow out sideways and back through the guitar.
                    const pole = shoulder.getWorldPosition(new T.Vector3()).addScaledVector(faceNormal, 1);
                    this.hand(side, target, pole);
                    this.root.updateMatrixWorld(true);
                }
            };

            keepVisibleHandOutside('L', acoustic ? .145 : .135, acoustic ? .12 : .105, acoustic ? .224 : instrumentId === 'bass_guitar' ? .204 : .209);
            keepVisibleHandOutside('R', acoustic ? .255 : instrumentId === 'bass_guitar' ? .215 : .225, acoustic ? .17 : .145, acoustic ? .344 : .304);

            if (this.guitarPick) {
                const pickContact = handContactPoint(this.bones, 'R', ['Thumb', 'Index'])
                    ?? this.bones.get('Hand.R')?.getWorldPosition(new T.Vector3());
                if (pickContact) {
                    const pickWorld = pickContact.clone().addScaledVector(faceNormal, .008);
                    this.guitarPick.position.copy(this.root.worldToLocal(pickWorld));
                    const pickWorldRotation = instrumentSurface.getWorldQuaternion(new T.Quaternion());
                    this.guitarPick.quaternion.copy(
                        this.root.getWorldQuaternion(new T.Quaternion()).invert().multiply(pickWorldRotation),
                    );
                    this.guitarPick.visible = performing;
                }
            }
        }
        // Imported wrist axes differ between avatars. Keep the grille pointing
        // towards the face instead of inheriting an arbitrary wrist orientation.
        const mic = rig?.family === 'voice' ? this.bones.get('Hand.R')?.getObjectByName('playing-handheld-microphone') : null;
        if (mic?.parent) {
            const contact = handContactPoint(this.bones, 'R', ['Thumb', 'Index', 'Middle', 'Ring'])
                ?? this.bones.get('Hand.R')?.getWorldPosition(new T.Vector3())
                ?? new T.Vector3();
            mic.position.copy(mic.parent.worldToLocal(contact.clone()));
            mic.quaternion.copy(mic.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(this.root.getWorldQuaternion(new T.Quaternion())));
            if (this.sharedMicGuest) mic.visible = this.sharedMicBlend < .98;
            else mic.visible = true;
            mic.updateWorldMatrix(false, true);
        }
        if (rig?.family === 'kit' && !this.walking) {
            const rootRotation = this.root.getWorldQuaternion(new T.Quaternion());
            const forward = new T.Vector3(0, 0, 1).applyQuaternion(rootRotation).normalize();
            const lateral = new T.Vector3(1, 0, 0).applyQuaternion(rootRotation).normalize();
            const up = new T.Vector3(0, 1, 0).applyQuaternion(rootRotation).normalize();

            for (const stick of rig.tools.filter(tool => tool.name.startsWith('playing-stick'))) {
                stick.visible = true;
                const side = stick.userData.handSide as 'L' | 'R' | undefined;
                const hand = side ? this.bones.get(`Hand.${side}`) : undefined;
                const target = stick.userData.strikeTarget as T.Vector3 | undefined;
                if (!side || !hand || !target || !stick.parent) continue;

                // Follow the actual hand in world space, then move the grip a few
                // centimetres toward the kit/camera so the shaft starts visibly
                // outside the palm instead of being occluded by the hand mesh.
                const fingerGrip = handContactPoint(this.bones, side, ['Thumb', 'Index'])
                    ?? hand.getWorldPosition(new T.Vector3());
                // Anchor the shaft inside the curled hand, between wrist and fingertips.
                const gripWorld = fingerGrip.lerp(hand.getWorldPosition(new T.Vector3()), .35)
                    .addScaledVector(forward, .025)
                    .addScaledVector(lateral, side === 'L' ? .008 : -.008)
                    .addScaledVector(up, .004);
                stick.position.copy(stick.parent.worldToLocal(gripWorld));
                stick.updateWorldMatrix(false, true);

                const shaftAxis = (stick.userData.shaftAxis as T.Vector3 | undefined)
                    ?? new T.Vector3(0, 0, 1);
                const strikeWorld=rig.root.localToWorld(target.clone());
                if (side==='L' && acknowledgement.stickRaise>0) {
                    const direction=strikeWorld.clone().sub(gripWorld).normalize();
                    direction.lerp(forward.clone().multiplyScalar(.45).addScaledVector(up,.9).normalize(),acknowledgement.stickRaise).normalize();
                    strikeWorld.copy(gripWorld).add(direction);
                } else if (stickCue?.side===side) {
                    // Keep the shaft anchored in the finger grip. Raise its tip along
                    // an arc in front of the player, without passing behind the head.
                    const normal=strikeWorld.clone().sub(gripWorld).normalize();
                    const flourish=forward.clone().multiplyScalar(Math.cos(stickCue.angle)).addScaledVector(up,Math.sin(stickCue.angle));
                    normal.lerp(flourish,stickCue.weight).normalize();
                    strikeWorld.copy(gripWorld).add(normal);
                }
                aimAttachedTool(stick, shaftAxis, strikeWorld);
            }
        }
        if (this.guitarCable && rig) {
            const output = rig.root.getObjectByName('cable-output-anchor');
            if (output) {
                const jack = this.root.worldToLocal(output.getWorldPosition(new T.Vector3()));
                // Store feed in parent coordinates so it stays fixed as the player walks.
                const feedWorld = this.root.parent ? this.root.parent.localToWorld(this.cableFeed.clone()) : this.cableFeed.clone();
                const feed = this.root.worldToLocal(feedWorld);
                const input = this.stagePedalboard?.getObjectByName('pedalboard-input-anchor') ?? this.stageAmplifier?.getObjectByName('amplifier-input-anchor');
                const inputLocal = input ? this.root.worldToLocal(input.getWorldPosition(new T.Vector3())) : feed;

                const floor = this.stagePedalboard ? new T.Vector3(inputLocal.x, feed.y, inputLocal.z) : feed;
                const worldRouting = this.responsiveCloth;
                const route = worldRouting
                    ? stageCablePath(this.root.localToWorld(jack.clone()), this.root.localToWorld(inputLocal.clone()), feedWorld.y, seconds, this.phase, this.walking ? this.travelSpeed ?? .65 : 0, reduced)
                    : guitarCableRoute(jack, floor);
                if (input && !worldRouting) route.push(inputLocal);
                const curve = new T.CatmullRomCurve3(route, false, 'centripetal');
                const positions = this.guitarCable.geometry.getAttribute('position');
                for (let i = 0; i < positions.count; i++) {
                    const point = curve.getPoint(i / (positions.count - 1));
                    if (i > 0 && i < positions.count - 1) point.y = Math.max(worldRouting ? Math.min(feedWorld.y, route[0].y, route[route.length - 1].y) : feed.y, point.y);
                    if (worldRouting) this.root.worldToLocal(point);
                    positions.setXYZ(i, point.x, point.y, point.z);
                }
                positions.needsUpdate = true;
            }
        }
        if (this.guitarStrap && rig) {
            const upper = rig.root.getObjectByName('strap-upper-anchor');
            const lower = rig.root.getObjectByName('strap-lower-anchor');
            const shoulder = this.bones.get('UpperArm.L');
            if (upper && lower && shoulder) {
                const a = this.root.worldToLocal(upper.getWorldPosition(new T.Vector3()));
                const b = this.root.worldToLocal(lower.getWorldPosition(new T.Vector3()));
                const s = this.root.worldToLocal(shoulder.getWorldPosition(new T.Vector3()));
                const basePoints = guitarStrapRoute(a, b, s, this.strapClearance);
                const points = this.responsiveCloth ? animateStrapSpans(basePoints, seconds, this.phase, this.walking ? this.travelSpeed ?? .65 : 0, accent?.lift ?? 0, bodyDrop, reduced) : basePoints;
                const distances = [0];
                for (let i = 1; i < points.length; i++) distances.push(distances[i - 1] + points[i].distanceTo(points[i - 1]));
                const uv = this.guitarStrap.geometry.getAttribute('uv');
                const total = Math.max(.0001, distances[distances.length - 1]);
                for (let i = 0; i < points.length; i++) {
                    uv.setXY(i * 2, 0, distances[i] / total);
                    uv.setXY(i * 2 + 1, 1, distances[i] / total);
                }
                uv.needsUpdate = true;
                const positions = this.guitarStrap.geometry.getAttribute('position');
                for (let i = 0; i < points.length; i++) {
                    const point = points[i];
                    const tangent = points[Math.min(i + 1, points.length - 1)].clone().sub(points[Math.max(0, i - 1)]);
                    const across = guitarStrapAcross(tangent);
                    positions.setXYZ(i * 2, point.x - across.x, point.y - across.y, point.z - across.z);
                    positions.setXYZ(i * 2 + 1, point.x + across.x, point.y + across.y, point.z + across.z);
                }
                positions.needsUpdate = true;
                this.guitarStrap.geometry.computeVertexNormals();
            }
        }
        const monitorHead = this.bones.get('Head');
        if (this.inEarMonitor && monitorHead) updateInEarCable(this.root, monitorHead, this.inEarMonitor);
        if (this.trouserTargets.length) {
            const bend = (side: 'L' | 'R') => {
                if (reduced) return 0;
                const hip = this.bones.get(`UpperLeg.${side}`);
                const knee = this.bones.get(`LowerLeg.${side}`);
                const foot = this.bones.get(`Foot.${side}`);
                if (!hip || !knee || !foot) return 0;
                const joint = knee.getWorldPosition(new T.Vector3());
                const upper = joint.clone().sub(hip.getWorldPosition(new T.Vector3()));
                const lower = foot.getWorldPosition(new T.Vector3()).sub(joint);
                if (upper.lengthSq() < 1e-8 || lower.lengthSq() < 1e-8) return 0;
                return sleeveBendWeight(upper.angleTo(lower), reduced);
            };
            const left = bend('L'), right = bend('R');
            for (const target of this.trouserTargets) {
                if (!target.mesh.morphTargetInfluences) continue;
                target.mesh.morphTargetInfluences[target.left] = left;
                target.mesh.morphTargetInfluences[target.right] = right;
            }
        }
        if (this.sleeveTargets.length) {
            const bend = (side: 'L' | 'R') => {
                if (reduced) return 0;
                const shoulder = this.bones.get(`UpperArm.${side}`);
                const elbow = this.bones.get(`LowerArm.${side}`);
                const wrist = this.bones.get(`Hand.${side}`);
                if (!shoulder || !elbow || !wrist) return 0;
                const joint = elbow.getWorldPosition(new T.Vector3());
                const upper = joint.clone().sub(shoulder.getWorldPosition(new T.Vector3()));
                const lower = wrist.getWorldPosition(new T.Vector3()).sub(joint);
                if (upper.lengthSq() < 1e-8 || lower.lengthSq() < 1e-8) return 0;
                return sleeveBendWeight(upper.angleTo(lower), reduced);
            };
            const raise = (side: 'L' | 'R') => {
                if (reduced) return 0;
                const shoulder = this.bones.get(`UpperArm.${side}`);
                const elbow = this.bones.get(`LowerArm.${side}`);
                if (!shoulder || !elbow) return 0;
                const arm = elbow.getWorldPosition(new T.Vector3()).sub(shoulder.getWorldPosition(new T.Vector3()));
                if (arm.lengthSq() < 1e-8) return 0;
                const down = new T.Vector3(0, -1, 0).applyQuaternion(this.root.getWorldQuaternion(new T.Quaternion()));
                return sleeveRaiseWeight(arm.angleTo(down), reduced);
            };
            const left = bend('L'), right = bend('R');
            const raiseL = raise('L'), raiseR = raise('R');
            for (const target of this.sleeveTargets) {
                if (!target.mesh.morphTargetInfluences) continue;
                const [bendLeft,shoulderLeft]=this.responsiveCloth && target.raiseL!==undefined ? sleeveCreases(left,raiseL) : [left,raiseL];
                const [bendRight,shoulderRight]=this.responsiveCloth && target.raiseR!==undefined ? sleeveCreases(right,raiseR) : [right,raiseR];
                target.mesh.morphTargetInfluences[target.left] = bendLeft;
                target.mesh.morphTargetInfluences[target.right] = bendRight;
                if (target.raiseL !== undefined) target.mesh.morphTargetInfluences[target.raiseL] = shoulderLeft;
                if (target.raiseR !== undefined) target.mesh.morphTargetInfluences[target.raiseR] = shoulderRight;
            }
        }

    }
}
/** Bake a posed rig once; the audience then uses inexpensive GPU instances. */
function crowdGeometry(actor: Musician) {
    const geometries: T.BufferGeometry[] = [];
    actor.root.updateMatrixWorld(true);
    actor.model.traverse(object => {
        if (!(object instanceof T.Mesh))
            return;
        if (object instanceof T.SkinnedMesh)
            object.skeleton.update();
        const src = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone();
        const positions = src.attributes.position, output = new Float32Array(positions.count * 3), colors = new Float32Array(positions.count * 3);
        const materials = (Array.isArray(object.material) ? object.material : [object.material]) as T.MeshStandardMaterial[];
        const point = new T.Vector3(), colour = new T.Color();
        for (let i = 0; i < positions.count; i++) {
            point.fromBufferAttribute(positions, i);
            if (object instanceof T.SkinnedMesh)
                object.applyBoneTransform(object.geometry.index ? object.geometry.index.getX(i) : i, point);
            point.applyMatrix4(object.matrixWorld);
            output.set(point.toArray(), i * 3);
            const group = src.groups.find(g => i >= g.start && i < g.start + g.count), material = materials[group?.materialIndex ?? 0] ?? materials[0];
            colour.copy(material.color);
            const map = material.map, uv = src.attributes.uv;
            if (map instanceof T.DataTexture && uv && map.image.data instanceof Uint8Array) {
                const x = Math.floor(T.MathUtils.euclideanModulo(uv.getX(i), 1) * map.image.width), y = Math.floor(T.MathUtils.euclideanModulo(uv.getY(i), 1) * map.image.height), index = (y * map.image.width + x) * 4, data = map.image.data;
                const texel = new T.Color().setRGB(data[index] / 255, data[index + 1] / 255, data[index + 2] / 255, map.colorSpace === T.SRGBColorSpace ? T.SRGBColorSpace : T.LinearSRGBColorSpace);
                colour.multiply(texel);
            }
            colors.set(colour.toArray(), i * 3);
        }
        const result = new T.BufferGeometry();
        result.setAttribute('position', new T.BufferAttribute(output, 3));
        result.setAttribute('color', new T.BufferAttribute(colors, 3));
        result.computeVertexNormals();
        geometries.push(result);
        src.dispose();
    });
    const merged = mergeGeometries(geometries, false)!;
    geometries.forEach(g => g.dispose());
    return merged;
}
const randomnessForFan = (fan: { phase: number; rank: number }) => (Math.sin(fan.phase * 19.19 + fan.rank * 1.73) * .5 + .5);
interface Fan {
    x: number;
    z: number;
    scale: number;
    phase: number;
    yaw: number;
    personality: number;
    pace: number;
    rank: number;
}
export class DemoCrowd {
    private batches: {
        mesh: T.InstancedMesh;
        motion: T.InstancedBufferAttribute;
        fans: Fan[];
        handPoses: CrowdPoseAnchors;
    }[] = [];
    private transform = new T.Object3D();
    private readonly surfPivot = new T.Vector3();
    private readonly phoneOffset = new T.Vector3(0, .045, .015);
    private readonly phoneTint = new T.Color();
    private readonly phoneCool = new T.Color('#b5e6ff');
    private readonly phoneWarm = new T.Color('#fff1d8');
    private allFans: Fan[] = [];
    private neighbourPairs = new Map<number,NeighbourPair>();
    private phones: T.InstancedMesh;
    private contactShadows: ReturnType<typeof buildAudienceContact>|null=null;
    private contactEnabled=false;
    private contactHouse=0;
    setContactShadows(enabled:boolean,house:number){
        this.contactEnabled=enabled && !!this.venue && this.venue.kind!=='tv_studio' && !detailedCrowdArea(this.venue).runway;
        this.contactHouse=house;
        if(this.contactEnabled && !this.contactShadows)this.contactShadows=buildAudienceContact(this.scene,CROWD_LIMIT);
    }
    private time = { value: 0 };
    private televisionStage: 'main_stage' | 'stage_b' | 'rock_stage' | 'studio_floor' = 'main_stage';
    setTelevisionStage(stage: 'main_stage' | 'stage_b' | 'rock_stage' | 'studio_floor') { this.televisionStage = stage; }
    constructor(sources: T.Object3D[], private scene: T.Scene, seed = 85043, private venue?: VenueProfile, library?: ModelLibrary, merch: ResolvedMerchWearable | null = null, merchSignal: MerchCrowdSignal | null = null, genre: string | null = null) {
        const random = seededRandom(seed), material = crowdMaterial(this.time,venue?.kind!=='tv_studio'), appearances = crowdAppearances(seed, genre);
        const merchChance = merch ? crowdMerchChance({ fanLoyalty: 0, bandFame: merchSignal?.fameScore ?? 0, merchPopularity: merchSignal?.merchPopularityScore ?? 0, onSale: merchSignal?.onSale ?? false }) : 0;
        if (merch) appearances.forEach((appearance, kind) => { if (fanWearsBandMerch(String(seed), kind, merchChance)) { appearance.equipment.top.itemId = merch.product_type.toLowerCase().includes('hoodie') ? 'starter.top.hoodie' : merch.product_type.toLowerCase().includes('long sleeve') || merch.product_type.toLowerCase().includes('crewneck') ? 'starter.top.long-sleeve' : 'starter.top.casual'; appearance.equipment.top.color = merch.garment_color; } });
        this.transform.rotation.order = 'YXZ';
        this.phones = new T.InstancedMesh(new T.BoxGeometry(.075, .13, .012), new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), CROWD_LIMIT);
        this.phones.name = 'crowd-phone-screens';
        this.phones.setColorAt(0,new T.Color('#ffffff'));
        this.phones.instanceColor?.setUsage(T.DynamicDrawUsage);
        this.phones.count = 0;
        this.phones.frustumCulled = false;
        scene.add(this.phones);
        const places = Array.from({ length: CROWD_LIMIT }, (_, i) => i);
        for (let i = places.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1));
            [places[i], places[j]] = [places[j], places[i]];
        }
        for (let kind = 0; kind < CROWD_VARIANTS; kind++) {
            const appearance = appearances[kind], wearsMerch = !!merch && fanWearsBandMerch(String(seed), kind, merchChance), assembled = library ? assemblePlayerModel(library, appearance, [], [], 'crowd', 'stage', wearsMerch ? merch : null) : null;
            const actor = new Musician(assembled ?? sources[kind % sources.length], 'fan', [0, 0, 0], 0, undefined, assembled ? appearance : undefined);
            if (assembled)
                disposeModel(assembled);
            actor.update(0, 0, true);
            const geometry = crowdGeometry(actor);
            const handPoses = { idle: actor.bones.get('Hand.L')!.getWorldPosition(new T.Vector3()) } as CrowdPoseAnchors;
            for (const [pose, attribute] of [['raised', 'poseRaised'], ['clapOpen', 'poseClapOpen'], ['clapClosed', 'poseClapClosed'], ['danceLeft', 'poseDanceLeft'], ['danceRight', 'poseDanceRight'], ['runLeft', 'poseRunLeft'], ['runRight', 'poseRunRight']] as const) {
                actor.fanPose = pose;
                actor.update(0, 0, true);
                const posed = crowdGeometry(actor);
                geometry.setAttribute(attribute, posed.attributes.position.clone());
                posed.dispose();
                handPoses[pose] = actor.bones.get('Hand.L')!.getWorldPosition(new T.Vector3());
            }
            disposeModel(actor.root);
            const count = CROWD_LIMIT / CROWD_VARIANTS, motion = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(T.DynamicDrawUsage);
            geometry.setAttribute('crowdMotion', motion);
            const mesh = new T.InstancedMesh(geometry, material, count);
            mesh.name = `crowd-variant-${kind}`;
            mesh.frustumCulled = false;
            mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
            mesh.userData.appearance = appearance;
            const fans: Fan[] = [];
            for (let i = 0; i < count; i++) {
                const rank = i * CROWD_VARIANTS + kind, spot = places[rank];
                fans.push({ rank, x: ((spot % 16) - 7.5) * .82 + (random() - .5) * .18, z: 2.15 + Math.floor(spot / 16) * 1.3 + random() * .35, scale: .92 + random() * .14, phase: random() * Math.PI * 2, yaw: Math.PI + (random() - .5) * .3, personality: random(), pace: .82 + random() * .4 });
            }
            scene.add(mesh);
            this.allFans.push(...fans);
            this.batches.push({ mesh, motion, fans, handPoses });
        }
        for(const pair of planCrowdNeighbours(this.allFans)){
            this.neighbourPairs.set(pair.a.rank,pair);this.neighbourPairs.set(pair.b.rank,pair);
        }
        this.update(0, .8, .7, false);
    }
    update(seconds: number, density: number, energy: number, reduced: boolean, tuning: Partial<CrowdTuningOptions> = {}, reaction = 'bounce', cueProgress?: number, transition: CrowdTransition = {}) {
        const t = reduced ? 0 : seconds, target = Math.round(CROWD_LIMIT * T.MathUtils.clamp(density, 0, 1));
        this.time.value = reduced ? 0 : transition.rhythmSeconds ?? t;
        let phoneCount = 0;
        this.contactShadows?.begin(this.contactEnabled,this.contactHouse);
        const area = detailedCrowdArea(this.venue), width = area.width / 13, depth = area.depth / 13;
        const eventArea = { ...area, width: area.width * Math.min(1.1, tuning.lateralSpread ?? 1), depth: area.depth * Math.min(1.1, tuning.depthSpread ?? 1) * (1 - (tuning.stagePull ?? 0) * .3) };
        const event = crowdEventPlan(t, density, energy, reaction, reduced, eventArea, this.venue?.kind === 'tv_studio', cueProgress);
        const basePosition = (fan: Fan) => ({
            rank: fan.rank,
            x: T.MathUtils.clamp(fan.x * Math.min(1.1, tuning.lateralSpread ?? 1) + Math.sin(fan.phase) * (tuning.randomness ?? 0) * .2, -7.5, 7.5) * width,
            z: 2.15 + (fan.z - 2.15) * eventArea.depth / 13,
        });
        const pitSlots = event.pit > 0 ? circlePitSlots(this.allFans.filter(fan => fan.rank < target).map(basePosition), event) : undefined;
        const surfer = this.allFans.find(fan => fan.rank === event.surferRank);
        const surfBaseX = surfer ? T.MathUtils.clamp(surfer.x * Math.min(1.1, tuning.lateralSpread ?? 1) + Math.sin(surfer.phase) * (tuning.randomness ?? 0) * .2, -7.5, 7.5) * width : 0;
        const surfBaseZ = surfer ? 2.15 + (surfer.z - 2.15) * eventArea.depth / 13 : 0;
        const surfPose = crowdSurfPose({ x: surfBaseX, z: surfBaseZ }, event, eventArea);
        const surfX = surfPose.x, surfZ = surfPose.z;
        const pivot = this.surfPivot;
        const waveWidth = this.venue?.crowdWidth ?? area.width;
        const waveClock = transition.rhythmSeconds ?? t;
        const beatAligned = this.venue?.kind !== 'tv_studio' && /^(jump|bounce)$/.test(reaction);
        const automaticReaction = !/^(tv_|still|disperse|phone_lights|wave)|applause|clap|jump|mosh|sway|singalong|cheer|roar/.test(reaction);
        const danceStyle=crowdDanceStyle(transition.genre);
        const danceWeight=ordinaryCrowdDance(reaction) && this.venue?.kind!=='tv_studio' && !reduced && !transition.attendanceMotion ? 1 : 0;
        const socialEnabled=danceWeight>0 && !area.runway && event.pit===0 && event.surf===0 && !transition.singerCue && !transition.featuredReaction && (transition.previousReaction===undefined || transition.previousReaction===reaction || (transition.reactionElapsed??0)>1);
        const stage = this.venue?.kind === 'tv_studio' ? resolveTotpStudioStageGeometry(this.televisionStage, this.venue) : null;
        for (const { mesh, motion, fans, handPoses } of this.batches) {
            mesh.count = 0;
            for (const fan of fans) {
                if (fan.rank >= target)
                    continue;
                const position = basePosition(fan);
                const focus = featuredCrowdResponse(position.x, position.z, area.front, transition.featuredReaction, reaction, reduced || this.venue?.kind === 'tv_studio');
                const baseEnergy = this.venue?.kind === 'tv_studio' ? energy : localCrowdEnergy(energy, (fan.z - 2.15) / 13, fan.personality);
                const fanEnergy = T.MathUtils.clamp(baseEnergy + focus * .3, 0, 1);
                let mode: number = crowdMotion(reaction, fanEnergy, fan.personality, t, transition.genre);
                const phase = (transition.rhythmSeconds ?? t) * fan.pace + fan.phase, active = !reduced && mode !== 0;
                let blend = reduced ? 1 : reactionBlend(transition.reactionElapsed, fan.personality);
                let previous: number = crowdMotion(transition.previousReaction ?? reaction, fanEnergy, fan.personality, t, transition.genre);
                const waveX = position.x;
                let previousAmount = transition.previousReaction === 'wave' ? waveAmount(waveClock, waveX, waveWidth) : previous === 5 ? 1 : Math.max(.3, fanEnergy);
                if (blend === 1 && !reduced && automaticReaction) {
                    const boundary = (Math.floor(t / 7 + fan.personality * 13) - fan.personality * 13) * 7;
                    previous = crowdMotion(reaction, fanEnergy, fan.personality, boundary - .001, transition.genre);
                    blend = ease((t - boundary) / .65);
                }
                const singerResponse = singerCrowdResponse(position.x, position.z, area.front, fan.personality, transition.singerCue, reaction, reduced || this.venue?.kind === 'tv_studio');
                if (singerResponse && singerResponse.strength > .001) {
                    previous = mode;
                    mode = singerResponse.mode;
                    blend = singerResponse.strength;
                }
                const danceMix=danceWeight*(ordinaryCrowdDance(transition.previousReaction??reaction)?1:reactionBlend(transition.reactionElapsed,fan.personality))*(1-(singerResponse?.strength??0))*(1-focus);
                const dance=crowdDance(waveClock,fan.personality,fanEnergy,danceStyle,danceMix>0 && mode!==0);
                const bounce = !reduced && mode !== 0
                    ? (beatAligned && mode === 6 ? individualCrowdBounce(transition.rhythmSeconds ?? t, fan.personality) : Math.max(0, Math.sin(phase * (mode === 6 ? 5.4 : 6.28))))
                        * fanEnergy * (mode === 6 ? .15 : mode === 2 || mode === 10 || mode === 11 ? .035 : .012)
                    : 0;
                if (this.venue?.kind === 'tv_studio' && stage) {
                    const row = Math.floor(fan.rank / 24) % 5;
                    const slot = fan.rank % 24;
                    const lane = fan.rank % 5;
                    if (lane < 3) {
                        const columns = 15;
                        const column = slot % columns;
                        const spread = Math.min(stage.deckWidth + 2.2, this.venue.crowdWidth * .72);
                        this.transform.position.set(
                            stage.centerX + (column / (columns - 1) - .5) * spread,
                            bounce,
                            stage.centerZ + stage.deckDepth / 2 + .72 + row * .58,
                        );
                    } else {
                        const side = lane === 3 ? -1 : 1;
                        const sideRow = Math.floor(slot / 6) % 4;
                        const sideSlot = slot % 6;
                        this.transform.position.set(
                            stage.centerX + side * (stage.deckWidth / 2 + .72 + sideRow * .5),
                            bounce,
                            stage.centerZ - stage.deckDepth * .22 + sideSlot * Math.min(.62, stage.deckDepth / 6),
                        );
                    }
                    this.transform.position.x += (randomnessForFan(fan) - .5) * .10;
                    this.transform.position.z += (Math.sin(fan.phase * 2.1) * .08);
                    this.transform.position.x = T.MathUtils.clamp(this.transform.position.x, -this.venue.crowdWidth / 2 + .45, this.venue.crowdWidth / 2 - .45);
                    if (isTvStudioAudienceBlocked(this.transform.position.x, this.transform.position.z, this.venue)) {
                        this.transform.position.z = stage.centerZ + stage.deckDepth / 2 + 1.0 + row * .62;
                    }
                } else {
                    this.transform.position.set(T.MathUtils.clamp(fan.x * Math.min(1.1, tuning.lateralSpread ?? 1) + Math.sin(fan.phase) * (tuning.randomness ?? 0) * .2, -7.5, 7.5) * width, bounce, 2.15 + (fan.z - 2.15) * depth * Math.min(1.1, tuning.depthSpread ?? 1) * (1 - (tuning.stagePull ?? 0) * .3));
                    if(area.runway && this.transform.position.z < 10) this.transform.position.x += this.transform.position.x < 0 ? -3.8 : 3.8;
                }
                this.transform.rotation.set(active && mode === 7 ? Math.max(0, Math.sin(phase * 4)) * .1 : 0, fan.yaw + (active ? Math.sin(phase * 1.4) * .04 : 0), active ? Math.sin(phase * 1.7) * (mode === 1 ? .055 : .016) * fanEnergy : 0);
                if(danceMix>0 && mode!==0){
                    this.transform.position.y = T.MathUtils.lerp(this.transform.position.y,dance.lift, .75*danceMix);
                    this.transform.rotation.x += dance.pitch*danceMix;
                    this.transform.rotation.z += dance.roll*danceMix;
                }
                if (focus > 0 && transition.featuredReaction) {
                    const targetYaw = Math.atan2(transition.featuredReaction.x - position.x, -Math.max(1, position.z));
                    const difference = Math.atan2(Math.sin(targetYaw - this.transform.rotation.y), Math.cos(targetYaw - this.transform.rotation.y));
                    this.transform.rotation.y += difference * focus * .65;
                }
                this.transform.scale.setScalar(fan.scale * Math.min(1.15, tuning.fanScale ?? 1));
                let amount = reduced ? 0 : reaction === 'wave' ? waveAmount(waveClock, waveX, waveWidth) : mode === 5 ? 1 : mode === 0 ? .4 : Math.max(.3, fanEnergy);
                const pit = circlePitPosition(this.transform.position.x, this.transform.position.z, fan.personality, event, pitSlots?.get(fan.rank), true);
                this.transform.position.x = pit.x;
                this.transform.position.z = pit.z;
                if (pit.running > 0) {
                    const turn = Math.atan2(Math.sin(pit.yaw - fan.yaw), Math.cos(pit.yaw - fan.yaw));
                    this.transform.rotation.y = fan.yaw + turn * pit.running;
                    this.transform.rotation.x = -.08 * pit.running;
                    this.transform.position.y = Math.abs(Math.sin(phase * 7.2)) * .055 * pit.running;
                    mode = 8;
                    amount = pit.running;
                }
                if (event.surf > 0 && fan.rank === event.surferRank) {
                    this.transform.position.set(surfX, .9 * this.transform.scale.y + event.surf * (1.23 + Math.sin(phase * 2) * .035), surfZ);
                    this.transform.rotation.set(-Math.PI / 2 * event.surf, fan.yaw, Math.sin(phase * 1.5) * .04 * event.surf);
                    // Tilt around the torso, not the feet, as nearby hands lift it.
                    pivot.set(0, .9 * this.transform.scale.y, 0).applyEuler(this.transform.rotation);
                    this.transform.position.sub(pivot);
                    mode = 9;
                    amount = event.surf;
                } else if (surfer && surfer.rank < target && !pit.running) {
                    const support = crowdSurfSupport(this.transform.position.x, this.transform.position.z, surfPose);
                    if (support > .01) {
                        previous = mode;
                        mode = 2;
                        blend = support;
                        amount = Math.max(.3, support);
                    }
                }
                if (this.venue?.kind !== 'tv_studio' && !area.runway && !pit.running && event.surf === 0) {
                    const travel = crowdArrivalOffset(fan.rank, target, transition.attendanceMotion, reduced);
                    if (travel > 0) {
                        this.transform.position.z = Math.min(area.front + area.depth, this.transform.position.z + travel * .55);
                        this.transform.position.y = Math.abs(Math.sin(t * 9 + fan.phase)) * .035 * travel;
                        this.transform.rotation.y += (transition.attendanceMotion === 'leaving' ? Math.PI : 0) * travel;
                    }
                }
                const featuredGesture=featuredFanGesture(focus,fan.personality,waveClock,
                    !reduced && this.venue?.kind!=='tv_studio' && !area.runway && !transition.attendanceMotion && !transition.singerCue && event.pit===0 && event.surf===0 && !pit.running && /^(bounce|cheer|roar)$/.test(reaction)
                    && mode!==0 && (previous===mode || blend>=.999));
                if(featuredGesture){
                    previousAmount=amount;previous=mode;mode=featuredGesture.mode;blend=featuredGesture.weight;amount=1;
                }
                const pair=socialEnabled?this.neighbourPairs.get(fan.rank):undefined;
                if(pair && Math.abs(pair.a.x-pair.b.x)*width>=.55 && Math.abs(pair.a.x-pair.b.x)*width<=1.4){
                    const cue=neighbourCheer(pair,fan.rank,t,energy,target,true);
                    if(cue){
                        this.transform.rotation.y+=cue.yaw;
                        this.transform.rotation.z+=cue.roll;
                        this.transform.position.y=Math.max(this.transform.position.y,cue.lift);
                        // Reuse the raised-arms pose and only blend from a settled
                        // base reaction, so explicit transitions remain authoritative.
                        if(cue.cheer>.001 && blend>=.999 && mode!==2){
                            previous=mode;mode=2;blend=cue.cheer;amount=Math.max(.3,fanEnergy);
                        }
                    }
                }
                this.transform.updateMatrix();
                mesh.setMatrixAt(mesh.count, this.transform.matrix);
                this.contactShadows?.add(this.transform.position.x,this.transform.position.y,this.transform.position.z,this.transform.scale.x,mode!==9);
                // Pack old/current pose and blend into the existing attribute: some
                // mobile GPUs cannot link one more attribute beside the seven poses.
                const oldMode = reduced || mode === 8 || mode === 9 ? mode : previous;
                const poseBlend = reduced || mode === 8 || mode === 9 ? 1 : blend;
                const oldAmount = reduced ? 0 : previousAmount;
                motion.setXYZW(mesh.count, mode + oldMode * 16 + poseBlend * .5,
                    fan.phase + 16 * Math.round(oldAmount * 255), fan.pace, amount);
                const instance = mesh.count++;
                if ((mode === 5 || oldMode === 5 && poseBlend < 1) && !reduced) {
                    const screen = blendedCrowdHand(handPoses, motion.getX(instance), motion.getY(instance), motion.getZ(instance), motion.getW(instance), this.time.value)
                        .add(this.phoneOffset).applyMatrix4(this.transform.matrix);
                    this.transform.position.copy(screen);
                    const visibility = mode === 5 ? (oldMode===5 ? 1 : poseBlend) : 1-poseBlend;
                    const light=phoneLight(transition.rhythmSeconds??t,fan.personality,visibility);
                    this.transform.scale.multiplyScalar(visibility);
                    this.transform.updateMatrix();
                    this.phones.setColorAt(phoneCount,this.phoneTint.copy(this.phoneCool).lerp(this.phoneWarm,light.warmth).multiplyScalar(light.brightness));
                    this.phones.setMatrixAt(phoneCount++, this.transform.matrix);
                }
            }
            mesh.instanceMatrix.needsUpdate = true;
            motion.needsUpdate = true;
        }
        this.contactShadows?.end();
        this.phones.count = phoneCount;
        this.phones.instanceMatrix.needsUpdate = true;
        if(this.phones.instanceColor) this.phones.instanceColor.needsUpdate=true;
    }
    // Geometry/material ownership remains with the scene disposer (including shader pose attributes).
    dispose() { this.batches = []; this.allFans = []; this.neighbourPairs.clear(); this.contactShadows?.hide(); this.contactShadows=null; }
}
export async function loadBand(
    scene: T.Scene,
    manager: T.LoadingManager,
    lineup?: ConcertPerformer[],
    seed?: number,
    venue?: VenueProfile,
    avatarQuality: AvatarVisualQuality = 'high',
    merchCrowdSignal: MerchCrowdSignal | null = null,
    crowdGenre: string | null = null,
) {
    const curatedFiles = lineup?.flatMap(p => requiredCuratedGarmentFiles(p.richClothing ?? [], p.appearance.body.frame)) ?? [];
    const donorFiles = lineup?.flatMap(p => requiredCuratedDonorModelFiles(p.richClothing ?? [], p.appearance.body.frame)) ?? [];
    const lineupAppearances = lineup?.map(p => p.appearance) ?? [];
    const library = await loadModelLibrary([
        'casual.glb',
        'punk.glb',
        'suit.glb',
        ...requiredModelFiles([...lineupAppearances, ...crowdAppearances(seed ?? 85043, crowdGenre)]),
        ...donorFiles,
    ], manager);
    await loadOptionalCuratedGarments(library, curatedFiles, manager);
    const casual = library.get('casual.glb')!, punk = library.get('punk.glb')!, suit = library.get('suit.glb')!;
    const cymbals: T.Object3D[] = [];
    try {
        const actors = lineup ? lineup.map(p => {
            const assembled = assemblePlayerModel(
                library,
                p.appearance,
                visibleTattoosForPresentation(p.tattoos ?? [], { appearance: p.appearance, clothing: p.richClothing ?? [], presentation: 'stage' }),
                p.richClothing,
                avatarQuality,
                'stage',
                p.merchWearable ?? null,
            );
            const actor = new Musician(assembled, p.role, p.position, p.phase, undefined, p.appearance, p.instrument, p.vocal, p.richClothing, p.instrumentSkin, library, p.luthieryInstrument, p.stageEquipment);
            disposeModel(assembled);
            actor.id = p.id;
            actor.root.name = p.displayName;
            actor.root.visible = false;
            return actor;
        }) : [new Musician(punk, 'vocals', [0, .9, -.97], 0, '#5f354a'), new Musician(casual, 'guitar', [-2.65, .9, -1.35], 1.2, '#577386'), new Musician(suit, 'bass', [2.7, .9, -1.65], 2.6, '#254c47'), new Musician(casual, 'drums', [.8, 1.16, -3.58], .8, '#874a47')];
        actors.forEach(actor => { scene.add(actor.root); if (actor.equipment)
            scene.add(actor.equipment); });
        const crowdMerch = lineup?.find(p => p.merchWearable?.design_id === merchCrowdSignal?.designId)?.merchWearable
            ?? lineup?.find(p => p.merchWearable)?.merchWearable
            ?? null;
        const crowd = new DemoCrowd([casual, library.get('female-casual.glb') ?? suit, punk], scene, seed, venue, library, crowdMerch, merchCrowdSignal, crowdGenre);
        return { actors, crowd, cymbals };
    }
    finally {
        library.forEach(disposeModel);
    }
}
