/** Pure replay-time motion. No accumulated state: pausing and seeking are exact. */
export const smoothMotion = (value: number) => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};

/** Stylised syllables and breath breaks; deliberately not audio lip sync. */
export function vocalPhrase(seconds: number, phase: number) {
  const time = seconds + phase * .37;
  const phrase = ((time % 6.8) + 6.8) % 6.8;
  const singing = smoothMotion(phrase / .25) * (1 - smoothMotion((phrase - 5.25) / .65));
  const syllable = .25 + .5 * Math.pow(Math.sin(time * 8.3), 2) + .25 * Math.pow(Math.sin(time * 13.7 + .8), 2);
  // Smoothly alternate rounded and spread vowel shapes, with brief
  // consonant closures and a longer breath at the phrase boundary.
  const vowel = .5 + .5 * Math.sin(time * 3.7 + phase * .21);
  const consonant = Math.pow(.5 + .5 * Math.cos(time * 17.1 + phase), 12);
  const opening = singing * syllable * (1 - consonant * .78);
  const width = 1 + singing * (.14 - vowel * .43);
  return { singing, opening, breath: 1 - singing, width };
}

const GESTURES = [
  [.42, 1.28, .24], [.52, 1.52, .16], [.16, 1.22, .31],
  [.32, 1.05, .30], [.12, 1.38, .26], [.43, 1.12, .33],
] as const;

export function singerGesture(seconds: number, phase: number): [number, number, number] {
  const cue = Math.max(0, seconds + phase) / 3.6;
  const index = Math.floor(cue) % GESTURES.length;
  const from = GESTURES[index], to = GESTURES[(index + 1) % GESTURES.length];
  const blend = smoothMotion(((cue % 1) - .68) / .32);
  return [0, 1, 2].map(axis => from[axis] + (to[axis] - from[axis]) * blend) as [number, number, number];
}

/** Chord changes slide between held fret positions, rather than wandering constantly. */
export function fretPosition(seconds: number, bass: boolean) {
  const phrase = seconds / (bass ? 1.8 : 2.4);
  const notes = bass ? [.69, .75, .71, .77] : [.70, .75, .68, .73];
  const index = Math.floor(phrase) % notes.length;
  const blend = smoothMotion(((phrase % 1) - .82) / .18);
  return notes[index] + (notes[(index + 1) % notes.length] - notes[index]) * blend;
}

/** Section-aware expression, with a gentle envelope so gestures return to
 * neutral before section boundaries. Units: radians and stage metres. */
export function stageExpression(section: string, progress: number, seconds: number, phase: number, energy: number, enabled: boolean, genre?: string | null) {
  const strength = enabled ? smoothMotion((energy - .35) / .65) * smoothMotion(progress / .12) * (1 - smoothMotion((progress - .84) / .16)) : 0;
  const intensity = section === 'breakdown' ? 1 : section === 'solo' ? .85 : section === 'chorus' ? .65 : 0;
  const label = (genre ?? '').toLowerCase();
  const style = /metal|hardcore|punk/.test(label) ? 1.3
    : /jazz|acoustic|folk|classical/.test(label) ? .35
    : /indie|alternative/.test(label) ? .75
    : /pop|electronic|dance/.test(label) ? .65 : 1;
  const amount = strength * intensity * style;
  const nod = .5 - .5 * Math.cos(seconds * Math.PI * 4 + phase);
  return { headPitch: amount * (.04 + nod * .18), torsoPitch: amount * (.025 + nod * .065), stanceWidth: amount * .08 };
}

/** Short deterministic blinks on elapsed time, independent of song tempo. */
export function stageBlink(seconds: number, phase: number, reduced: boolean) {
  if (reduced || !Number.isFinite(seconds) || !Number.isFinite(phase)) return 0;
  const time = Math.max(0, seconds) + Math.abs(phase * .71);
  const cycle = Math.floor(time / 4.6);
  const onset = 1.1 + .8 * (.5 + .5 * Math.sin(cycle * 2.37 + phase));
  const elapsed = time % 4.6 - onset;
  return smoothMotion(elapsed / .075) * (1 - smoothMotion((elapsed - .075) / .12));
}

