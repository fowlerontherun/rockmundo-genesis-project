import { createVenuePbrMaps, applyVenuePbr } from './venuePbr';
import * as T from 'three';
import woodFloorUrl from '@/assets/textures/floors/stage-floor-wood.png';
import metalFloorUrl from '@/assets/textures/floors/stage-floor-metal.png';
import rubberFloorUrl from '@/assets/textures/floors/stage-floor-rubber.png';
import concreteFloorUrl from '@/assets/textures/floors/stage-floor-concrete.png';
import ledPanelUrl from '@/assets/textures/venue/stage-backdrop-led.png';
import { box, cylinder, rod } from './stage';
import type { VenueProfile } from './venueProfile';

/** Metres, not a multiplier on the entire venue mesh. Equipment grows in both
 * cabinet size and number: a stadium uses a concert PA, not stretched pub boxes. */
export interface ProductionEquipmentSpec {
  readonly ampWidth: number;
  readonly ampHeight: number;
  readonly ampDepth: number;
  readonly ampColumns: number;
  readonly ampRows: number;
  readonly paWidth: number;
  readonly paHeight: number;
  readonly paDepth: number;
  readonly subWidth: number;
  readonly subHeight: number;
  readonly subDepth: number;
  readonly screenWidth: number;
  readonly screenHeight: number;
  readonly fixtureScale: number;
}
const TIERS: readonly ProductionEquipmentSpec[] = [
  { ampWidth: .66, ampHeight: .55, ampDepth: .42, ampColumns: 1, ampRows: 1, paWidth: .5, paHeight: .35, paDepth: .43, subWidth: .84, subHeight: .6, subDepth: .65, screenWidth: 0, screenHeight: 0, fixtureScale: .8 },
  { ampWidth: .9, ampHeight: .72, ampDepth: .48, ampColumns: 1, ampRows: 1, paWidth: .66, paHeight: .39, paDepth: .54, subWidth: 1.05, subHeight: .75, subDepth: .8, screenWidth: 0, screenHeight: 0, fixtureScale: 1 },
  { ampWidth: 1.12, ampHeight: .82, ampDepth: .57, ampColumns: 1, ampRows: 2, paWidth: .92, paHeight: .43, paDepth: .68, subWidth: 1.25, subHeight: .86, subDepth: .98, screenWidth: 0, screenHeight: 0, fixtureScale: 1.18 },
  { ampWidth: 1.27, ampHeight: .89, ampDepth: .66, ampColumns: 2, ampRows: 2, paWidth: 1.3, paHeight: .49, paDepth: .8, subWidth: 1.52, subHeight: 1.02, subDepth: 1.15, screenWidth: 4.6, screenHeight: 4.5, fixtureScale: 1.47 },
  { ampWidth: 1.46, ampHeight: .96, ampDepth: .73, ampColumns: 2, ampRows: 2, paWidth: 1.62, paHeight: .56, paDepth: .94, subWidth: 1.77, subHeight: 1.16, subDepth: 1.35, screenWidth: 7, screenHeight: 7.4, fixtureScale: 1.8 },
];

/** Tier comes from the actual venue capacity; all visual dimensions are deterministic. */
export function productionEquipmentSpec(tier: number): ProductionEquipmentSpec {
  return TIERS[Math.min(TIERS.length - 1, Math.max(0, Math.floor(Number.isFinite(tier) ? tier : 0)))];
}

export type VenueSpeakerRole = 'line-array' | 'subwoofer';

/**
 * One rights-clear generated grille per PA role for an entire venue, including
 * the audience delay towers. Drivers, waveguide, protective mesh and fasteners
 * are baked into a small colour texture instead of dozens of tiny 3D meshes.
 * DataTexture works identically for headless tests and the browser, so there
 * is no canvas/document requirement or external art dependency.
 */
