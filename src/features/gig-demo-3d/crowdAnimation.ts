import { FEATURED_FAN_GLSL } from './featuredFanGesture';
import { CROWD_HEADBANG_GLSL } from './crowdHeadbang';
import { cheerMode, CROWD_CHEER_GLSL } from './crowdCheering';
import * as T from 'three';
import { defaultAppearance, HAIR_COLORS, FACE_SHAPES, SKIN_DETAILS, EYEBROW_STYLES, type PlayerAppearance } from '@/features/player-model/appearance';
import { seededRandom } from './config';
export const CROWD_VARIANTS = 16;
export const CROWD_LIMIT = 160;
const CROWD_HAIR_STYLES = ['buzz', 'quiff', 'undercut', 'mohawk', 'curtain', 'mullet', 'curls', 'long', 'bald', 'locs_short', 'side_part', 'original'] as const;
const CROWD_FEMININE_HAIR_STYLES = ['bob', 'shoulder', 'layered_long', 'long_waves', 'ponytail', 'high_ponytail', 'side_braid', 'box_braids', 'bun', 'curls', 'pixie', 'undercut'] as const;
// Coordinated outfits rather than independent random colours and garment types.
// Only use supported starter silhouettes; no new assets or inventory entries.
const CROWD_OUTFITS = [
    ['plain-black', 'black-ripped-skinny-jeans', 'combat-boots', '#20232b', '#282830', '#20232b'],
    ['stripe', 'blue-jeans', 'canvas', '#eee8db', '#426baa', '#20232b'],
    ['vintage-charcoal', 'dark-slim-jeans', 'black-boots', '#44464e', '#283954', '#20232b'],
    ['vest', 'denim-shorts', 'canvas-trainers', '#bd3548', '#426baa', '#eee8db'],
    ['plaid', 'black-jeans', 'punk', '#722f46', '#20232b', '#20232b'],
    ['hoodie', 'denim', 'canvas-trainers', '#657386', '#283954', '#eee8db'],
    ['punk', 'punk', 'combat-boots', '#20232b', '#44464e', '#20232b'],
    ['long-sleeve', 'chinos', 'brown-boots', '#3d795b', '#cbb38b', '#54372a'],
    ['plain-white', 'blue-jeans', 'canvas', '#ffffff', '#426baa', '#20232b'],
    ['v-neck', 'black-jeans', 'black-boots', '#722f46', '#20232b', '#20232b'],
    ['zip-hoodie', 'dark-slim-jeans', 'canvas-trainers', '#283954', '#44464e', '#eee8db'],
    ['tank', 'denim-shorts', 'punk', '#8055a2', '#283954', '#20232b'],
    ['casual', 'casual', 'casual', '#338b8d', '#44464e', '#20232b'],
    ['striped-vest', 'mini-skirt', 'black-boots', '#eee8db', '#20232b', '#20232b'],
    ['suit', 'suit', 'suit', '#283954', '#283954', '#20232b'],
    ['pinstripe', 'pleated-skirt', 'two-tone', '#44464e', '#722f46', '#20232b'],
] as const;
/** Bias the wardrobe without making every fan wear a uniform. The final
 * four variants retain the mixed wardrobe regardless of the headline style. */
const GENRE_OUTFITS: Record<string, number[]> = {
    heavy: [0, 2, 4, 6, 9, 13, 10, 11],
    indie: [1, 2, 5, 7, 8, 9, 13, 12],
    pop: [3, 8, 11, 12, 13, 1, 5, 9],
    electronic: [3, 5, 8, 10, 11, 12, 13, 1],
    quiet: [7, 14, 15, 9, 1, 8, 12, 5],
};
function audienceOutfit(index: number, genre?: string | null) {
    const label = (genre ?? '').toLowerCase();
    const key = /metal|hardcore|punk/.test(label) ? 'heavy'
        : /indie|alternative/.test(label) ? 'indie'
        : /electronic|dance|techno|house|trance/.test(label) ? 'electronic'
        : /pop/.test(label) ? 'pop'
        : /jazz|acoustic|folk|classical/.test(label) ? 'quiet' : '';
    const preferred = GENRE_OUTFITS[key];
    return CROWD_OUTFITS[preferred && index < 12 ? preferred[index % preferred.length] : index];
}
/** Reproducible, coordinated concert outfits within the existing batch budget. */
export function crowdAppearances(seed: number, genre?: string | null): PlayerAppearance[] {
    const random = seededRandom(seed), skins = ['#edc7a5', '#d4a373', '#ba8258', '#a96f46', '#8d5524', '#754832', '#593a2d', '#3e2c26'];
    return Array.from({ length: CROWD_VARIANTS }, (_, i) => {
        const a = defaultAppearance(`audience-${seed}-${i}`);
        a.body.frame = i % 2 ? 'feminine' : 'masculine';
        a.body.skin = skins[i % skins.length];
        a.body.height = .9 + random() * .2;
        a.body.build = .85 + random() * .3;
        a.body.muscle = (['natural', 'natural', 'toned', 'athletic'] as const)[i % 4];
        const hairStyles = a.body.frame === 'feminine' ? CROWD_FEMININE_HAIR_STYLES : CROWD_HAIR_STYLES;
        a.head.hairStyle = hairStyles[(Math.floor(i / 2) + Math.abs(seed % hairStyles.length)) % hairStyles.length];
        a.head.hair = HAIR_COLORS[(i + Math.floor(random() * 4)) % HAIR_COLORS.length][1];
        a.head.facialHair = i % 2 ? 'none' : (['none', 'none', 'stubble', 'moustache', 'goatee', 'short_beard', 'full_beard', 'sideburns'] as const)[Math.floor(random() * 8)];
        a.head.faceShape = FACE_SHAPES[i % FACE_SHAPES.length];
        a.head.skinDetail = SKIN_DETAILS[Math.floor(i / 3) % SKIN_DETAILS.length];
        a.head.eyebrowStyle = EYEBROW_STYLES[(i + 2) % EYEBROW_STYLES.length];
        const outfit = audienceOutfit(i, genre);
        for (const [index, slot] of (['top', 'bottom', 'footwear'] as const).entries()) {
            a.equipment[slot].itemId = `starter.${slot}.${outfit[index]}`;
            a.equipment[slot].color = outfit[index + 3];
        }
        return a;
    });
}
export type CrowdMotion = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 10 | 11;