/** Mutual stage pose: turn away from the other string player slightly, then
 * return to neutral. Do not move either performer or their stage equipment. */
export function pairedStringYaw(subject: readonly number[], partner: readonly number[], progress: number, energy: number) {
  const dx = partner[0] - subject[0], dz = partner[2] - subject[2];
  const distance = Math.hypot(dx, dz);
  if (!Number.isFinite(distance) || distance < 1.65 || distance > 3.4 || Math.abs(dx) < Math.abs(dz) * 1.5) return 0;
  const envelope = smoothMotion(progress / .2) * (1 - smoothMotion((progress - .72) / .28));
  if (envelope === 0 || energy <= .4) return 0;
  return -Math.sign(dx) * .42 * envelope * smoothMotion((energy - .4) / .6);
}

/** Presentation-only harmony phrasing. Backing singers join the lead's
 * common phrase clock in choruses and answer towards the end of verses. */
export function ensembleVocalPhrase(seconds: number, phase: number, section: string, progress: number, role: 'lead' | 'backing' | null) {
  if (role === null) return vocalPhrase(seconds, phase);
  const common = vocalPhrase(seconds, 0);
  const individual = vocalPhrase(seconds, phase);
  const edge = smoothMotion(progress / .12) * (1 - smoothMotion((progress - .86) / .14));
  const chorus = section === 'chorus';
  if (role === 'lead') {
    const sync = chorus ? edge : 0;
    const singing = individual.singing + (common.singing - individual.singing) * sync;
    return { ...individual, singing, opening: individual.opening + (common.opening - individual.opening) * sync, breath: 1 - singing, width: individual.width + (common.width - individual.width) * sync };
  }
  const clock = ((seconds % 6.8) + 6.8) % 6.8;
  const response = smoothMotion((clock - 3.6) / .3) * (1 - smoothMotion((clock - 5.25) / .5));
  const amount = chorus ? .85 : section === 'verse' ? response * .65 : section === 'outro' ? .5 : 0;
  const singing = common.singing * amount * edge;
  return { singing, opening: common.opening * amount * edge, width: 1 + (individual.width - 1) * amount * edge, breath: 1 - singing };
}

/** A restrained mutual duet cue; each singer retains their own microphone. */
export function duetInteraction(subject: readonly number[], partner: readonly number[], progress: number, energy: number) {
  const distance = Math.hypot(partner[0] - subject[0], partner[2] - subject[2]);
  if (!Number.isFinite(distance) || distance < 1.4 || distance > 3.5 || Math.abs(partner[1] - subject[1]) > .2) return 0;
  return .7 * smoothMotion(progress / .18) * (1 - smoothMotion((progress - .78) / .22)) * smoothMotion((energy - .35) / .65);
}

/** Free-arm audience gestures blend in and out of the current hand pose. */
export function audienceSingerGesture(action: string, progress: number, seconds: number) {
  if (!Number.isFinite(progress) || !Number.isFinite(seconds)) return null;
  const blend = smoothMotion(progress / .18) * (1 - smoothMotion((progress - .78) / .22));
  const wave = .5 + .5 * Math.sin(seconds * 5);
  const target: [number, number, number] = /wave/.test(action) ? [.36 + .16 * wave, 1.76 + .09 * wave, .24]
    : /singalong/.test(action) ? [.36, 1.52, .55]
    : /crowd_interaction/.test(action) ? [.44, 1.44, .48]
    : /storytelling/.test(action) ? [.32, 1.25, .38]
    : [.32, 1.68, .25];
  return { target, blend };
}

/** Small anchored garment motion; keep cords on the chest surface. */
export function hoodieCordSway(seconds: number, phase: number, side: number, energy: number, walking: boolean, performing: boolean, reduced: boolean) {
  if (reduced || (!walking && !performing) || ![seconds, phase, side, energy].every(Number.isFinite)) return 0;
  const strength = walking ? .12 : .075 * Math.max(0, Math.min(1, energy));
  return Math.sin(seconds * (walking ? 6.2 : 3.1) + phase + side * .35) * strength;
}