export function createVenueSpeakerGrille(spec: ProductionEquipmentSpec, role: VenueSpeakerRole): T.MeshStandardMaterial {
  const width = role === 'line-array' ? 512 : 256;
  const height = 256;
  const faceWidth = role === 'line-array' ? spec.paWidth : spec.subWidth;
  const faceHeight = role === 'line-array' ? spec.paHeight : spec.subHeight;
  const pixels = new Uint8Array(width * height * 4);
  const coneRadius = Math.min(faceHeight * (role === 'line-array' ? .30 : .35), faceWidth * .21);
  const centers = role === 'line-array' ? [-faceWidth * .28, faceWidth * .28] : [0];
  for (let y = 0; y < height; y++) {
    const py = (.5 - (y + .5) / height) * faceHeight;
    for (let x = 0; x < width; x++) {
      const px = ((x + .5) / width - .5) * faceWidth;
      let shade = 26;
      for (const center of centers) {
        const radius = Math.hypot(px - center, py);
        if (radius < coneRadius * .23) shade = 32;
        else if (radius < coneRadius * .76) shade = 16 + Math.round(radius / coneRadius * 17);
        else if (radius < coneRadius * .89) shade = 47;
        else if (radius < coneRadius * 1.04) shade = 78;
        else if (radius < coneRadius * 1.11) shade = Math.max(shade, 36);
      }
      if (role === 'line-array' && Math.abs(px) < faceWidth * .095 && Math.abs(py) < faceHeight * .19)
        shade = 52 + Math.round((1 - Math.abs(py) / (faceHeight * .19)) * 25);
      // Corner bolts and a faint, tightly pitched woven protective mesh.
      if (Math.abs(px) > faceWidth * .44 && Math.abs(py) > faceHeight * .4 &&
        Math.hypot((Math.abs(px) - faceWidth * .462) / faceWidth, (Math.abs(py) - faceHeight * .447) / faceHeight) < .025)
        shade = 125;
      if (x % 7 === (y % 2) * 2 && y % 7 === 0) shade += 13;
      const i = (y * width + x) * 4;
      pixels[i] = shade; pixels[i + 1] = Math.min(255, shade + 4);
      pixels[i + 2] = Math.min(255, shade + 8); pixels[i + 3] = 255;
    }
  }
  const map = new T.DataTexture(pixels, width, height, T.RGBAFormat);
  map.name = 'venue-' + role + '-grille-detail';
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.ClampToEdgeWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.userData.venueSpeakerDetail = { role, width, height, coneCount: centers.length };
  map.needsUpdate = true;
  const material = new T.MeshStandardMaterial({
    name: 'venue-' + role + '-speaker-front', map, color: '#ffffff',
    metalness: .24, roughness: .78,
  });
  material.userData.venueSpeakerRole = role;
  return material;
}

/** Concert arrays progressively splay down toward the audience. Earlier rigs
 * tilted upward and kept every cabinet at the same depth, so the flying array
 * looked like a crooked straight line instead of a curved PA system. */
export function lineArrayCabinetPose(index: number, spec: ProductionEquipmentSpec, gap = .045) {
  const cabinet = Number.isFinite(index) ? Math.max(0, Math.floor(index)) : 0;
  const spacing = Number.isFinite(gap) ? Math.max(0, gap) : .045;
  const tilt = cabinet * .018;
  const forwardOffset = cabinet < 2 ? 0 : (spec.paHeight + spacing) * .018 * cabinet * (cabinet - 1) / 2;
  return { tilt, forwardOffset };
}


function loadTexture(url: string) {
  // The deterministic fallback keeps the 3D scene constructible in Node smoke tests.
  if (typeof document === 'undefined') {
    const map = new T.DataTexture(new Uint8Array([112, 126, 138, 255]), 1, 1, T.RGBAFormat);
    map.needsUpdate = true;
    return map;
  }
  return new T.TextureLoader().load(url);
}

function tiledTexture(url: string, width: number, depth: number, color: boolean) {
  const map = loadTexture(url);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(Math.max(1, width / 2.4), Math.max(1, depth / 2.4));
  map.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace;
  map.anisotropy = 4;
  return map;
}

