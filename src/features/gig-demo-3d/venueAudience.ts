import { CROWD_HEADBANG_GLSL } from './crowdHeadbang';
import { CROWD_CHEER_GLSL } from './crowdCheering';
import * as T from 'three';
import type { CrowdTransition } from './showMotion';
import { reactionBlend, CROWD_WAVE_GLSL } from './showMotion';
import { AUDIENCE_RESPONSE_GLSL } from './audienceInteraction';
import { PHONE_LIGHT_GLSL } from './phoneLights';
import { crowdDanceStyle, ordinaryCrowdDance, CROWD_DANCE_GLSL } from './crowdDance';
import { fanWearsBandMerch } from '@/features/player-model/merchWearables';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seededRandom } from './config';
import { productionLayout } from './venueProduction';
import type { VenueProfile } from './venueProfile';
import { resolveTotpStudioStageGeometry } from './totpStudioGeometry';
export type AudiencePlace = [number, number, number, number];
export const AUDIENCE_BUDGET = 12000;

/** TOTP keeps the detailed front crowd in the central camera-visible pocket rather than
 * spilling those high-detail fans over Stage B, Rock Stage or the studio-floor set. */
export function detailedCrowdArea(p?: VenueProfile) {
    if (p?.kind === 'tv_studio') return { width: Math.min(8.0, p.crowdWidth), depth: Math.min(3.6, p.crowdDepth), front: 1.75, runway: false };
    return { width: Math.min(13, p?.crowdWidth ?? 13), depth: Math.min(11, p?.crowdDepth ?? 11), front: 2.15, runway: !!p && productionLayout(p).runway };
}

export function isTvStudioAudienceBlocked(x: number, z: number, p: VenueProfile): boolean {
    if (p.kind !== 'tv_studio') return false;
    const inRect = (cx: number, cz: number, halfWidth: number, halfDepth: number) => Math.abs(x - cx) < halfWidth && Math.abs(z - cz) < halfDepth;
    const inCircle = (cx: number, cz: number, radius: number) => Math.hypot(x - cx, z - cz) < radius;

    // Keep the audience outside every physical performance deck plus a floor-crew
    // margin. This uses the same geometry contract as the performers and cameras.
    for (const stage of ['stage_b', 'rock_stage', 'studio_floor'] as const) {
        const geometry = resolveTotpStudioStageGeometry(stage, p);
        const margin = stage === 'studio_floor' ? .45 : .35;
        if (stage === 'studio_floor') {
            if (inCircle(geometry.centerX, geometry.centerZ, geometry.deckWidth / 2 + margin)) return true;
        } else if (inRect(
            geometry.centerX,
            geometry.centerZ,
            geometry.deckWidth / 2 + margin,
            geometry.deckDepth / 2 + margin,
        )) return true;
    }

    // Camera/operator pockets and clear tracking lanes.
    if (inCircle(-p.crowdWidth * .58, 4.9, 1.1)) return true;
    if (inCircle(p.crowdWidth * .42, 5.3, 1.1)) return true;
    if (inCircle(p.stageWidth * .24, 2.55, .9)) return true;
    if (inCircle(-.9, 1.75, .82)) return true; // additional shoulder-camera lane
    if (inCircle(p.crowdWidth * .58, 7.4, 1.25)) return true;
    if (inRect(0, 3.55, .58, 2.4)) return true; // central camera/tracking aisle
    if (inRect(-p.crowdWidth * .32, 4.7, .44, 1.8)) return true;
    if (inRect(p.crowdWidth * .32, 5.1, .44, 1.8)) return true;

    return false;
}