/** Small secondary hair motion, reconstructed from absolute replay time. */
export function stageHairMotion(seconds: number, phase: number, energy: number, walking: boolean, performing: boolean, reduced: boolean): [number, number] {
  if (reduced || (!walking && !performing) || ![seconds, phase, energy].every(Number.isFinite)) return [0, 0];
  const amount = Math.max(0, Math.min(1, energy));
  const strength = walking ? .65 : amount * .6;
  const rate = walking ? 6.2 : 3.2;
  return [Math.sin(seconds * rate + phase - .4) * strength, Math.sin(seconds * rate * .5 + phase - .7) * strength];
}

/** Small outward hem movement; never contract cloth into the legs. */
export function skirtHemMotion(seconds: number, phase: number, energy: number, walking: boolean, performing: boolean, reduced: boolean): [number, number] {
  if (reduced || (!walking && !performing) || ![seconds, phase, energy].every(Number.isFinite)) return [0, 0];
  const strength = walking ? .85 : .55 * Math.max(0, Math.min(1, energy));
  const pulse = .5 + .5 * Math.sin(seconds * (walking ? 6.2 : 3.1) + phase);
  return [strength * pulse, strength * (1 - pulse)];
}

/** Restrained outward garment motion driven by the replay clock. */
export function outerwearHemMotion(seconds: number, phase: number, energy: number, walking: boolean, performing: boolean, reduced: boolean) {
  if (reduced || (!walking && !performing) || ![seconds, phase, energy].every(Number.isFinite)) return 0;
  return (.5 + .5 * Math.sin(seconds * (walking ? 6.2 : 3.1) + phase)) * (walking ? .85 : .55 * Math.max(0, Math.min(1, energy)));
}

/** Small planted duet lean/step, with symmetric spacing and obstacle clearance. */
export function duetStageOffset(subject: readonly number[], partner: readonly number[], progress: number, energy: number, blockers: readonly (readonly number[])[]) {
  const strength = duetInteraction(subject, partner, progress, energy);
  const dx = partner[0] - subject[0], dz = partner[2] - subject[2];
  const distance = Math.hypot(dx, dz);
  if (!strength || !Number.isFinite(strength) || distance < 1.65 || Math.abs(dx) < Math.abs(dz) * 1.5) return { x: 0, z: 0, yaw: 0 };
  const step = Math.min(.22, (distance - 1.45) / 2) * strength / .7;
  const x = dx / distance * step, z = dz / distance * step;
  if (blockers.some(point => Math.hypot(point[0] - subject[0] - x, point[2] - subject[2] - z) < 1.65)) return { x: 0, z: 0, yaw: 0 };
  return { x, z, yaw: Math.sign(dx) * .28 * strength / .7 };
}

/** Outward-facing paired guitar pose, with fixed feet and conservative spacing.
 * This is a back-to-back-inspired pose, not physical contact between avatars. */
export function pairedOutwardYaw(subject: readonly number[], partner: readonly number[], progress: number, energy: number, blockers: readonly (readonly number[])[]) {
  const dx = partner[0] - subject[0], dz = partner[2] - subject[2];
  const distance = Math.hypot(dx, dz);
  if (![distance, progress, energy, subject[1], partner[1]].every(Number.isFinite) ||
      distance < 1.8 || distance > 3.2 || Math.abs(dz) > .45 || Math.abs(subject[1] - partner[1]) > .15) return 0;
  if (blockers.some(point => Math.hypot(point[0] - subject[0], point[2] - subject[2]) < 1.8)) return 0;
  const envelope = smoothMotion((progress - .32) / .15) * (1 - smoothMotion((progress - .65) / .18));
  if (envelope === 0 || energy <= .6) return 0;
  return -Math.sign(dx) * .95 * envelope * smoothMotion((energy - .6) / .4);
}

/** Shared transition accent: smooth entry and exit, rather than a hard crash
 * override at a section boundary. Presentation only, independent of audio. */
export function drumTransitionAccent(section: string, progress: number) {
  if (!Number.isFinite(progress)) return 0;
  if (section === 'chorus' || section === 'outro') {
    return smoothMotion(progress / .025) * (1 - smoothMotion((progress - .055) / .12));
  }
  if (section === 'release') return smoothMotion(progress / .035) * (1 - smoothMotion((progress - .08) / .26));
  return 0;
}