function televisionCrowdMotion(reaction: string, personality: number, seconds: number): CrowdMotion | null {
    if (!reaction.startsWith('tv_')) return null;
    const cue = (Math.floor(seconds / 2.75) + Math.floor(personality * 11)) % 8;
    switch (reaction) {
        case 'tv_nervous':
            return personality < .58 ? 0 : cue % 3 === 0 ? 3 : 1;
        case 'tv_settled':
            return ([1, 1, 3, 1, 2, 1, 3, 0] as const)[cue];
        case 'tv_warm':
            return ([3, 1, 3, 2, 4, 1, 3, 2] as const)[cue];
        case 'tv_loud':
            return ([3, 2, 4, 3, 6, 2, 4, 3] as const)[cue];
        case 'tv_roaring':
            return ([6, 3, 2, 6, 4, 7, 3, 6] as const)[cue];
        default:
            return null;
    }
}

/** Front rows respond more strongly; individual temperament keeps the back
 * from becoming a uniformly passive block. No random state or frame history. */
export function localCrowdEnergy(energy: number, depth: number, personality: number) {
    const base = T.MathUtils.clamp(energy, 0, 1);
    const row = T.MathUtils.clamp(depth, 0, 1);
    const temperament = T.MathUtils.clamp(personality, 0, 1);
    return T.MathUtils.clamp(base * (.98 - row * .28 + temperament * .32), 0, 1);
}

/** Motion choice is derived from time and identity, never accumulated between frames. */
export function crowdMotion(reaction: string, energy: number, personality: number, seconds: number, genre?: string | null): CrowdMotion {
    const mode=baseCrowdMotion(reaction,energy,personality,seconds,genre);
    return mode===2 && /^(bounce|dance|auto)$/.test(reaction) ? cheerMode(personality) : mode;
}
function baseCrowdMotion(reaction: string, energy: number, personality: number, seconds: number, genre?: string | null): CrowdMotion {
    const time = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
    const television = televisionCrowdMotion(reaction, personality, time);
    if (television !== null) return television;
    if (reaction === 'still' || reaction === 'disperse')
        return 0;
    if (reaction === 'phone_lights')
        return personality < .62 ? 5 : 1;
    if (reaction === 'wave')
        return personality < .88 ? 4 : 1;
    if (/applause|clap/.test(reaction))
        return personality < .68 ? 3 : personality < .85 ? 2 : personality < .96 ? 1 : 0;
    if (/jump|mosh/.test(reaction))
        return personality < .55 ? 6 : personality < .8 ? 7 : personality < .94 ? 2 : 1;
    if (/sway|singalong/.test(reaction))
        return personality < .8 ? 1 : 4;
    if (/cheer|roar/.test(reaction))
        return personality < .44 ? cheerMode((personality/.44)*.999) : personality < .76 ? 3 : personality < .93 ? 1 : 0;
    const activity = (Math.floor(time / 7 + personality * 13) + Math.floor(personality * 17)) % 7;
    if (energy < .25)
        return personality < .65 ? 0 : 1;
    // Only ordinary movement is styled by genre. Explicit recorded reactions
    // (including television cues, applause and phone lights) take precedence.
    const label = (genre ?? '').toLowerCase();
    if (/metal|hardcore|punk/.test(label))
        return ([7, 6, 2, 7, 1, 6, 3] as const)[energy > .6 ? activity : activity % 3];
    if (/jazz|acoustic|folk|classical/.test(label))
        return ([0, 1, 1, 3, 0, 1, 3] as const)[activity];
    if (/electronic|dance|techno|house|trance/.test(label))
        return ([1, 7, 1, 6, 7, 1, 2] as const)[energy > .6 ? activity : activity % 3];
    if (/pop/.test(label))
        return ([1, 4, 1, 3, 2, 1, 6] as const)[energy > .6 ? activity : activity % 3];
    if (/indie|alternative/.test(label))
        return ([1, 1, 3, 4, 1, 2, 7] as const)[energy > .6 ? activity : activity % 3];
    return ([1, 1, 3, 2, 7, 1, 6] as const)[energy > .6 ? activity : activity % 3];
}
/** Seven baked pose keyframes interpolate on the GPU. Flat shading computes the
 * moved face normals, so lighting follows articulation without extra attributes. */