/** Distinct stage-floor surfaces with physically sized tiling and bump detail. */
export function createStageDeckMaterial(p: VenueProfile, _fallbackWood: T.Material): T.Material {
  // Previously the heritage floor reused a fixed-tiling generic wood shader.
  // Give every stage its own metre-scaled map and bump; ornate rooms keep
  // a warmer finish, while touring decks retain their metal/rubber treatment.
  const wood = ['cafe_stage', 'jazz_lounge', 'church_hall', 'concert_hall', 'theatre', 'park_bandstand'].includes(p.kind);
  const concrete = ['street_corner', 'city_square', 'warehouse'].includes(p.kind);
  const isMetal = ['indoor_arena', 'ice_arena', 'stadium', 'festival_stage', 'live_house'].includes(p.kind);
  const url = wood ? woodFloorUrl : concrete ? concreteFloorUrl : isMetal ? metalFloorUrl : rubberFloorUrl;
  const surfaceKind = wood ? 'timber' : concrete ? 'concrete' : isMetal ? 'metal' : 'rubber';
  const surface = new T.MeshStandardMaterial({
    name: 'venue-stage-floor-' + surfaceKind,
    color: p.kind === 'jazz_lounge' ? '#a27e72' : '#ffffff',
    map: tiledTexture(url, p.stageWidth, p.stageDepth, true),
    bumpMap: tiledTexture(url, p.stageWidth, p.stageDepth, false),
    bumpScale: wood ? .032 : concrete ? .025 : isMetal ? .012 : .018,
    roughness: wood ? (p.kind === 'concert_hall' ? .53 : .69) : isMetal ? .62 : .83,
    metalness: isMetal ? .32 : 0,
  });
  // Keep the authored floor texture and height detail. A small independent
  // micro-wear map modulates the existing scalar material response.
  const repeat:[number,number]=[Math.max(1,p.stageWidth/2.4),Math.max(1,p.stageDepth/2.4)];
  applyVenuePbr(surface,createVenuePbrMaps(surface.name,64,repeat,(x,y)=>{
    const grain=((x*17+y*29+x*y*3)%31)/31;
    return .45+.25*grain;
  },0,isMetal,false));
  surface.aoMapIntensity=.35;
  surface.userData.venueSurfaceRole = 'stage-deck';
  surface.userData.venueKind = p.kind;
  surface.userData.venueFloorTreatment = surfaceKind;
  return surface;
}

function speakerFront(parent: T.Object3D, width: number, height: number, depth: number, grille: T.Material, steel: T.Material) {
  box(parent, [width - .075, height - .075, .023], [0, 0, depth / 2 + .014], grille);
  for (const side of [-1, 1]) {
    box(parent, [.025, height - .045, .04], [side * (width / 2 - .025), 0, depth / 2 + .03], steel);
  }
  box(parent, [width - .045, .022, .04], [0, height / 2 - .023, depth / 2 + .03], steel);
  box(parent, [width - .045, .022, .04], [0, -height / 2 + .023, depth / 2 + .03], steel);
}

/** Stack dimensions and cabinet grids are visible even from the venue-wide shot. */
export function addAmplifierStack(
  parent: T.Object3D,
  name: string,
  x: number,
  baseY: number,
  z: number,
  spec: ProductionEquipmentSpec,
  shell: T.Material,
  grille: T.Material,
  steel: T.Material,
  chrome: T.Material,
  makeLabel: (text: string, w: number, h: number) => T.Mesh,
) {
  const root = new T.Group();
  root.name = name;
  root.position.set(x, baseY, z);
  parent.add(root);
  const gap = .045;
  for (let row = 0; row < spec.ampRows; row++)
    for (let col = 0; col < spec.ampColumns; col++) {
      const cabinet = new T.Group();
      cabinet.position.set((col - (spec.ampColumns - 1) / 2) * (spec.ampWidth + gap), row * (spec.ampHeight + gap) + spec.ampHeight / 2, 0);
      root.add(cabinet);
      const body = box(cabinet, [spec.ampWidth, spec.ampHeight, spec.ampDepth], [0, 0, 0], shell);
      body.name = name + '-cabinet-' + row + '-' + col;
      speakerFront(cabinet, spec.ampWidth, spec.ampHeight, spec.ampDepth, grille, steel);
      for (const side of [-1, 1]) {
        box(cabinet, [.15, .035, .035], [side * (spec.ampWidth / 2 - .015), .1, 0], chrome);
        for (const vertical of [-1, 1])
          box(cabinet, [.058, .065, .11], [side * (spec.ampWidth / 2 - .03), vertical * (spec.ampHeight / 2 - .032), spec.ampDepth / 2 - .04], steel);
      }
    }
  const totalWidth = spec.ampColumns * spec.ampWidth + (spec.ampColumns - 1) * gap;
  const top = spec.ampRows * spec.ampHeight + (spec.ampRows - 1) * gap;
  const headHeight = .22 + spec.ampWidth * .055;
  box(root, [totalWidth, headHeight, spec.ampDepth * .88], [0, top + headHeight / 2 + .045, 0], shell);
  box(root, [totalWidth - .12, headHeight * .5, .025], [0, top + headHeight / 2 + .045, spec.ampDepth * .44 + .02], steel);
  const logo = makeLabel('VOLTAGE', Math.min(totalWidth * .5, .88), .15);
  logo.name = name + '-badge';
  logo.position.set(-totalWidth * .12, top + headHeight / 2 + .048, spec.ampDepth * .44 + .046);
  root.add(logo);
  for (let i = 0; i < 4; i++) {
    const knob = cylinder(root, .018, .018, .028, [totalWidth * .16 + i * .07, top + headHeight / 2 + .045, spec.ampDepth * .44 + .055], chrome, 8);
    knob.rotation.x = Math.PI / 2;
  }
  root.userData.cabinets = spec.ampRows * spec.ampColumns;
  return root;
}