/** Conservative extra clearance in rig-local metres, not garment collision physics.
 * Only torso-worn layers contribute; use the thickest rather than stacking offsets. */
export function portableClothingClearance(family: string, starterTop: string | undefined, layers: readonly { category: string; wearable_slot?: string | null; name: string }[]) {
  if (!['strum', 'bow', 'upright'].includes(family)) return 0;
  const thickness = (label: string) => /puffer|parka|overcoat|winter.coat/.test(label) ? .055
    : /hoodie|jacket|coat|blazer/.test(label) ? .035
    : /sweater|jumper|cardigan|flannel/.test(label) ? .018 : 0;
  let clearance = thickness((starterTop ?? '').toLowerCase());
  for (const layer of layers) {
    const slot = (layer.wearable_slot ?? layer.category).toLowerCase();
    if (!/^(top|tops|outerwear|jacket|jackets|coat|coats|torso|upper_body|upper|shirt|shirts|hoodie|hoodies|dress|dresses)$/.test(slot)) continue;
    clearance = Math.max(clearance, thickness(layer.name.toLowerCase()));
  }
  return clearance;
}

/** Convert final elbow bend in radians to a bounded crease morph weight. */
export function sleeveBendWeight(angle: number, reduced: boolean) {
  return reduced || !Number.isFinite(angle) ? 0 : smoothMotion((angle - .2) / 1.5);
}

/** Shoulder crease response to upper-arm elevation relative to torso down. */
export function sleeveRaiseWeight(angle: number, reduced: boolean) {
  return reduced || !Number.isFinite(angle) ? 0 : smoothMotion((angle - .35) / 1.25);
}

/** Close singers only; never pull distant stage slots into a shared mic pose. */
export function sharedMicCue(a: readonly number[], b: readonly number[], progress: number, energy: number, blockers: readonly (readonly number[])[]) {
  const dx = b[0] - a[0], dz = b[2] - a[2], distance = Math.hypot(dx, dz);
  if (![...a, ...b, progress, energy].every(Number.isFinite) || distance < .85 || distance > 1.35 || Math.abs(dz) > .25 || Math.abs(a[1] - b[1]) > .08) return 0;
  if (blockers.some(p => Math.hypot(p[0] - (a[0]+b[0])/2, p[2] - (a[2]+b[2])/2) < 1.35)) return 0;
  return smoothMotion((progress - .25)/.18) * (1-smoothMotion((progress-.68)/.18)) * smoothMotion((energy-.55)/.45);
}

/** Planted backing-vocal interaction: stay at the stand mic and preserve instrument grips. */
export function guitaristVocalCue(guitar: readonly number[], singer: readonly number[], progress: number, energy: number, blockers: readonly (readonly number[])[]) {
  const dx = singer[0] - guitar[0], dz = singer[2] - guitar[2], distance = Math.hypot(dx, dz);
  if (![...guitar, ...singer, progress, energy].every(Number.isFinite) || distance < 1.35 || distance > 3.2 || Math.abs(dz) > .65 || Math.abs(guitar[1] - singer[1]) > .15) return 0;
  if (blockers.some(p => Math.hypot(p[0]-guitar[0], p[2]-guitar[2]) < 1.35 || Math.hypot(p[0]-singer[0], p[2]-singer[2]) < 1.35)) return 0;
  return smoothMotion((progress-.18)/.18) * (1-smoothMotion((progress-.68)/.2)) * smoothMotion((energy-.4)/.6);
}

/** Symmetric outward pose with bounded approach; keep a gap between bodies.
 * Positions are reconstructed from replay progress, not accumulated per frame. */