/** Complete low-poly anatomy and separate skin, hair and clothing colours. */
export function audienceHumanGeometry(kind: number, seated = false, shirtOverride?: T.Color | null, pose: 'idle' | 'raised' | 'clapOpen' | 'clapClosed' = 'idle') {
    const parts: T.BufferGeometry[] = [], skin = new T.Color(['#d7a67e', '#915d3e', '#b88360', '#593b2c'][kind % 4]), shirt = shirtOverride?.clone() ?? new T.Color(['#335369', '#873f47', '#3d6652', '#786080'][kind % 4]), trousers = new T.Color(['#283340', '#393237', '#283131', '#3b3549'][kind % 4]), hair = new T.Color(['#342923', '#272229', '#98734d', '#432d25'][kind % 4]), shoe = new T.Color('#20232a');
    const add = (g: T.BufferGeometry, colour: T.Color, screen = false) => { const geometry = g.index ? g.toNonIndexed() : g; const n = geometry.attributes.position.count, colors = new Float32Array(n * 3); for (let i = 0; i < n; i++) colors.set(colour.toArray(), i * 3); geometry.setAttribute('color', new T.BufferAttribute(colors, 3)); geometry.deleteAttribute('uv'); geometry.setAttribute('audienceScreen', new T.BufferAttribute(new Float32Array(n).fill(screen ? 1 : 0), 1)); parts.push(geometry); if (g !== geometry) g.dispose(); };
    const limb = (a: number[], b: number[], radius: number, colour: T.Color) => { const av = new T.Vector3(...a), bv = new T.Vector3(...b), g = new T.CylinderGeometry(radius, radius * .9, av.distanceTo(bv), 5, 1, true); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), bv.clone().sub(av).normalize())); g.translate(...av.add(bv).multiplyScalar(.5).toArray()); add(g, colour); };
    const hips = seated ? .52 : .84, shoulder = hips + .49;
    const torso = new T.CylinderGeometry(.22, .16, .5, 6, 1, false); torso.scale(1, 1, .62); torso.translate(0, hips + .24, 0); add(torso, shirt);
    limb([0, shoulder - .02, 0], [0, shoulder + .13, 0], .06, skin);
    const head = new T.SphereGeometry(.145, 8, 6); head.scale(.82, 1.15, .9); head.translate(0, shoulder + .26, 0); add(head, skin);
    const cap = new T.SphereGeometry(.15, 8, 3, 0, Math.PI * 2, 0, Math.PI * .52); cap.scale(.84, 1.12, .93); cap.translate(0, shoulder + .27, -.01); add(cap, hair);
    for (const side of [-1, 1]) {
        const x = side * .105, knee = seated ? [side * .13, .42, .3] : [x, .45, .015], foot = seated ? [side * .13, .04, .35] : [x, .06, 0];
        limb([x, hips, 0], knee, .082, trousers); limb(knee, foot, .065, trousers);
        const boot = new T.BoxGeometry(.13, .09, .23); boot.translate(foot[0], .045, foot[2] + .035); add(boot, shoe);
        const raised = pose === 'raised' || (!seated && pose === 'idle' && kind % 3 === 1 && side === 1), elbow = raised ? [side * .31, shoulder + .12, .03] : [side * .29, shoulder - .22, .05], hand = raised ? [side * .28, shoulder + .48, .12] : [side * .3, shoulder - .42, .13];
        if (pose === 'clapOpen' || pose === 'clapClosed') {
            elbow.splice(0, 3, side * .29, shoulder - .14, .17);
            hand.splice(0, 3, side * (pose === 'clapClosed' ? .045 : .24), shoulder - .06, .36);
        }
        limb([side * .19, shoulder - .04, 0], elbow, .062, shirt); limb(elbow, hand, .044, skin);
        if (kind % 4 === 2 && side === 1) {
            const phone = new T.BoxGeometry(.065, .12, .012); phone.translate(hand[0], hand[1] + .045, hand[2]); add(phone, new T.Color('#151923'));
            const screen = new T.BoxGeometry(.052, .096, .014); screen.translate(hand[0], hand[1] + .045, hand[2] + .002); add(screen, new T.Color('#cce9ff'), true);
        }
        const palm = new T.SphereGeometry(.05, 5, 3); palm.translate(...hand as [number, number, number]); add(palm, skin);
    }
    const geometry = mergeGeometries(parts, false)!; parts.forEach(g => g.dispose()); geometry.computeBoundingBox(); return geometry;
}