/** Shared-material recessed handle surrounds and rear connection panel.
 * Anonymous meshes remain eligible for venue-wide static batching. */
export function addPaCabinetHardware(root: T.Group, width: number, height: number, depth: number, shell: T.Material, steel: T.Material, flown: boolean) {
  const handleHeight = Math.min(.12, height * .34);
  const handleLength = Math.min(.23, depth * .45);
  for (const side of [-1, 1]) {
    const x = side * (width / 2 + .004);
    box(root, [.012, handleHeight, handleLength], [x, 0, -depth * .13], shell);
    for (const end of [-1, 1])
      box(root, [.022, handleHeight, .024], [x, 0, -depth * .13 + end * handleLength / 2], steel);
    box(root, [.026, .026, handleLength], [x, handleHeight * .22, -depth * .13], steel);
    if (flown) {
      for (const y of [-height * .30, height * .30]) {
        const pin = cylinder(root, .018, .018, .025, [side * (width / 2 + .052), y, depth * .14], steel, 8);
        pin.rotation.z = Math.PI / 2;
      }
    }
  }
  box(root, [width * .30, height * .40, .014], [0, 0, -depth / 2 - .007], steel);
  for (const sign of [-1, 1]) {
    const socket = cylinder(root, .021, .021, .012, [sign * width * .075, 0, -depth / 2 - .019], shell, 12);
    socket.rotation.x = Math.PI / 2;
  }
  if (!flown) {
    // Protective corner feet sit inside the cabinet envelope, preserving floor contact.
    for (const side of [-1, 1]) for (const end of [-1, 1])
      box(root, [.08, .04, .09], [side * (width / 2 - .05), -height / 2 + .02, end * (depth / 2 - .055)], steel);
  }
}

export function addLineArrayCabinet(
  parent: T.Object3D, name: string, x: number, y: number, z: number, index: number,
  spec: ProductionEquipmentSpec, shell: T.Material, grille: T.Material, steel: T.Material,
  gap = .045,
) {
  const root = new T.Group();
  root.name = name;
  const pose = lineArrayCabinetPose(index, spec, gap);
  root.position.set(x, y, z + pose.forwardOffset);
  root.rotation.x = pose.tilt;
  root.userData.hangingArray = { cabinetIndex: index, gap, ...pose };
  parent.add(root);
  const body = box(root, [spec.paWidth, spec.paHeight, spec.paDepth], [0, 0, 0], shell);
  body.name = name + '-cabinet';
  speakerFront(root, spec.paWidth, spec.paHeight, spec.paDepth, grille, steel);
  for (const side of [-1, 1]) {
    const xSide = side * (spec.paWidth / 2 + .025);
    box(root, [.05, spec.paHeight * .73, spec.paDepth * .55], [xSide, 0, 0], steel);
    box(root, [.05, .04, .12], [xSide, spec.paHeight * .24, -.1], steel);
  }
  addPaCabinetHardware(root, spec.paWidth, spec.paHeight, spec.paDepth, shell, steel, true);
  return root;
}