export function backToBackPose(a: readonly number[], b: readonly number[], progress: number, energy: number, blockers: readonly (readonly number[])[]) {
  const dx = b[0]-a[0], dz = b[2]-a[2], distance = Math.hypot(dx,dz);
  if (![...a,...b,progress,energy].every(Number.isFinite) || distance < 1.45 || distance > 2.4 || Math.abs(dz) > .22 || Math.abs(a[1]-b[1]) > .1) return null;
  const step = Math.min(.28, (distance-1.35)/2);
  const x = dx/distance*step, z = dz/distance*step;
  if (blockers.some(p => Math.hypot(p[0]-a[0]-x,p[2]-a[2]-z)<1.65 || Math.hypot(p[0]-b[0]+x,p[2]-b[2]+z)<1.65)) return null;
  const amount = smoothMotion((progress-.28)/.2)*(1-smoothMotion((progress-.65)/.2))*smoothMotion((energy-.55)/.45);
  if (amount <= 0) return null;
  return { x: x*amount, z: z*amount, yaw: -Math.sign(dx)*1.35*amount, blend: amount };
}

/** Early chorus call-and-response gesture, separate from the later outward pose.
 * Feet stay planted and emphasis is purely visual. */
export function guitarDuelCue(a: readonly number[], b: readonly number[], progress: number, energy: number, responder: boolean, blockers: readonly (readonly number[])[]) {
  const dx = b[0]-a[0], dz = b[2]-a[2], distance = Math.hypot(dx,dz);
  if (![...a,...b,progress,energy].every(Number.isFinite) || distance < 1.8 || distance > 3.2 || Math.abs(dz) > .45 || Math.abs(a[1]-b[1]) > .15) return null;
  if (blockers.some(p => Math.hypot(p[0]-a[0],p[2]-a[2]) < 1.65 || Math.hypot(p[0]-b[0],p[2]-b[2]) < 1.65)) return null;
  const blend = smoothMotion((progress-.015)/.045)*(1-smoothMotion((progress-.20)/.07))*smoothMotion((energy-.4)/.6);
  if (blend <= 0) return null;
  const answer = smoothMotion((progress-.105)/.05);
  const emphasis = responder ? answer : 1-answer;
  return { blend, yaw: Math.sign(dx)*.85, emphasis: blend*emphasis };
}

/** Two short side steps on approach, reversed on return. Absolute section
 * progress makes foot placement reproducible during replay seeking. */
export function pairedStepFootwork(progress: number, distance: number, side: -1 | 1, direction: number) {
  if (![progress,distance,direction].every(Number.isFinite) || distance <= 0 || !direction) return { lateral: 0, lift: 0, blend: 0 };
  const entering = progress >= .28 && progress < .48;
  const leaving = progress > .65 && progress <= .85;
  if (!entering && !leaving) return { lateral: 0, lift: 0, blend: 0 };
  const u = Math.max(0, Math.min(1, entering ? (progress-.28)/.2 : (progress-.65)/.2));
  const travel = Math.sign(direction) * (entering ? 1 : -1);
  const leading = side === travel;
  const phase = Math.max(0, Math.min(1, leading ? u*2 : (u-.5)*2));
  const envelope = Math.sin(Math.PI*phase);
  return { lateral: travel * Math.min(.14,distance) * envelope, lift: Math.min(.065,distance*.4)*envelope, blend: Math.sin(Math.PI*u) };
}

/** Absolute stage displacement of each foot, holding the supporting foot
 * at its previous landing point until its own swing begins. */
export function pairedFootLock(progress: number, dx: number, dz: number, side: -1 | 1) {
  const direction = Math.sign(dx);
  const distance = Math.hypot(dx,dz);
  if (![progress,dx,dz].every(Number.isFinite) || !direction || distance <= 0) return { x: 0, z: 0, lift: 0 };
  const leaving = progress > .65;
  const u = Math.max(0, Math.min(1, leaving ? (progress-.65)/.2 : (progress-.28)/.2));
  const leading = side === (leaving ? -direction : direction);
  const phase = Math.max(0, Math.min(1, leading ? u*2 : (u-.5)*2));
  const travel = leaving ? 1-smoothMotion(phase) : smoothMotion(phase);
  return { x: dx*travel, z: dz*travel, lift: Math.min(.065,distance*.4)*Math.sin(Math.PI*phase) };
}

/** Match the smoothstep travel velocity, with zero stride at both ends. */
export function stageWalkEnvelope(progress: number) {
  if (!Number.isFinite(progress)) return 0;
  const u = Math.max(0, Math.min(1, progress));
  return 4*u*(1-u);
}