export function crowdMaterial(time: {
    value: number;
}, headbangEnabled = true) {
    const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: .88, flatShading: true });
    material.customProgramCacheKey = () => 'crowd-articulation-v6';
    material.onBeforeCompile = shader => {
        shader.uniforms.crowdTime = time;
        shader.uniforms.crowdHeadbangEnabled = {value: headbangEnabled ? 1 : 0};
        shader.vertexShader = `attribute vec3 poseRaised;
attribute vec3 poseClapOpen;
attribute vec3 poseClapClosed;
attribute vec3 poseDanceLeft;
attribute vec3 poseDanceRight;
attribute vec3 poseRunLeft;
attribute vec3 poseRunRight;
attribute vec4 crowdMotion;
uniform float crowdTime;
uniform float crowdHeadbangEnabled;
${shader.vertexShader}`;
        shader.vertexShader = shader.vertexShader.replace('void main() {', `
${CROWD_CHEER_GLSL}
${CROWD_HEADBANG_GLSL}
${FEATURED_FAN_GLSL}
vec3 crowdPose(float mode, float phase, float amount) {
  vec3 pose = position;
  if (mode < .5) {
    float upper = smoothstep(.8, 1.6, position.y);
    pose.x += sin(phase*.65)*.007*upper*amount;
    pose.z += sin(phase*.43)*.009*upper*amount;
  }
  if (mode > .5 && mode < 1.5) pose = mix(position, mix(poseDanceLeft, poseDanceRight, .5+.5*sin(phase*1.7)), amount);
  if (mode > 1.5 && mode < 2.5) pose = mix(position, poseRaised, (.86+.14*sin(phase*2.1))*amount);
  if (mode > 2.5 && mode < 3.5) pose = mix(position, mix(poseClapOpen, poseClapClosed, .5+.5*cos(phase*12.5663706)), amount);
  if (mode > 3.5 && mode < 4.5) pose = mix(position, poseRaised, amount);
  if (mode > 4.5 && mode < 5.5) pose = mix(position, poseRaised, amount);
  if (mode > 5.5 && mode < 6.5) pose = mix(position, mix(poseDanceRight, poseRaised, .75+.25*sin(phase*5.4)), amount);
  if (mode > 6.5 && mode < 7.5) {
    pose = mix(position, mix(poseDanceLeft, poseDanceRight, .5+.5*sin(phase*4.0)), amount);
    pose = headbangVertex(pose,position,headbangAngle(phase,amount)*crowdHeadbangEnabled,1.44);
  }
  if (mode > 7.5 && mode < 8.5) pose = mix(position, mix(poseRunLeft, poseRunRight, .5+.5*sin(phase*7.2)), amount);
  if (mode > 8.5 && mode < 9.5) pose = mix(position, mix(poseDanceLeft, poseDanceRight, .5+.5*sin(phase*1.6)), .35*amount);
  if (mode > 9.5 && mode < 11.5) pose = mix(position, poseRaised, cheerSideMask(position.x,mode)*(.76+.24*sin(phase*2.8))*amount);
  if (mode > 11.5 && mode < 13.5) pose = mix(position, mix(poseClapOpen,poseRaised,.22+.05*sin(phase*2.1)),featuredArmMask(position.x,mode)*amount);
  return pose;
}
void main() {`);
        shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
float mode = floor(mod(crowdMotion.x, 16.0));
float previousMode = floor(crowdMotion.x / 16.0);
float blend = fract(crowdMotion.x) * 2.0;
float previousAmount = floor(crowdMotion.y / 16.0) / 255.0;
float phase = crowdTime * crowdMotion.z + mod(crowdMotion.y, 16.0);
vec3 transformed = mix(crowdPose(previousMode, phase, previousAmount),
  crowdPose(mode, phase, crowdMotion.w), blend);
`);
    };
    return material;
}