export function audienceFloorPlaces(p: VenueProfile): AudiencePlace[] {
    const detail = detailedCrowdArea(p), places: AudiencePlace[] = [], runway = detail.runway;
    for (let row = 0, z = 2.4; z < p.crowdDepth + 2; row++, z += .72)
        for (let x = -p.crowdWidth / 2 + .4 + (row % 2) * .34; x < p.crowdWidth / 2 - .35; x += .68) {
            if (Math.abs(x) < detail.width * .57 + .45 + (runway && z < 10 ? 3.8 : 0) && z < detail.front + detail.depth + 1.5) continue;
            if (runway && z < 10 && Math.abs(x) < 3.6) continue;
            if (p.capacity > 3000 && Math.abs(x - p.crowdWidth * .27) < .65) continue;
            if (p.kind === 'amphitheatre' && Math.hypot(x, z - 2) >= p.crowdDepth * .45 - .85) continue;
            if (isTvStudioAudienceBlocked(x, z, p)) continue;
            places.push([x, 0, z, Math.PI]);
        }
    return places;
}

export function buildVenueAudience(parent: T.Group, p: VenueProfile, seed: number, seats: AudiencePlace[], merchColor?: string | null, merchChance = 0) {
    const random = seededRandom(seed), root = new T.Group(); root.name = 'venue-distant-audience'; parent.add(root);
    const television = p.kind === 'tv_studio';
    const all = [...audienceFloorPlaces(p).map(point => ({ point, seated: false })), ...seats.map(point => ({ point, seated: true }))];
    for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
    const maximum = Math.min(AUDIENCE_BUDGET, Math.max(0, p.capacity - 160), all.length);
    const validMerch = !!merchColor && /^#[0-9a-f]{6}$/i.test(merchColor) && merchChance > 0;
    const buckets: ({ point: AudiencePlace; rank: number; })[][] = Array.from({ length: 16 }, () => []);
    for (let i = 0; i < maximum; i++) {
        const entry = all[Math.floor(i * all.length / maximum)], kind = (entry.seated ? 4 : 0) + i % 4;
        const wearsMerch = validMerch && fanWearsBandMerch(String(seed), i, merchChance);
        buckets[kind + (wearsMerch ? 8 : 0)].push({ point: entry.point, rank: i });
    }
    const reaction = { value: 0 }, previousReaction = { value: 0 }, blend = { value: 1 };
    const singerPosition = { value: new T.Vector4(0,0,10,0) }, singerMode = { value: 0 };
    root.userData.singerPosition = singerPosition; root.userData.singerMode = singerMode;
    const danceStyle = {value:new T.Vector4(.7,.7,.65,1)}, danceMix={value:0};
    root.userData.danceStyle=danceStyle;root.userData.danceMix=danceMix;
    const clock = { value: 0 }, strength = { value: 0 }, televisionMix = { value: television ? 1 : 0 };
    root.userData.reaction = reaction; root.userData.previousReaction = previousReaction; root.userData.blend = blend;
    root.userData.clock = clock; root.userData.strength = strength; root.userData.televisionAudience = television; root.userData.maxCount = maximum; root.userData.capacity = p.capacity;
    if (merchColor && /^#[0-9a-f]{6}$/i.test(merchColor)) root.userData.merchColor = merchColor;
    const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: .92, flatShading: true });
    material.customProgramCacheKey = () => television ? 'anatomical-audience-tv-v13' : 'anatomical-audience-v13';
    material.onBeforeCompile = shader => {
        shader.uniforms.audienceTime = clock;
        shader.uniforms.audienceDanceStyle=danceStyle;shader.uniforms.audienceDanceMix=danceMix;
        shader.vertexShader='uniform vec4 audienceDanceStyle;\nuniform float audienceDanceMix;\n'+shader.vertexShader;
        shader.uniforms.singerPosition = singerPosition; shader.uniforms.singerMode = singerMode;
        shader.vertexShader = 'uniform vec4 singerPosition;\nuniform float singerMode;\n' + shader.vertexShader;
        shader.uniforms.audienceWidth = { value: p.crowdWidth };
        shader.uniforms.audienceDepth = { value: Math.max(1, p.crowdDepth) };
        shader.uniforms.audienceReaction = reaction; shader.uniforms.audiencePreviousReaction = previousReaction; shader.uniforms.audienceBlend = blend;
        shader.uniforms.audienceMotion = strength;
        shader.uniforms.audienceTelevision = televisionMix;
        shader.vertexShader = 'uniform float audienceDepth;\nuniform float audienceWidth;\nattribute vec3 audienceRaised;\nattribute vec3 audienceClapOpen;\nattribute vec3 audienceClapClosed;\nuniform float audienceReaction;\nuniform float audiencePreviousReaction;\nuniform float audienceBlend;\nuniform float audienceTime;\nuniform float audienceMotion;\nuniform float audienceTelevision;\n' + shader.vertexShader;
        shader.vertexShader = 'attribute float audienceScreen;\nvarying float audienceScreenGlow;\n' + shader.vertexShader;
        shader.fragmentShader = 'varying float audienceScreenGlow;\n' + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += vec3(.48,.74,1.) * audienceScreenGlow * 1.8;`);
        shader.vertexShader = shader.vertexShader.replace('void main() {', `
${CROWD_WAVE_GLSL}
${AUDIENCE_RESPONSE_GLSL}
${PHONE_LIGHT_GLSL}
${CROWD_DANCE_GLSL}
${CROWD_CHEER_GLSL}
${CROWD_HEADBANG_GLSL}
vec3 audiencePose(float reaction, float phase) {
  vec3 pose = position;
  float pocket = sin(phase*.37)*.5+.5;
  float identity = fract(sin(phase*19.13)*43758.5453);
  float individualClock = audienceTime*(.88+.24*identity)+identity*.5;
  float clapClock = mix(individualClock,audienceTime,audienceTelevision);
  if (reaction > .5 && reaction < 1.5) {
    float cheerMode=identity<.36?10.:identity<.68?11.:2.;
    float mask=mix(cheerSideMask(position.x,cheerMode),1.,audienceTelevision);
    float pulse=mix(.76+.24*sin(individualClock*2.8+phase),1.,audienceTelevision);
    pose = mix(position, audienceRaised, smoothstep(.45,.8,pocket)*mask*pulse);
  }
  if (reaction > 1.5 && reaction < 2.5) pose = mix(position, mix(audienceClapOpen, audienceClapClosed, .5+.5*cos(clapClock*12.5663706)), mix(.55+.4*pocket,.9,audienceTelevision));
  if (reaction > 2.5 && reaction < 3.5) {
    pose = mix(position, audienceRaised, crowdWave(audienceTime, instanceMatrix[3].x, audienceWidth));
  }
  if (reaction > 3.5 && reaction < 4.5) pose = mix(position, audienceRaised, smoothstep(.25,.65,identity));
  if (reaction > 4.5) pose = mix(position, audienceRaised, smoothstep(.45,.8,pocket));
  return pose;
}
void main() {`);
        shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `float phase=instanceMatrix[3].x*1.73+instanceMatrix[3].z*.91;\nvec3 transformed=mix(audiencePose(audiencePreviousReaction,phase),audiencePose(audienceReaction,phase),audienceBlend);\nfloat singerDistance=length(vec2(instanceMatrix[3].x-singerPosition.x,max(0.,instanceMatrix[3].z-2.15)));\nfloat singerWeight=singerResponseWeight(singerDistance,fract(sin(phase)*43758.5453),singerPosition.y,singerPosition.z,singerPosition.w);\nvec3 singerPose=singerMode>1.5?mix(audienceClapOpen,audienceClapClosed,.5+.5*cos(audienceTime*12.5663706)):audienceRaised;\ntransformed=mix(transformed,singerPose,singerWeight*(1.-audienceTelevision));\nfloat phoneCue=mix((1.-step(.5,abs(audiencePreviousReaction-4.))),(1.-step(.5,abs(audienceReaction-4.))),audienceBlend);\nfloat phoneIdentity=fract(sin(phase*19.13)*43758.5453);\nfloat phoneRaised=smoothstep(.25,.65,phoneIdentity);\naudienceScreenGlow=audienceScreen*phoneCue*phoneRaised*phoneBrightness(audienceTime,phoneIdentity,1.)*(1.-audienceTelevision);\nfloat weight=smoothstep(.6,1.7,position.y);\nfloat tvPulse=(sin(audienceTime*2.1+phase)*.5+.5);\nfloat depth=clamp((instanceMatrix[3].z-2.0)/audienceDepth,0.,1.);\nfloat sectionPulse=.78+.22*sin(floor(instanceMatrix[3].x/5.)*1.7+floor(instanceMatrix[3].z/6.)*2.3+audienceTime*.55);\nfloat localEnergy=mix((1.-depth*.32)*sectionPulse,1.,audienceTelevision);\nfloat sway=(.028+audienceTelevision*.022)*localEnergy;\nfloat bounce=(.035+audienceTelevision*.035)*localEnergy;\ntransformed.x+=sin(audienceTime*(1.5+audienceTelevision*.55)+phase)*sway*weight*audienceMotion;\nfloat fanIdentity=fract(sin(phase)*43758.5453);\nfloat beatBounce=pow(max(0.,sin(audienceTime*12.5663706144+(fanIdentity-.5)*2.8)),1.5)*(.45+.55*smoothstep(0.,1.,.5+.5*sin(audienceTime*3.14159265+fanIdentity*19.)));\nfloat beatMix=mix(1.-step(.5,abs(audiencePreviousReaction-5.)),1.-step(.5,abs(audienceReaction-5.)),audienceBlend)*(1.-audienceTelevision);\ntransformed.y+=mix(max(0.,sin(audienceTime*(4.0+audienceTelevision*1.2)+phase)),beatBounce,beatMix)*bounce*audienceMotion*weight;\ntransformed.z+=cos(audienceTime*1.25+phase)*.018*audienceTelevision*weight*audienceMotion;\ntransformed.x+=sin(audienceTime*3.4+phase*1.7)*.018*tvPulse*audienceTelevision*weight*audienceMotion;\nfloat danceWeight=audienceDanceMix*(1.-audienceTelevision)*(1.-singerWeight)*localEnergy*audienceMotion;\nfloat danceActivity=danceParticipation(audienceTime,fanIdentity);\nfloat dancePhase=audienceTime*(.85+.3*fanIdentity)*audienceDanceStyle.w+fanIdentity*19.;\nfloat dancePulse=max(0.,sin(dancePhase*12.5663706144));\ntransformed.x+=sin(dancePhase*3.14159265)*.065*audienceDanceStyle.x*danceActivity*danceWeight*weight;\ntransformed.z+=sin(dancePhase*6.2831853)*.035*audienceDanceStyle.y*danceActivity*danceWeight*weight;\nfloat neckPivot=1.38;\ntransformed=headbangVertex(transformed,position,headbangAngle(dancePhase,audienceDanceStyle.y*danceWeight)*danceActivity,neckPivot);\ntransformed.y+=dancePulse*dancePulse*.035*audienceDanceStyle.z*danceActivity*danceWeight*weight;\n`);
    };
    for (let bucket = 0; bucket < 16; bucket++) {
        const rows = buckets[bucket]; if (!rows.length) continue;
        const merch = bucket >= 8 && merchColor ? new T.Color(merchColor) : null, kind = bucket % 8;
        const mesh = new T.InstancedMesh(audienceHumanGeometry(kind % 4, kind >= 4, merch), material, rows.length); mesh.name = `audience-humans-${kind}-${merch ? 'merch' : 'regular'}`; mesh.userData.ranks = rows.map(row => row.rank); mesh.userData.maxCount = rows.length; mesh.frustumCulled = false;
        const transform = new T.Object3D();
        rows.forEach(({ point: [x, y, z, yaw] }, i) => {
            // Seated hips must remain attached to the cushion during motion.
            const seated = kind >= 4;
            transform.position.set(x + (seated ? 0 : (random() - .5) * .08), y, z + (seated ? 0 : (random() - .5) * .08));
            transform.rotation.y = yaw + (seated ? 0 : (random() - .5) * .16);
            const height = seated ? 1 : .9 + random() * .15;
            transform.scale.set(seated ? 1 : .9 + random() * .17, height, seated ? 1 : .9 + random() * .1);
            transform.updateMatrix(); mesh.setMatrixAt(i, transform.matrix);
        });
        for (const [pose, attribute] of [['raised', 'audienceRaised'], ['clapOpen', 'audienceClapOpen'], ['clapClosed', 'audienceClapClosed']] as const) {
            const posed = audienceHumanGeometry(kind % 4, kind >= 4, merch, pose);
            mesh.geometry.setAttribute(attribute, posed.attributes.position.clone()); posed.dispose();
        }
        mesh.count = 0; root.add(mesh);
    }
    return root;
}

export function updateVenueAudience(root: T.Group, occupancy: number, seconds: number, reduced: boolean, energy: number, frontCount = 0, reaction = 'still', transition: CrowdTransition = {}) {
    const safe = Number.isFinite(occupancy) ? T.MathUtils.clamp(occupancy, 0, 1) : 0, limit = Math.min(Math.round(root.userData.maxCount * safe), Math.max(0, Math.floor(root.userData.capacity * safe) - frontCount));
    const televisionBoost = root.userData.televisionAudience ? 1.35 : 1;
    const mode = (cue: string) => /applause|clap/.test(cue) ? 2 : cue === 'wave' ? 3 : cue === 'phone_lights' ? 4 : /^(jump|bounce)$/.test(cue) ? 5 : /cheer|jump|bounce|roar|mosh/.test(cue) ? 1 : 0;
    const cue = transition.singerCue;
    const respond = !reduced && !root.userData.televisionAudience && cue && /^(bounce|cheer|roar)$/.test(reaction) && /^(wave|singalong|crowd_interaction)$/.test(cue.action);
    if(root.userData.singerPosition) root.userData.singerPosition.value.set(respond?cue.x:0,respond?cue.progress:0,respond?cue.reach??10:10,respond?cue.strength??1:0);
    if(root.userData.singerMode) root.userData.singerMode.value=respond && cue.action==='crowd_interaction'?2:1;
    root.userData.reaction.value = reduced ? 0 : mode(reaction);
    root.userData.previousReaction.value = reduced ? 0 : mode(transition.previousReaction ?? reaction);
    root.userData.blend.value = reduced ? 1 : reactionBlend(transition.reactionElapsed, .5);
    root.userData.clock.value = reduced ? 0 : transition.rhythmSeconds ?? seconds;
    const dance=crowdDanceStyle(transition.genre);
    if(root.userData.danceStyle) root.userData.danceStyle.value.set(dance.sway,dance.nod,dance.bounce,dance.rate);
    if(root.userData.danceMix) root.userData.danceMix.value=reduced||root.userData.televisionAudience||transition.attendanceMotion ? 0 : T.MathUtils.lerp(ordinaryCrowdDance(transition.previousReaction??reaction)?1:0,ordinaryCrowdDance(reaction)?1:0,root.userData.blend.value);
    root.userData.strength.value = reduced ? 0 : T.MathUtils.clamp(energy * televisionBoost, 0, 1.35);
    root.children.forEach(child => { if (!(child instanceof T.InstancedMesh)) return; const ranks = child.userData.ranks as number[]; let count = 0; while (count < ranks.length && ranks[count] < limit) count++; child.count = count; });
}