export function addSubwoofer(
  parent: T.Object3D, name: string, x: number, z: number, spec: ProductionEquipmentSpec,
  shell: T.Material, grille: T.Material, steel: T.Material,
) {
  const root = new T.Group();
  root.name = name;
  root.position.set(x, spec.subHeight / 2, z);
  parent.add(root);
  const body = box(root, [spec.subWidth, spec.subHeight, spec.subDepth], [0, 0, 0], shell);
  body.name = name + '-cabinet';
  speakerFront(root, spec.subWidth, spec.subHeight, spec.subDepth, grille, steel);
  for (const side of [-1, 1])
    box(root, [.12, .055, .22], [side * (spec.subWidth / 2 + .005), spec.subHeight * .17, 0], steel);
  addPaCabinetHardware(root, spec.subWidth, spec.subHeight, spec.subDepth, shell, steel, false);
  return root;
}

function ledTexture() {
  const map = loadTexture(ledPanelUrl);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(3, 2);
  map.anisotropy = 4;
  return map;
}

/** Match the canvas to the *physical* display instead of stretching a landscape
 * image across square IMAG wings. Resolution remains bounded even in a stadium. */
export type VenueScreenFormat = 'wide' | 'square' | 'portrait';
export function venueScreenDimensions(tier: number, format: VenueScreenFormat = 'wide') {
  const size = tier >= 4 ? 2048 : tier >= 2 ? 1024 : 512;
  // Touring video columns are far narrower than square IMAG wings.
  // Keep a sub-megabyte portrait asset rather than stretching square artwork.
  if (format === 'portrait') return { width: 256, height: tier >= 4 ? 1408 : 928, format };
  if (format === 'square') {
    const edge = tier >= 4 ? 1536 : size;
    return { width: edge, height: edge, format };
  }
  const height = tier >= 3 ? size * 3 / 8 : size * 7 / 16;
  return { width: size, height, format };
}

/** One deterministic asset per display *format*, not per panel.
 * The main stage and two square wing screens need different typography/layouts,
 * but every panel with the same format reuses the exact same GPU texture. */
export function createVenueShowScreenTexture(
  p: VenueProfile, bandName: string, tier: number, format: VenueScreenFormat = 'wide',
): T.Texture {
  const { width, height } = venueScreenDimensions(tier, format);
  const name = (bandName || '').trim().replace(/\s+/g, ' ').slice(0, 64) || 'ROCKMUNDO';
  const square = format === 'square';
  const texture = (() => {
    if (typeof document === 'undefined') return ledTexture();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return ledTexture();
    const unit = width / 1024;
    const fill = ctx.createLinearGradient(0, 0, width, height);
    fill.addColorStop(0, '#090f1c');
    fill.addColorStop(.51, p.kind === 'theatre' || p.kind === 'concert_hall' ? '#302422' : '#172b3c');
    fill.addColorStop(1, '#050a12');
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, width, height);
    if (format === 'portrait') {
      // One readable vertical signature for every touring column. The full
      // artist name runs up the display, with a legible distant monogram.
      const initials = name.toUpperCase().split(/\s+/).slice(0, 2).map(word => word[0]).join('');
      ctx.strokeStyle = p.accent;
      ctx.globalAlpha = .57;
      ctx.lineWidth = Math.max(3, width * .025);
      for (let line = 0; line < 3; line++) {
        const inset = width * (.08 + line * .07);
        ctx.strokeRect(inset, height * .03 + line * 8, width - inset * 2, height * .94 - line * 16);
      }
      // Venue-seeded equalizer bars differentiate otherwise identical touring
      // stages without relying on random browser state or third-party art.
      ctx.globalAlpha = .30;
      ctx.fillStyle = p.accent;
      for (let i = 0; i < 24; i++) {
        const peak = height * (.018 + .034 * (Math.sin(i * .73 + p.seed * .017) * .5 + .5));
        ctx.fillRect(width * (.09 + i * .034), height * .14 - peak, width * .019, peak);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = p.accent;
      ctx.shadowBlur = 17;
      ctx.fillStyle = '#edf9ff';
      ctx.font = '900 102px sans-serif';
      ctx.fillText(initials || 'RM', width / 2, height * .24, width * .84);
      ctx.save();
      ctx.translate(width / 2, height * .57);
      ctx.rotate(-Math.PI / 2);
      ctx.font = '900 67px sans-serif';
      ctx.fillText(name.toUpperCase(), 0, 0, height * .57);
      ctx.restore();
      ctx.shadowBlur = 0;
      ctx.font = '800 24px sans-serif';
      ctx.fillStyle = '#a8d6e9';
      ctx.fillText('ROCKMUNDO', width / 2, height * .88, width * .86);
      const portrait = new T.CanvasTexture(canvas);
      portrait.generateMipmaps = true;
      portrait.minFilter = T.LinearMipmapLinearFilter;
      portrait.magFilter = T.LinearFilter;
      return portrait;
    }
    ctx.lineWidth = 5 * unit;
    ctx.strokeStyle = p.accent;
    for (let ring = 0; ring < 5; ring++) {
      const inset = (40 + ring * 35) * unit;
      if (inset * 2 >= width || inset * 1.3 >= height) continue;
      ctx.globalAlpha = .4 / (ring + 1);
      ctx.strokeRect(inset, inset * .65, width - inset * 2, height - inset * 1.3);
    }
    ctx.globalAlpha = .62;
    ctx.fillStyle = p.accent;
    for (let i = 0; i < 48; i++) {
      const x = (i + .5) * width / 48;
      const shape = (Math.sin(i * .73 + p.seed * .013) * .5 + .5) ** 2;
      const barHeight = height * (.035 + shape * .12);
      ctx.fillRect(x, height * .96 - barHeight, width / 70, barHeight);
    }
    ctx.globalAlpha = .14;
    ctx.fillStyle = '#e7f5ff';
    for (let x = 0; x < width; x += 24 * unit) ctx.fillRect(x, 0, unit, height);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = p.accent;
    ctx.shadowBlur = 22 * unit;
    ctx.fillStyle = '#eaf5ff';
    ctx.font = '800 ' + Math.round((square ? 38 : 32) * unit) + 'px sans-serif';
    ctx.fillText('ROCKMUNDO LIVE', width / 2, height * (square ? .23 : .19), width * .84);
    if (square) {
      // On square side screens two lines preserve letter proportions for long
      // names instead of compressing a 30-character name into a single sliver.
      const words = name.toUpperCase().split(' ');
      let lines = [words.join(' ')];
      if (words.length > 1 && name.length > 17) {
        let split = 1, closest = Infinity;
        for (let i = 1; i < words.length; i++) {
          const a = words.slice(0, i).join(' ').length;
          const b = words.slice(i).join(' ').length;
          if (Math.abs(a - b) < closest) { split = i; closest = Math.abs(a - b); }
        }
        lines = [words.slice(0, split).join(' '), words.slice(split).join(' ')];
      }
      ctx.font = '900 ' + Math.round((name.length > 35 ? 102 : 137) * unit) + 'px sans-serif';
      if (lines.length === 1) ctx.fillText(lines[0], width / 2, height * .49, width * .84);
      else {
        ctx.fillText(lines[0], width / 2, height * .43, width * .84);
        ctx.fillText(lines[1], width / 2, height * .55, width * .84);
      }
    } else {
      const textSize = (name.length > 28 ? 76 : name.length > 17 ? 101 : 137) * unit;
      ctx.font = '900 ' + Math.round(textSize) + 'px sans-serif';
      ctx.fillText(name.toUpperCase(), width / 2, height * .46, width * .87);
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = .88;
    ctx.font = '700 ' + Math.round((square ? 34 : 30) * unit) + 'px sans-serif';
    ctx.fillStyle = '#b4d5e5';
    ctx.fillText(p.label.toUpperCase(), width / 2, height * (square ? .73 : .70), width * .8);
    const result = new T.CanvasTexture(canvas);
    result.generateMipmaps = true;
    result.minFilter = T.LinearMipmapLinearFilter;
    result.magFilter = T.LinearFilter;
    return result;
  })();
  texture.name = 'venue-shared-show-led-' + p.kind + '-' + format;
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.ClampToEdgeWrapping;
  texture.repeat.set(1, 1);
  texture.anisotropy = 4;
  texture.userData.venueShowGraphics = { venueKind: p.kind, bandName: name, width, height, format };
  texture.needsUpdate = true;
  return texture;
}

export function addVideoScreen(
  parent: T.Object3D, name: string, width: number, height: number, pos: readonly [number, number, number],
  frame: T.Material, trim: T.Material, accent: string, showTexture?: T.Texture,
) {
  const root = new T.Group();
  root.name = name;
  root.position.set(...pos);
  parent.add(root);
  box(root, [width + .24, height + .24, .32], [0, 0, 0], frame);
  // One image backs both diffuse and emissive channels so every IMAG panel
  // shares its pixel alignment and does not allocate a duplicate GPU texture.
  const ledMap = showTexture ?? ledTexture();
  const pixels = new T.MeshStandardMaterial({
    color: '#ffffff', map: ledMap, emissive: showTexture ? '#ffffff' : accent, emissiveMap: ledMap,
    emissiveIntensity: showTexture ? .83 : 1.1, roughness: .38, metalness: .12,
  });
  const face = box(root, [width, height, .045], [0, 0, .185], pixels);
  face.name = name + '-display';
  // Individual LED modules are delineated without hundreds of separate screen meshes.
  const cols = Math.max(2, Math.ceil(width / 1.4)), rows = Math.max(2, Math.ceil(height / 1.2));
  for (let i = 1; i < cols; i++)
    box(root, [.012, height, .02], [-width / 2 + i * width / cols, 0, .216], trim);
  for (let i = 1; i < rows; i++)
    box(root, [width, .012, .02], [0, -height / 2 + i * height / rows, .216], trim);
  for (const side of [-1, 1])
    box(root, [.05, height + .32, .4], [side * (width / 2 + .14), 0, 0], trim);
  root.userData.displaySize = [width, height];
  return root;
}

export function addMovingHead(
  parent: T.Object3D, name: string, pos: [number, number, number], scale: number,
  shell: T.Material, steel: T.Material, lens: T.Material, motorized = false,
) {
  const root = new T.Group();
  root.name = name;
  root.position.set(...pos);
  parent.add(root);
  box(root, [.28 * scale, .12 * scale, .25 * scale], [0, .14 * scale, 0], shell);
  for (const side of [-1, 1])
    rod(root, [side * .12 * scale, .14 * scale, 0], [side * .12 * scale, -.11 * scale, 0], .018 * scale, steel);

  // Preserve the motorized head as an addressable moving assembly. Unselected
  // touring fixtures remain static and can still be merged into batched meshes.
  const pivot = motorized ? new T.Group() : root;
  if (motorized) {
    pivot.name = name + '-head';
    pivot.userData.motorizedHead = true;
    root.add(pivot);
  }
  const head = cylinder(pivot, .125 * scale, .15 * scale, .29 * scale, [0, -.08 * scale, 0], shell, 16);
  head.rotation.x = .28;
  const glass = cylinder(pivot, .09 * scale, .09 * scale, .025 * scale, [0, -.245 * scale, .05 * scale], lens, 16);
  const bezel = new T.Mesh(new T.TorusGeometry(.095 * scale, .018 * scale, 5, 16), steel);
  bezel.position.set(0, -.258 * scale, .056 * scale);
  bezel.rotation.x = Math.PI / 2;
  pivot.add(bezel);
  if (motorized) for (const mesh of [head, glass, bezel]) mesh.userData.animated = true;
  return root;
}

/** Aim the visible lamp head along the same downward axis as its stage beam.
 * Target/source are stage coordinates, so replay scrubs do not accumulate
 * rotational drift. The fixed yoke stays attached to the truss. */
export function aimMotorizedHead(pivot: T.Object3D, source: T.Vector3, target: T.Vector3) {
  const direction = target.clone().sub(source);
  if (direction.lengthSq() < 1e-8 || !direction.toArray().every(Number.isFinite)) return;
  pivot.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), direction.normalize());
}
