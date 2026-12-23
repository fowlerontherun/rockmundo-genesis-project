import * as T from 'three';
import type { ClothingDetailLayer, ClothingItem } from '@/hooks/useSkinStore';
import type { ClothingPreviewVariant } from './clothingPreview';
import { buildRichGarmentVisualSpec } from './richGarmentVisuals';
import { buildCompositeGarmentSurfaceTexture, isCompositeSurfaceLayer } from './garmentSurfaceTextures';

export type RichGarmentVisualSpec = ReturnType<typeof buildRichGarmentVisualSpec>;
export type GarmentRigAnchor = 'Torso' | 'Hips' | 'UpperArm.L' | 'UpperArm.R' | 'UpperLeg.L' | 'UpperLeg.R' | 'Foot.L' | 'Foot.R' | 'Head';

export function makeGarmentPatternTexture(spec: RichGarmentVisualSpec) {
  if (typeof document === 'undefined' || spec.pattern === 'solid' || spec.pattern === 'none') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = spec.primaryColor;
  ctx.fillRect(0, 0, 256, 256);
  ctx.globalAlpha = spec.opacity;
  ctx.fillStyle = spec.secondaryColor;
  ctx.strokeStyle = spec.secondaryColor;
  ctx.lineWidth = Math.max(4, 18 / spec.patternScale);

  const pattern = spec.pattern.toLowerCase();
  const step = Math.max(18, 54 / spec.patternScale);
  if (/stripe|pinstripe/.test(pattern)) {
    for (let x = -256; x < 512; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 180, 256);
      ctx.stroke();
    }
  } else if (/check|tartan|plaid/.test(pattern)) {
    for (let x = 0; x < 256; x += step) ctx.fillRect(x, 0, step * .34, 256);
    for (let y = 0; y < 256; y += step) ctx.fillRect(0, y, 256, step * .34);
  } else if (/dot|polka|star/.test(pattern)) {
    for (let y = step / 2; y < 256; y += step) {
      for (let x = step / 2; x < 256; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, step * .14, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (/gradient|tie-dye/.test(pattern)) {
    const gradient = ctx.createLinearGradient(0, 0, 256, 256);
    gradient.addColorStop(0, spec.primaryColor);
    gradient.addColorStop(.5, spec.secondaryColor);
    gradient.addColorStop(1, spec.primaryColor);
    ctx.globalAlpha = 1;
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 256);
  } else {
    for (let i = 0; i < 36; i++) {
      const x = (i * 73) % 256;
      const y = (i * 47) % 256;
      const r = 7 + (i % 5) * 3;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.5, r, (i % 8) * .35, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.repeat.set(spec.patternScale, spec.patternScale);
  texture.rotation = T.MathUtils.degToRad(spec.patternRotation);
  texture.center.set(.5, .5);
  return texture;
}

function garmentMaterial(spec: RichGarmentVisualSpec, texture: T.Texture | null) {
  return new T.MeshPhysicalMaterial({
    color: texture ? '#ffffff' : spec.primaryColor,
    map: texture,
    roughness: spec.roughness,
    metalness: spec.metalness,
    sheen: spec.sheen,
    sheenColor: new T.Color(spec.secondaryColor),
    clearcoat: /vinyl|latex|patent|sequins|metallic/i.test(spec.material) ? .42 : .06,
    clearcoatRoughness: Math.min(.8, spec.roughness),
  });
}

function defaultAnchor(spec: RichGarmentVisualSpec): GarmentRigAnchor {
  if (spec.slot === 'bottom') return 'Hips';
  if (spec.slot === 'footwear') return 'Hips';
  if (spec.slot === 'headwear' || spec.slot === 'eyewear') return 'Head';
  return 'Torso';
}

function markRigAnchor(mesh: T.Mesh, anchor: GarmentRigAnchor) {
  mesh.userData.rigAnchor = anchor;
  return mesh;
}

function garmentConstructionMaterial(spec: RichGarmentVisualSpec, lighten = false) {
  const color = new T.Color(lighten ? spec.secondaryColor : spec.primaryColor);
  if (!lighten) color.offsetHSL(0, 0, -.055);
  return new T.MeshStandardMaterial({
    color,
    roughness: Math.min(1, spec.roughness + .08),
    metalness: Math.max(0, spec.metalness * .25),
  });
}

function addTopConstructionDetails(
  spec: RichGarmentVisualSpec,
  bodyHeight: number,
  halfShoulder: number,
  halfHem: number,
  torsoDepth: number,
  add: (mesh: T.Mesh, anchor: GarmentRigAnchor) => void,
) {
  const seamMaterial = garmentConstructionMaterial(spec, true);
  const foldMaterial = garmentConstructionMaterial(spec);
  const frontZ = spec.z + torsoDepth * .515;

  for (const side of [-1, 1]) {
    const seam = new T.Mesh(new T.BoxGeometry(halfShoulder * .34, .009, .009), seamMaterial.clone());
    seam.name = `garment-shoulder-seam-${side < 0 ? 'left' : 'right'}`;
    seam.position.set(side * halfShoulder * .67, spec.y + bodyHeight * .405, frontZ);
    seam.rotation.z = side * .14;
    add(seam, 'Torso');
  }

  const hem = new T.Mesh(new T.BoxGeometry(halfHem * 1.72, .009, .01), seamMaterial.clone());
  hem.name = 'garment-hem-seam';
  hem.position.set(0, spec.y - bodyHeight * .47, frontZ);
  add(hem, 'Torso');

  for (const [index, x] of [-.16, 0, .16].entries()) {
    const fold = new T.Mesh(new T.BoxGeometry(.008, bodyHeight * (.2 + index * .025), .007), foldMaterial.clone());
    fold.name = `garment-front-fold-${index + 1}`;
    fold.position.set(x * spec.scaleX, spec.y - bodyHeight * (.16 + (index % 2) * .035), frontZ + .004);
    fold.rotation.z = (index - 1) * .055;
    add(fold, 'Torso');
  }
}

function makeDetailTexture(detail: ClothingDetailLayer, color: string) {
  if (typeof document === 'undefined') return null;
  const type = String(detail.type || '').toLowerCase();
  const label = type === 'text' ? String(detail.text || '').trim() : '';
  if (!label) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 92px Arial, sans-serif';
  const words = label.slice(0, 32);
  ctx.fillText(words, canvas.width / 2, canvas.height / 2, canvas.width * .92);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function addDetail(group: T.Group, detail: ClothingDetailLayer, index: number, spec: RichGarmentVisualSpec) {
  const color = /^#[0-9a-fA-F]{6}$/.test(String(detail.color || '')) ? detail.color : spec.secondaryColor;
  const rawScale = Number(detail.scale ?? 100);
  const scale = Math.max(.15, Math.min(3, Number.isFinite(rawScale) ? (Math.abs(rawScale) > 10 ? rawScale / 100 : rawScale) : 1));
  const rawX = Number(detail.offsetX ?? ((index % 3) - 1) * 18);
  const rawY = Number(detail.offsetY ?? (18 - Math.floor(index / 3) * 16));
  const xUnit = Math.abs(rawX) > 1 ? rawX / 100 : rawX;
  const yUnit = Math.abs(rawY) > 1 ? rawY / 100 : rawY;
  const x = T.MathUtils.clamp(xUnit, -.9, .9) * spec.scaleX * .42;
  const yOffset = T.MathUtils.clamp(yUnit, -.9, .9) * spec.scaleY * .42;
  const z = spec.scaleZ * .38 + .014 + index * .00035;
  const surface = String(detail.surface || 'front').toLowerCase();
  const widthScale = T.MathUtils.clamp(Number(detail.widthScale ?? 100) / 100, .2, 2.5);
  const heightScale = T.MathUtils.clamp(Number(detail.heightScale ?? 100) / 100, .2, 2.5);
  const type = String(detail.type || 'badge').toLowerCase();
  const rawOpacity = Number(detail.opacity ?? 1);
  const opacity = T.MathUtils.clamp(rawOpacity > 1 ? rawOpacity / 100 : rawOpacity, .05, 1);
  let mesh: T.Mesh;
  const detailTexture = makeDetailTexture(detail, color);

  if (/stud|button/.test(type)) {
    mesh = new T.Mesh(
      new T.SphereGeometry(.018 * scale, 12, 8),
      new T.MeshStandardMaterial({ color, roughness: .28, metalness: .7, transparent: opacity < 1, opacity }),
    );
  } else if (/zip|trim|stitch/.test(type)) {
    mesh = new T.Mesh(
      new T.BoxGeometry(.014 * scale, .14 * scale, .007),
      new T.MeshStandardMaterial({ color, roughness: .4, metalness: /zip/.test(type) ? .65 : .08, transparent: opacity < 1, opacity }),
    );
  } else {
    // Graphics/patches are intentionally thin surface layers. The previous
    // implementation used chunky boxes at editor scale=100, which produced
    // giant floating diamonds/rectangles in the fitting room.
    mesh = new T.Mesh(
      new T.PlaneGeometry(.12 * scale * widthScale, .075 * scale * heightScale),
      new T.MeshStandardMaterial({
        color: detailTexture ? '#ffffff' : color,
        map: detailTexture,
        roughness: /embroidery|patch/.test(type) ? .88 : .58,
        metalness: 0,
        side: T.DoubleSide,
        transparent: true,
        opacity,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    );
    if (detailTexture) mesh.userData.detailTexture = detailTexture;
  }

  const rotation = T.MathUtils.degToRad(Number(detail?.rotation || 0));
  let anchor = defaultAnchor(spec);
  if (surface === 'back') {
    mesh.position.set(-x, spec.y + yOffset, spec.z - z);
    mesh.rotation.set(0, Math.PI, -rotation);
  } else if (surface === 'left-sleeve' && spec.slot === 'top') {
    mesh.position.set(spec.scaleX * .54, spec.y + spec.scaleY * .27 + yOffset * .45, spec.z + x * .35);
    mesh.rotation.set(0, Math.PI / 2, rotation);
    anchor = 'UpperArm.L';
  } else if (surface === 'right-sleeve' && spec.slot === 'top') {
    mesh.position.set(-spec.scaleX * .54, spec.y + spec.scaleY * .27 + yOffset * .45, spec.z - x * .35);
    mesh.rotation.set(0, -Math.PI / 2, -rotation);
    anchor = 'UpperArm.R';
  } else {
    mesh.position.set(x, spec.y + yOffset, z + spec.z);
    mesh.rotation.z = rotation;
  }
  mesh.castShadow = true;
  markRigAnchor(mesh, anchor);
  group.add(mesh);
}

function topNeckProfile(collar: string) {
  const value = collar.toLowerCase();
  if (/v-neck/.test(value)) return { width: .16, drop: .19, curve: false };
  if (/scoop/.test(value)) return { width: .2, drop: .17, curve: true };
  if (/polo|shirt|mandarin/.test(value)) return { width: .14, drop: .105, curve: true };
  if (/turtle/.test(value)) return { width: .13, drop: .055, curve: true };
  if (/hood/.test(value)) return { width: .17, drop: .105, curve: true };
  if (/none/.test(value)) return { width: .14, drop: .085, curve: true };
  return { width: .155, drop: .095, curve: true };
}

function buildTopBodyGeometry(
  halfShoulder: number,
  halfHem: number,
  height: number,
  depth: number,
  collar: string,
  isCropped: boolean,
) {
  const shape = new T.Shape();
  const top = height / 2;
  const bottom = -height / 2;
  const shoulderSlope = Math.min(.075, height * .085);
  const neck = topNeckProfile(collar);
  const neckWidth = Math.min(halfShoulder * .52, Math.max(.105, neck.width));
  const neckDrop = Math.min(height * .32, neck.drop + (isCropped ? -.012 : 0));

  shape.moveTo(-halfHem, bottom);
  shape.lineTo(-halfShoulder * .94, top - shoulderSlope * 1.45);
  shape.lineTo(-halfShoulder * .72, top - shoulderSlope * .35);
  shape.lineTo(-neckWidth, top);

  if (neck.curve) {
    shape.quadraticCurveTo(-neckWidth * .72, top - neckDrop * .72, 0, top - neckDrop);
    shape.quadraticCurveTo(neckWidth * .72, top - neckDrop * .72, neckWidth, top);
  } else {
    shape.lineTo(0, top - neckDrop);
    shape.lineTo(neckWidth, top);
  }

  shape.lineTo(halfShoulder * .72, top - shoulderSlope * .35);
  shape.lineTo(halfShoulder * .94, top - shoulderSlope * 1.45);
  shape.lineTo(halfHem, bottom);
  shape.closePath();

  const geometry = new T.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: Math.min(.018, depth * .12),
    bevelThickness: Math.min(.014, depth * .1),
    curveSegments: 8,
    steps: 1,
  });
  geometry.translate(0, 0, -depth / 2);
  geometry.computeVertexNormals();
  return geometry;
}

interface TopGarmentMetrics {
  bodyHeight: number;
  halfShoulder: number;
  halfHem: number;
  torsoDepth: number;
  shoulderY: number;
  sleeveLength: number;
  sleeveRadius: number;
}


function addTemplateConstructionFeatures(
  templateKey: string,
  spec: RichGarmentVisualSpec,
  bodyHeight: number,
  halfShoulder: number,
  halfHem: number,
  torsoDepth: number,
  add: (mesh: T.Mesh, anchor: GarmentRigAnchor) => void,
) {
  const frontZ = spec.z + torsoDepth * .56;
  const detailMaterial = garmentConstructionMaterial(spec, true);
  const darkMaterial = garmentConstructionMaterial(spec);

  if (templateKey === 'hoodie') {
    const pocket = new T.Mesh(new T.BoxGeometry(halfHem * 1.05, bodyHeight * .18, .018), detailMaterial.clone());
    pocket.name = 'garment-hoodie-kangaroo-pocket';
    pocket.position.set(0, spec.y - bodyHeight * .28, frontZ);
    add(pocket, 'Torso');
    for (const side of [-1, 1]) {
      const drawstring = new T.Mesh(new T.CylinderGeometry(.006, .006, bodyHeight * .19, 8), darkMaterial.clone());
      drawstring.name = `garment-hoodie-drawstring-${side < 0 ? 'left' : 'right'}`;
      drawstring.position.set(side * halfShoulder * .2, spec.y + bodyHeight * .32, frontZ + .012);
      add(drawstring, 'Torso');
    }
  }

  if (templateKey === 'shirt') {
    const placket = new T.Mesh(new T.BoxGeometry(.026, bodyHeight * .72, .014), detailMaterial.clone());
    placket.name = 'garment-shirt-placket';
    placket.position.set(0, spec.y - bodyHeight * .04, frontZ);
    add(placket, 'Torso');

    const pocket = new T.Mesh(new T.BoxGeometry(halfShoulder * .34, bodyHeight * .16, .014), detailMaterial.clone());
    pocket.name = 'garment-shirt-chest-pocket';
    pocket.position.set(-halfShoulder * .42, spec.y + bodyHeight * .08, frontZ);
    add(pocket, 'Torso');
  }

  if (templateKey === 'jacket' || templateKey === 'coat') {
    for (const side of [-1, 1]) {
      const leather = templateKey === 'jacket' && /leather/i.test(spec.material);
      const lapelShape = new T.Shape();
      lapelShape.moveTo(-halfShoulder * .14, bodyHeight * .16);
      lapelShape.lineTo(halfShoulder * .18, bodyHeight * .12);
      lapelShape.lineTo(halfShoulder * .08, bodyHeight * .035);
      lapelShape.lineTo(halfShoulder * .14, 0);
      lapelShape.lineTo(-halfShoulder * .07, -bodyHeight * .18);
      lapelShape.closePath();
      const lapelGeometry = leather
        ? new T.ExtrudeGeometry(lapelShape, { depth: .008, bevelEnabled: true, bevelSize: .003, bevelThickness: .002, bevelSegments: 1, steps: 1 })
        : new T.BoxGeometry(halfShoulder * .34, bodyHeight * .28, .022);
      if (leather && side < 0) {
        lapelGeometry.scale(-1, 1, 1);
        // Mirroring reverses triangle winding; restore front faces and normals.
        const position = lapelGeometry.getAttribute('position');
        const uv = lapelGeometry.getAttribute('uv');
        for (let i = 0; i < position.count; i += 3) {
          const x = position.getX(i + 1), y = position.getY(i + 1), z = position.getZ(i + 1);
          position.setXYZ(i + 1, position.getX(i + 2), position.getY(i + 2), position.getZ(i + 2));
          position.setXYZ(i + 2, x, y, z);
          const u = uv.getX(i + 1), v = uv.getY(i + 1);
          uv.setXY(i + 1, uv.getX(i + 2), uv.getY(i + 2));
          uv.setXY(i + 2, u, v);
        }
        lapelGeometry.computeVertexNormals();
      }
      const lapel = new T.Mesh(lapelGeometry, leather ? garmentConstructionMaterial(spec) : detailMaterial.clone());
      lapel.name = `garment-${templateKey}-lapel-${side < 0 ? 'left' : 'right'}`;
      lapel.position.set(side * halfShoulder * .2, spec.y + bodyHeight * .24, frontZ);
      lapel.rotation.z = side * .28;
      add(lapel, 'Torso');

      const pocket = new T.Mesh(new T.BoxGeometry(halfHem * .38, .026, .018), darkMaterial.clone());
      pocket.name = `garment-${templateKey}-pocket-${side < 0 ? 'left' : 'right'}`;
      pocket.position.set(side * halfHem * .5, spec.y - bodyHeight * .23, frontZ);
      pocket.rotation.z = side * .05;
      add(pocket, 'Torso');
      if (leather) {
        const hardware = new T.MeshStandardMaterial({ color: '#a5a7aa', metalness: .78, roughness: .38 });
        const snap = new T.Mesh(new T.CylinderGeometry(.009, .009, .004, 12), hardware);
        snap.name = `garment-jacket-lapel-snap-${side < 0 ? 'left' : 'right'}`;
        snap.rotation.x = Math.PI / 2;
        snap.position.set(side * halfShoulder * .20, spec.y + bodyHeight * .29, frontZ + .018);
        add(snap, 'Torso');
        const welt = new T.Mesh(new T.BoxGeometry(halfHem * .38, .007, .006), hardware.clone());
        welt.name = `garment-jacket-pocket-zip-${side < 0 ? 'left' : 'right'}`;
        welt.position.copy(pocket.position);
        welt.position.z += .012;
        welt.rotation.copy(pocket.rotation);
        add(welt, 'Torso');
      }
    }
  }

  if (templateKey === 'jacket' && /denim/i.test(spec.material)) {
    const pocketMaterial = garmentConstructionMaterial(spec);
    const thread = new T.Color(spec.primaryColor).lerp(new T.Color('#c7a77b'), .38);
    const threadMaterial = new T.MeshStandardMaterial({ color: thread, roughness: .95 });
    const hardware = new T.MeshStandardMaterial({ color: '#a9a29a', metalness: .7, roughness: .43 });
    for (const side of [-1, 1]) {
      const suffix = side < 0 ? 'left' : 'right';
      const width = halfShoulder * .40, height = bodyHeight * .16;
      const x = side * halfShoulder * .52, y = spec.y + bodyHeight * .12;
      const outline = new T.Shape();
      outline.moveTo(-width / 2, height / 2);
      outline.lineTo(width / 2, height / 2);
      outline.lineTo(width / 2, -height * .30);
      outline.lineTo(0, -height / 2);
      outline.lineTo(-width / 2, -height * .30);
      outline.closePath();
      const pocket = new T.Mesh(new T.ExtrudeGeometry(outline, { depth: .006, bevelEnabled: false, steps: 1 }), pocketMaterial.clone());
      pocket.name = `garment-denim-chest-pocket-${suffix}`;
      pocket.position.set(x, y, frontZ + .002);
      add(pocket, 'Torso');
      const flap = new T.Mesh(new T.BoxGeometry(width * 1.04, height * .28, .008), pocketMaterial.clone());
      flap.name = `garment-denim-pocket-flap-${suffix}`;
      flap.position.set(x, y + height * .44, frontZ + .011);
      add(flap, 'Torso');
      const button = new T.Mesh(new T.CylinderGeometry(.008, .008, .004, 12), hardware.clone());
      button.name = `garment-denim-pocket-button-${suffix}`;
      button.rotation.x = Math.PI / 2;
      button.position.set(x, y + height * .42, frontZ + .017);
      add(button, 'Torso');
      // One mesh per pocket for both rows of stitching; keep the stitch lines
      // inside the panel rather than hanging over the silhouette.
      const stitches: number[] = [];
      const dash = (ax: number, ay: number, bx: number, by: number) => {
        const dx = bx - ax, dy = by - ay, length = Math.hypot(dx, dy);
        const count = Math.max(1, Math.floor(length / .009));
        const nx = -dy / length * .0008, ny = dx / length * .0008;
        for (let i = 0; i < count; i++) {
          const t = i / count, u = (i + .58) / count;
          const p = [ax + dx * t, ay + dy * t], q = [ax + dx * u, ay + dy * u];
          for (const [px, py] of [[p[0]-nx,p[1]-ny],[q[0]-nx,q[1]-ny],[q[0]+nx,q[1]+ny],[p[0]-nx,p[1]-ny],[q[0]+nx,q[1]+ny],[p[0]+nx,p[1]+ny]]) stitches.push(px, py, 0);
        }
      };
      for (const edge of [.40, .46]) {
        const w = width * edge;
        dash(-w, height * .30, -w, -height * .26);
        dash(-w, -height * .26, 0, -height * edge);
        dash(0, -height * edge, w, -height * .26);
        dash(w, -height * .26, w, height * .30);
      }
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.Float32BufferAttribute(stitches, 3));
      geometry.computeVertexNormals();
      const stitch = new T.Mesh(geometry, threadMaterial.clone());
      stitch.name = `garment-denim-pocket-stitching-${suffix}`;
      stitch.position.set(x, y, frontZ + .009);
      add(stitch, 'Torso');
    }
    pocketMaterial.dispose(); threadMaterial.dispose(); hardware.dispose();
  }

  if (templateKey === 'vest') {
    for (const side of [-1, 1]) {
      const armholeTrim = new T.Mesh(new T.TorusGeometry(Math.max(.075, halfShoulder * .22), .01, 8, 24, Math.PI * 1.25), detailMaterial.clone());
      armholeTrim.name = `garment-vest-armhole-${side < 0 ? 'left' : 'right'}`;
      armholeTrim.position.set(side * halfShoulder * .82, spec.y + bodyHeight * .22, spec.z);
      armholeTrim.rotation.y = Math.PI / 2;
      add(armholeTrim, 'Torso');
    }
  }

  if (templateKey === 'dress') {
    const waist = new T.Mesh(new T.BoxGeometry(halfHem * 1.72, .022, .016), detailMaterial.clone());
    waist.name = 'garment-dress-waist-seam';
    waist.position.set(0, spec.y - bodyHeight * .42, frontZ);
    add(waist, 'Torso');
  }
}

function addTopGarment(
  item: ClothingItem,
  spec: RichGarmentVisualSpec,
  material: T.Material,
  add: (mesh: T.Mesh, anchor: GarmentRigAnchor) => void,
): TopGarmentMetrics {
  const category = String(item.category || '').toLowerCase();
  const garmentConfig = (item.garment_config || {}) as Record<string, unknown>;
  const templateKey = String(garmentConfig.templateKey || garmentConfig.template_key || '').toLowerCase();
  const isDress = templateKey === 'dress' || /dress/.test(category);
  const isOuterwear = ['hoodie','jacket','coat','vest'].includes(templateKey) || /hoodie|jacket|coat|vest/.test(category);
  const isBoxy = /boxy|oversized|structured/.test(`${spec.silhouette} ${spec.cut}`);
  const isFitted = /slim|skinny|fitted|tailored/.test(`${spec.silhouette} ${spec.cut}`);
  const isCropped = /crop/.test(spec.length);
  const templateLengthFactor = templateKey === 'coat' ? 1.34 : templateKey === 'jacket' ? 1.08 : templateKey === 'hoodie' ? 1.08 : 1;
  const bodyHeight = spec.scaleY * (isDress ? .92 : 1.02) * templateLengthFactor;
  const drapeSpread = T.MathUtils.lerp(.96, 1.06, spec.drape);
  const taper = T.MathUtils.lerp(1.02, .76, spec.taper);
  const halfShoulder = spec.scaleX * (isBoxy ? .52 : isFitted ? .46 : .49) * drapeSpread;
  const halfHem = halfShoulder * (isDress ? 1.04 + spec.customFlare * .24 : isBoxy ? .94 : isFitted ? .84 : taper) * spec.waistScale;
  const torsoDepth = Math.max(.105, spec.scaleZ * (isOuterwear ? .76 : .64) * T.MathUtils.lerp(.9, 1.12, spec.thickness));

  const torso = new T.Mesh(
    buildTopBodyGeometry(halfShoulder, halfHem, bodyHeight, torsoDepth, spec.collar, isCropped),
    material,
  );
  torso.position.set(0, spec.y, spec.z);
  add(torso, 'Torso');
  addTopConstructionDetails(spec, bodyHeight, halfShoulder, halfHem, torsoDepth, add);
  addTemplateConstructionFeatures(templateKey, spec, bodyHeight, halfShoulder, halfHem, torsoDepth, add);

  if (isDress) {
    const skirtHeight = Math.max(.52, spec.scaleY * .96);
    const skirt = new T.Mesh(
      new T.CylinderGeometry(halfHem * .92, halfHem * 1.34, skirtHeight, 24, 2, false),
      material,
    );
    skirt.scale.z = torsoDepth / Math.max(.01, halfHem * 1.02);
    skirt.position.set(0, spec.y - bodyHeight * .48 - skirtHeight * .44, spec.z);
    add(skirt, 'Hips');
  }

  const sleeves = templateKey === 'vest' ? 'none' : templateKey === 'long-sleeve' && !/long|full/.test(spec.sleeve) ? 'long' : spec.sleeve;
  const sleeveLength = (
    /long|full/.test(sleeves) ? .64 :
    /three-quarter/.test(sleeves) ? .5 :
    /elbow/.test(sleeves) ? .39 :
    /cap/.test(sleeves) ? .18 : .29
  ) * spec.sleeveLengthScale;
  const sleeveRadius = spec.scaleX * (isOuterwear ? .082 : .068) * T.MathUtils.lerp(.92, 1.08, spec.drape) * spec.sleeveWidthScale;
  const shoulderY = spec.y + bodyHeight * .35;
  if (sleeves !== 'sleeveless' && sleeves !== 'none') {
    const sleeveDepthScale = Math.max(.72, torsoDepth / Math.max(.01, sleeveRadius * 2.25));
    for (const side of [-1, 1]) {
      const sleeve = new T.Mesh(
        new T.CylinderGeometry(sleeveRadius * .84, sleeveRadius, sleeveLength, 16, 3, false),
        material,
      );
      sleeve.rotation.z = Math.PI / 2;
      sleeve.scale.z = sleeveDepthScale;
      sleeve.position.set(side * (halfShoulder + sleeveLength * .46), shoulderY - (spec.asymmetry && side > 0 ? .025 : 0), spec.z);
      add(sleeve, side > 0 ? 'UpperArm.L' : 'UpperArm.R');
    }
  }

  if (/turtle/.test(spec.collar)) {
    const neck = new T.Mesh(
      new T.CylinderGeometry(.145, .155, .12, 24, 1, true),
      material,
    );
    neck.scale.z = .72;
    neck.position.set(0, spec.y + bodyHeight * .49, spec.z);
    add(neck, 'Torso');
  } else if (/polo|shirt|mandarin/.test(spec.collar)) {
    const collarMaterial = new T.MeshStandardMaterial({ color: spec.secondaryColor, roughness: spec.roughness, metalness: spec.metalness });
    for (const side of [-1, 1]) {
      const flap = new T.Mesh(new T.BoxGeometry(.13, .07, .018), collarMaterial);
      flap.rotation.z = side * .34;
      flap.position.set(side * .075, spec.y + bodyHeight * .45, spec.z + torsoDepth * .52);
      add(flap, 'Torso');
    }
  }

  if (/hood/.test(spec.collar) || templateKey === 'hoodie' || /hoodie/.test(category)) {
    const hood = new T.Mesh(new T.TorusGeometry(.23, .065, 10, 32, Math.PI * 1.55), material);
    hood.rotation.x = Math.PI / 2;
    hood.rotation.z = Math.PI * .22;
    hood.position.set(0, spec.y + bodyHeight * .47, spec.z - torsoDepth * .42);
    add(hood, 'Torso');
  }

  const frontZ = spec.z + torsoDepth * .54;
  if (/zip/.test(spec.closure)) {
    const zip = new T.Mesh(
      new T.BoxGeometry(.014, bodyHeight * .78, .012),
      new T.MeshStandardMaterial({ color: spec.secondaryColor, roughness: .35, metalness: .65 }),
    );
    zip.position.set(0, spec.y - bodyHeight * .03, frontZ);
    add(zip, 'Torso');
  } else if (/button|snap/.test(spec.closure)) {
    for (let i = -2; i <= 2; i++) {
      const button = new T.Mesh(
        new T.CylinderGeometry(.018, .018, .008, 12),
        new T.MeshStandardMaterial({ color: spec.secondaryColor, roughness: .36, metalness: .2 }),
      );
      button.rotation.x = Math.PI / 2;
      button.position.set(0, spec.y + i * bodyHeight * .13, frontZ);
      add(button, 'Torso');
    }
  }

  return { bodyHeight, halfShoulder, halfHem, torsoDepth, shoulderY, sleeveLength, sleeveRadius };
}

function surfaceCompositeMaterial(texture: T.Texture, spec: RichGarmentVisualSpec) {
  return new T.MeshPhysicalMaterial({
    color: '#ffffff',
    map: texture,
    transparent: true,
    alphaTest: .02,
    depthWrite: false,
    roughness: Math.min(1, spec.roughness + .04),
    metalness: Math.max(0, spec.metalness * .15),
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
  });
}

function addTopSurfaceComposites(
  details: ClothingDetailLayer[],
  spec: RichGarmentVisualSpec,
  metrics: TopGarmentMetrics,
  add: (mesh: T.Mesh, anchor: GarmentRigAnchor) => void,
) {
  const width = Math.max(metrics.halfShoulder * 1.72, metrics.halfHem * 1.72);
  const height = metrics.bodyHeight * .78;
  const frontTexture = buildCompositeGarmentSurfaceTexture(details, 'front');
  if (frontTexture) {
    const mesh = new T.Mesh(new T.PlaneGeometry(width, height), surfaceCompositeMaterial(frontTexture, spec));
    mesh.name = 'garment-composite-front';
    mesh.position.set(0, spec.y - metrics.bodyHeight * .035, spec.z + metrics.torsoDepth * .515 + .008);
    mesh.userData.surfaceTexture = frontTexture;
    add(mesh, 'Torso');
  }

  const backTexture = buildCompositeGarmentSurfaceTexture(details, 'back');
  if (backTexture) {
    const mesh = new T.Mesh(new T.PlaneGeometry(width, height), surfaceCompositeMaterial(backTexture, spec));
    mesh.name = 'garment-composite-back';
    mesh.position.set(0, spec.y - metrics.bodyHeight * .035, spec.z - metrics.torsoDepth * .515 - .008);
    mesh.rotation.y = Math.PI;
    mesh.userData.surfaceTexture = backTexture;
    add(mesh, 'Torso');
  }

  if (spec.sleeve !== 'none' && spec.sleeve !== 'sleeveless') {
    for (const [surface, side, anchor] of [
      ['left-sleeve', 1, 'UpperArm.L'],
      ['right-sleeve', -1, 'UpperArm.R'],
    ] as const) {
      const sleeveTexture = buildCompositeGarmentSurfaceTexture(details, surface);
      if (!sleeveTexture) continue;
      const mesh = new T.Mesh(
        new T.PlaneGeometry(metrics.sleeveLength * .74, metrics.sleeveRadius * 2.15),
        surfaceCompositeMaterial(sleeveTexture, spec),
      );
      mesh.name = `garment-composite-${surface}`;
      mesh.position.set(side * (metrics.halfShoulder + metrics.sleeveLength * .46), metrics.shoulderY, spec.z + metrics.sleeveRadius * .72);
      mesh.userData.surfaceTexture = sleeveTexture;
      add(mesh, anchor);
    }
  }
}



function addBottomSurfaceComposites(
  details: ClothingDetailLayer[],
  spec: RichGarmentVisualSpec,
  skirtLike: boolean,
  shortFactor: number,
  add: (mesh: T.Mesh, anchor: GarmentRigAnchor) => void,
) {
  const frontTexture = buildCompositeGarmentSurfaceTexture(details, 'front');
  const backTexture = buildCompositeGarmentSurfaceTexture(details, 'back');
  if (!frontTexture && !backTexture) return;

  const zOffset = Math.max(.055, spec.scaleZ * .34);
  if (skirtLike) {
    const width = spec.scaleX * (1.02 + spec.customFlare * .2);
    const height = spec.scaleY * .78;
    for (const [name, texture, z, rotation] of [
      ['front', frontTexture, spec.z + zOffset, 0],
      ['back', backTexture, spec.z - zOffset, Math.PI],
    ] as const) {
      if (!texture) continue;
      const mesh = new T.Mesh(new T.PlaneGeometry(width, height), surfaceCompositeMaterial(texture, spec));
      mesh.name = `garment-composite-bottom-${name}`;
      mesh.position.set(0, spec.y, z);
      mesh.rotation.y = rotation;
      mesh.userData.surfaceTexture = texture;
      add(mesh, 'Hips');
    }
    return;
  }

  const legHeight = spec.scaleY * shortFactor * .82;
  const legWidth = spec.scaleX * .32;
  const legY = spec.y + (spec.scaleY - spec.scaleY * shortFactor) * .24;
  for (const [surface, baseTexture, z, rotation] of [
    ['front', frontTexture, spec.z + zOffset, 0],
    ['back', backTexture, spec.z - zOffset, Math.PI],
  ] as const) {
    if (!baseTexture) continue;
    for (const [index, side] of [-1, 1].entries()) {
      // Crop the UVs, keeping both legs subscribed to the original texture's
      // asynchronous artwork updates.
      const geometry = new T.PlaneGeometry(legWidth, legHeight);
      const uv = geometry.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) + index) / 2);
      const texture = baseTexture;
      const mesh = new T.Mesh(geometry, surfaceCompositeMaterial(texture, spec));
      mesh.name = `garment-composite-${surface}-leg-${side < 0 ? 'right' : 'left'}`;
      mesh.position.set(side * spec.scaleX * .22, legY, z);
      mesh.rotation.y = rotation;
      mesh.userData.surfaceTexture = texture;
      add(mesh, side > 0 ? 'UpperLeg.L' : 'UpperLeg.R');
    }
  }
}


function addFootwearSurfaceComposite(
  details: ClothingDetailLayer[],
  spec: RichGarmentVisualSpec,
  add: (mesh: T.Mesh, anchor: GarmentRigAnchor) => void,
) {
  const baseTexture = buildCompositeGarmentSurfaceTexture(details, 'front');
  if (!baseTexture) return;
  for (const side of [-1, 1]) {
    const texture = baseTexture;
    const mesh = new T.Mesh(
      new T.PlaneGeometry(spec.scaleX * .5, spec.scaleY * .34),
      surfaceCompositeMaterial(texture, spec),
    );
    mesh.name = `garment-composite-footwear-${side > 0 ? 'left' : 'right'}`;
    mesh.position.set(side * .2, spec.y + .02, spec.z + .285);
    mesh.rotation.x = -.18;
    mesh.userData.surfaceTexture = texture;
    add(mesh, side > 0 ? 'Foot.L' : 'Foot.R');
  }
}

function addHeadwearSurfaceComposite(
  details: ClothingDetailLayer[],
  spec: RichGarmentVisualSpec,
  add: (mesh: T.Mesh, anchor: GarmentRigAnchor) => void,
) {
  const texture = buildCompositeGarmentSurfaceTexture(details, 'front');
  if (!texture) return;
  const mesh = new T.Mesh(
    new T.PlaneGeometry(spec.scaleX * .62, spec.scaleY * .46),
    surfaceCompositeMaterial(texture, spec),
  );
  mesh.name = 'garment-composite-headwear-front';
  mesh.position.set(0, spec.y + spec.scaleY * .04, spec.z + spec.scaleZ * .42);
  mesh.userData.surfaceTexture = texture;
  add(mesh, 'Head');
}

export function buildProceduralGarment(item: ClothingItem, variant?: ClothingPreviewVariant) {
  const spec = buildRichGarmentVisualSpec(item, variant);
  const group = new T.Group();
  group.name = `rich-garment-${item.id}`;
  const texture = makeGarmentPatternTexture(spec);
  const material = garmentMaterial(spec, texture);
  const add = (mesh: T.Mesh, anchor: GarmentRigAnchor) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    markRigAnchor(mesh, anchor);
    group.add(mesh);
  };

  if (spec.slot === 'top') {
    const metrics = addTopGarment(item, spec, material, add);
    const flatDetails = Array.isArray(item.detail_layers) ? item.detail_layers.slice(0, 24) : [];
    const rendered = new Set<string>();
    addTopSurfaceComposites(flatDetails, spec, metrics, (mesh, anchor) => {
      rendered.add(mesh.name.slice('garment-composite-'.length));
      add(mesh, anchor);
    });
    // Canvas allocation can fail on just one surface. Preserve the matching
    // rig anchor without drawing over any successful composite.
    flatDetails.forEach((detail, index) => {
      if (!isCompositeSurfaceLayer(detail)) return;
      const surface = detail.surface || 'front';
      if (surface === 'left-sleeve' || surface === 'right-sleeve') {
        if (spec.sleeve === 'none' || spec.sleeve === 'sleeveless') return;
      } else if (surface !== 'front' && surface !== 'back') return;
      if (!rendered.has(surface)) addDetail(group, detail, index, spec);
    });
  } else if (spec.slot === 'bottom') {
    const garment = (item.garment_config || {}) as Record<string, unknown>;
    const category = String(item.category || '').toLowerCase();
    const templateKey = String(garment.templateKey || garment.template_key || '').toLowerCase();
    const skirtLike = templateKey === 'skirt' || /skirt|dress|a-line/.test(`${category} ${garment.silhouette || ''}`.toLowerCase());
    const construction = String(garment.construction || '').toLowerCase();
    const isWideLeg = templateKey === 'wide-leg';
    const isUnderwear = templateKey === 'underwear' || /underwear|brief/.test(category);
    const isShorts = templateKey === 'shorts' || /short/.test(category);
    const shortFactor = isUnderwear ? .29 : isShorts ? .52 : 1;
    if (skirtLike) {
      const waist = spec.scaleX * .39 * spec.waistScale;
      const hem = spec.scaleX * (.48 + spec.flare + spec.customFlare * .24);
      const skirtHeight = /mini/.test(String(garment.length || spec.length).toLowerCase()) ? spec.scaleY * .62 : spec.scaleY * .78;
      const skirt = new T.Mesh(new T.CylinderGeometry(waist, hem, skirtHeight, 40, 4, false), material);
      skirt.name = 'garment-skirt-body';
      skirt.scale.z = .7;
      skirt.position.set(0, spec.y + (spec.scaleY - skirtHeight) * .18, spec.z);
      add(skirt, 'Hips');
      const waistband = new T.Mesh(
        new T.CylinderGeometry(waist * 1.01, waist * 1.02, .045, 28, 1, true),
        garmentConstructionMaterial(spec, true),
      );
      waistband.name = 'garment-skirt-waistband';
      waistband.scale.z = .72;
      waistband.position.set(0, skirt.position.y + skirtHeight * .48, spec.z);
      add(waistband, 'Hips');
      if (construction === 'pleated-skirt') {
        for (let i = -4; i <= 4; i++) {
          const pleat = new T.Mesh(new T.BoxGeometry(.008, skirtHeight * .75, .01), garmentConstructionMaterial(spec));
          pleat.name = `garment-skirt-pleat-${i + 5}`;
          pleat.position.set(i * hem * .18, skirt.position.y - .02, spec.z + spec.scaleZ * .25);
          pleat.rotation.z = i * .012;
          add(pleat, 'Hips');
        }
      }
    } else {
      const legHeight = spec.scaleY * shortFactor;
      const topRadius = spec.scaleX * .18 * spec.waistScale;
      const bottomRadius = isWideLeg ? topRadius * 1.14 : topRadius * T.MathUtils.lerp(1.02, .74, spec.taper);
      for (const side of [-1, 1]) {
        const anchor = side > 0 ? 'UpperLeg.L' : 'UpperLeg.R';
        const leg = new T.Mesh(new T.CylinderGeometry(bottomRadius, topRadius, legHeight, 22, 4, false), material);
        leg.scale.z = .72;
        leg.position.set(side * spec.scaleX * .22, spec.y + (spec.scaleY - legHeight) * .24, spec.z);
        add(leg, anchor);
        leg.name = `garment-bottom-leg-${side > 0 ? 'left' : 'right'}`;
        if (!isUnderwear && !isShorts) {
          const crease = new T.Mesh(new T.BoxGeometry(.007, legHeight * .72, .006), garmentConstructionMaterial(spec));
          crease.name = `garment-trouser-crease-${side > 0 ? 'left' : 'right'}`;
          crease.position.set(side * spec.scaleX * .22, leg.position.y, spec.z + spec.scaleZ * .27);
          add(crease, anchor);
        }
      }
      if (isUnderwear || isShorts) {
        const waistband = new T.Mesh(
          new T.CylinderGeometry(spec.scaleX * .405 * spec.waistScale, spec.scaleX * .415 * spec.waistScale, .045, 28, 1, true),
          garmentConstructionMaterial(spec, true),
        );
        waistband.name = isUnderwear ? 'garment-underwear-waistband' : 'garment-shorts-waistband';
        waistband.scale.z = .72;
        waistband.position.set(0, spec.y + spec.scaleY * .43, spec.z);
        add(waistband, 'Hips');
      }

      if (construction === 'cargo-shorts') {
        for (const side of [-1, 1]) {
          const anchor = side > 0 ? 'UpperLeg.L' : 'UpperLeg.R';
          const pocket = new T.Mesh(new T.BoxGeometry(spec.scaleX * .19, .13, .035), garmentConstructionMaterial(spec, true));
          pocket.name = `garment-cargo-pocket-${side > 0 ? 'left' : 'right'}`;
          pocket.position.set(side * spec.scaleX * .31, spec.y + .02, spec.z + spec.scaleZ * .27);
          add(pocket, anchor);
          const flap = new T.Mesh(new T.BoxGeometry(spec.scaleX * .2, .035, .012), garmentConstructionMaterial(spec));
          flap.name = `garment-cargo-pocket-flap-${side > 0 ? 'left' : 'right'}`;
          flap.position.set(side * spec.scaleX * .31, spec.y + .09, spec.z + spec.scaleZ * .295);
          add(flap, anchor);
        }
      }

      if (construction === 'denim-shorts') {
        for (const side of [-1, 1]) {
          const anchor = side > 0 ? 'UpperLeg.L' : 'UpperLeg.R';
          const hem = new T.Mesh(new T.TorusGeometry(spec.scaleX * .105, .008, 7, 20), garmentConstructionMaterial(spec, true));
          hem.name = `garment-denim-short-hem-${side > 0 ? 'left' : 'right'}`;
          hem.rotation.x = Math.PI / 2;
          hem.scale.z = .72;
          hem.position.set(side * spec.scaleX * .22, spec.y - spec.scaleY * .13, spec.z);
          add(hem, anchor);
        }
        const fly = new T.Mesh(new T.BoxGeometry(.012, .12, .008), garmentConstructionMaterial(spec));
        fly.name = 'garment-denim-short-fly-stitch';
        fly.position.set(0, spec.y + .14, spec.z + spec.scaleZ * .28);
        add(fly, 'Hips');
      }

      if (construction === 'athletic-shorts') {
        for (const side of [-1, 1]) {
          const string = new T.Mesh(new T.CylinderGeometry(.0045, .0045, .12, 7), garmentConstructionMaterial(spec, true));
          string.name = `garment-athletic-drawstring-${side > 0 ? 'left' : 'right'}`;
          string.position.set(side * .025, spec.y + spec.scaleY * .4 - .055, spec.z + spec.scaleZ * .3);
          string.rotation.z = side * .08;
          add(string, 'Hips');
        }
      }

      if (construction === 'chinos') {
        for (const side of [-1, 1]) {
          const anchor = side > 0 ? 'UpperLeg.L' : 'UpperLeg.R';
          const pocket = new T.Mesh(new T.BoxGeometry(spec.scaleX * .13, .018, .012), garmentConstructionMaterial(spec, true));
          pocket.name = `garment-chino-pocket-${side > 0 ? 'left' : 'right'}`;
          pocket.position.set(side * spec.scaleX * .24, spec.y + spec.scaleY * .3, spec.z + spec.scaleZ * .28);
          pocket.rotation.z = side * .28;
          add(pocket, anchor);
        }
      }
    }
    const flatDetails = Array.isArray(item.detail_layers) ? item.detail_layers.slice(0, 24) : [];
    addBottomSurfaceComposites(flatDetails, spec, skirtLike, shortFactor, add);
  } else if (spec.slot === 'footwear') {
    const category = String(item.category || '').toLowerCase();
    const garment = (item.garment_config || {}) as Record<string, unknown>;
    const templateKey = String(garment.templateKey || garment.template_key || '').toLowerCase();
    const isBoot = templateKey === 'boots' || /boot/.test(category);
    const isTrainer = templateKey === 'trainers' || /trainer|sneaker/.test(category);
    for (const side of [-1, 1]) {
      const anchor = side > 0 ? 'Foot.L' : 'Foot.R';
      const upper = new T.Mesh(
        new T.CapsuleGeometry(spec.scaleY * (isBoot ? .52 : .42), spec.scaleZ * (isBoot ? .58 : .38), 6, 16),
        material,
      );
      upper.rotation.x = Math.PI / 2;
      upper.scale.set(1, isBoot ? 1.08 : .92, .78);
      upper.position.set(side * .2, spec.y + (isBoot ? .06 : .015), .11 + spec.z);
      add(upper, anchor);

      const toe = new T.Mesh(new T.SphereGeometry(spec.scaleY * (isTrainer ? .52 : .46), 18, 12), material);
      toe.scale.set(1.35, .55, 1.6);
      toe.position.set(side * .2, spec.y - .015, .24 + spec.z);
      add(toe, anchor);

      const sole = new T.Mesh(new T.BoxGeometry(spec.scaleX * .78, Math.max(.018, spec.scaleY * .11), spec.scaleZ * .86), garmentConstructionMaterial(spec, true));
      sole.name = `garment-shoe-sole-${side > 0 ? 'left' : 'right'}`;
      sole.position.set(side * .2, spec.y - spec.scaleY * .34, .14 + spec.z);
      add(sole, anchor);
      if (isBoot || isTrainer) {
        const suffix = side > 0 ? 'left' : 'right';
        const radius = spec.scaleY * (isBoot ? .52 : .42);
        const laceMaterial = garmentConstructionMaterial(spec, true);
        const lacePositions: number[] = [];
        const laceY = spec.y + (isBoot ? .06 : .015) + radius * .78;
        const width = radius * .85;
        const length = spec.scaleZ * .24;
        for (let row = 0; row < 4; row++) {
          const z = .11 + spec.z - length / 2 + row * length / 4;
          for (const direction of [-1, 1]) {
            const ax = direction * width / 2, bx = -ax;
            const bz = z + length / 4;
            const thickness = .0025;
            for (const [x, zz] of [[ax,z-thickness],[ax,z+thickness],[bx,bz+thickness],[ax,z-thickness],[bx,bz+thickness],[bx,bz-thickness]]) lacePositions.push(x, 0, zz);
          }
        }
        const laceGeometry = new T.BufferGeometry();
        laceGeometry.setAttribute('position', new T.Float32BufferAttribute(lacePositions, 3));
        laceGeometry.computeVertexNormals();
        laceMaterial.side = T.DoubleSide;
        const laces = new T.Mesh(laceGeometry, laceMaterial);
        laces.name = `garment-shoe-laces-${suffix}`;
        laces.position.set(side * .2, laceY + .002, 0);
        add(laces, anchor);

        const treadPositions: number[] = [];
        const treadWidth = spec.scaleX * .72, treadLength = spec.scaleZ * .78;
        for (let row = 0; row < 6; row++) {
          const z = -treadLength / 2 + (row + .5) * treadLength / 6;
          for (const edge of [-1, 1]) {
            const x = edge * treadWidth * .28;
            const tread = new T.BoxGeometry(treadWidth * .32, .007, treadLength * .09).toNonIndexed();
            tread.translate(x, 0, z);
            treadPositions.push(...Array.from(tread.attributes.position.array));
            tread.dispose();
          }
        }
        const treadGeometry = new T.BufferGeometry();
        treadGeometry.setAttribute('position', new T.Float32BufferAttribute(treadPositions, 3));
        treadGeometry.computeVertexNormals();
        const tread = new T.Mesh(treadGeometry, new T.MeshStandardMaterial({ color: isBoot ? '#252525' : '#555555', roughness: .95 }));
        tread.name = `garment-shoe-tread-${suffix}`;
        tread.position.copy(sole.position);
        tread.position.y -= Math.max(.018, spec.scaleY * .11) / 2;
        add(tread, anchor);
      }
    }
    const flatDetails = Array.isArray(item.detail_layers) ? item.detail_layers.slice(0, 24) : [];
    addFootwearSurfaceComposite(flatDetails, spec, add);
  } else if (spec.slot === 'headwear') {
    const garment = (item.garment_config || {}) as Record<string, unknown>;
    const templateKey = String(garment.templateKey || garment.template_key || '').toLowerCase();
    const description = `${item.name} ${item.category} ${spec.silhouette}`.toLowerCase();
    const isBeanie = templateKey === 'beanie' || /beanie|wool|knit/.test(description);
    const isCap = templateKey === 'cap' || /cap|baseball|trucker/.test(description);
    const isWideBrim = templateKey === 'wide-brim-hat' || /fedora|cowboy|sun|wide|witch/.test(description);
    const crownHeight = isBeanie ? spec.scaleY * 1.12 : isWideBrim ? spec.scaleY * .92 : spec.scaleY * .78;
    const crownTop = spec.scaleX * (isBeanie ? .5 : isWideBrim ? .46 : .52);
    const crownBottom = spec.scaleX * (isBeanie ? .6 : .58);
    const crown = new T.Mesh(new T.CylinderGeometry(crownTop, crownBottom, crownHeight, 36, 3), material);
    crown.scale.z = .86;
    crown.position.set(0, spec.y + crownHeight * .08, spec.z);
    add(crown, 'Head');

    if (!isBeanie) {
      if (isCap) {
        const brim = new T.Mesh(new T.BoxGeometry(spec.scaleX * .64, .024, spec.scaleZ * .72), material);
        brim.position.set(0, spec.y - crownHeight * .4, spec.z + spec.scaleZ * .32);
        brim.rotation.x = -.08;
        add(brim, 'Head');
      } else {
        const brimRadius = spec.scaleX * (isWideBrim ? .9 : .7);
        const brim = new T.Mesh(new T.CylinderGeometry(brimRadius, brimRadius, .024, 40), material);
        brim.scale.z = .82;
        brim.position.set(0, spec.y - crownHeight * .42, spec.z);
        add(brim, 'Head');
      }
    }
    const flatDetails = Array.isArray(item.detail_layers) ? item.detail_layers.slice(0, 24) : [];
    addHeadwearSurfaceComposite(flatDetails, spec, add);
  } else if (spec.slot === 'eyewear') {
    const garment = (item.garment_config || {}) as Record<string, unknown>;
    const templateKey = String(garment.templateKey || garment.template_key || '').toLowerCase();
    const description = `${item.name} ${item.category} ${spec.silhouette}`.toLowerCase();
    const isSquare = templateKey === 'square-glasses' || /square|wayfarer|rect/.test(description);
    const isAviator = templateKey === 'aviators' || /aviator/.test(description);
    const isSunglasses = /sun|shade|dark/.test(description);
    const frameMaterial = new T.MeshStandardMaterial({ color: spec.primaryColor, roughness: .28, metalness: .45 });
    const lensMaterial = new T.MeshPhysicalMaterial({
      color: isSunglasses ? '#1b2430' : '#b8d7e8',
      transparent: true,
      opacity: isSunglasses ? .72 : .28,
      roughness: .08,
      metalness: 0,
      transmission: isSunglasses ? .05 : .45,
    });
    for (const side of [-1, 1]) {
      const x = side * .13;
      const frame = isSquare
        ? new T.Mesh(new T.BoxGeometry(.19, .105, .014), frameMaterial)
        : new T.Mesh(new T.TorusGeometry(isAviator ? .095 : .09, .011, 10, 28), frameMaterial);
      frame.position.set(x, spec.y, .18 + spec.z);
      if (isAviator) frame.scale.set(1.05, 1.18, 1);
      add(frame, 'Head');

      const lens = new T.Mesh(
        isSquare ? new T.PlaneGeometry(.16, .078) : new T.CircleGeometry(isAviator ? .078 : .073, 28),
        lensMaterial,
      );
      lens.position.set(x, spec.y, .188 + spec.z);
      if (isAviator) lens.scale.set(1, 1.18, 1);
      add(lens, 'Head');
    }
    const bridge = new T.Mesh(new T.BoxGeometry(.075, .011, .011), frameMaterial);
    bridge.position.set(0, spec.y + (isAviator ? .01 : 0), .18 + spec.z);
    add(bridge, 'Head');
    for (const side of [-1, 1]) {
      const arm = new T.Mesh(new T.BoxGeometry(.13, .01, .01), frameMaterial);
      arm.position.set(side * .225, spec.y, .13 + spec.z);
      arm.rotation.y = side * .32;
      add(arm, 'Head');
    }
  } else {
    const description = `${item.name} ${item.category}`.toLowerCase();
    if (/necklace|chain|choker/.test(description)) {
      const necklace = new T.Mesh(new T.TorusGeometry(.19, .012, 10, 36, Math.PI * 1.55), material);
      necklace.position.set(0, spec.y + .12, .16 + spec.z);
      necklace.rotation.z = Math.PI * .72;
      necklace.name = 'garment-necklace';
      if (!/choker/.test(description)) {
        // Bend only the hanging portion of the chain. The upper arc remains
        // fixed to its existing neck position, including on a moving torso.
        const position = necklace.geometry.attributes.position;
        const delta = new Float32Array(position.count * 3);
        const angle = necklace.rotation.z;
        const sin = Math.sin(angle), cos = Math.cos(angle);
        for (let i = 0; i < position.count; i++) {
          const y = position.getX(i) * sin + position.getY(i) * cos;
          const weight = T.MathUtils.smoothstep(-y, .025, .17);
          delta[i * 3] = cos * .012 * weight;
          delta[i * 3 + 1] = -sin * .012 * weight;
        }
        const sway = new T.BufferAttribute(delta, 3);
        sway.name = 'necklaceSway';
        necklace.geometry.morphAttributes.position = [sway];
        necklace.geometry.morphTargetsRelative = true;
        necklace.geometry.computeBoundingSphere();
        necklace.updateMorphTargets();
      }
      add(necklace, 'Torso');
    } else {
      const accessory = new T.Mesh(new T.TorusGeometry(.18, .018, 10, 32), material);
      accessory.position.set(0, spec.y, .18 + spec.z);
      accessory.rotation.x = Math.PI / 2;
      add(accessory, 'Torso');
    }
  }

  group.position.x = spec.bodyOffsetX;
  // Keep all generated clothing in avatar proportions even when older records
  // contain out-of-range render controls.
  group.scale.set(
    T.MathUtils.clamp(group.scale.x, .75, 1.25),
    T.MathUtils.clamp(group.scale.y, .75, 1.25),
    T.MathUtils.clamp(group.scale.z, .75, 1.25),
  );

  const details = Array.isArray(item.detail_layers) ? item.detail_layers.slice(0, 24) : [];
  details.filter(detail => !(['top', 'bottom', 'footwear', 'headwear'].includes(spec.slot) && isCompositeSurfaceLayer(detail))).forEach((detail, index) => addDetail(group, detail, index, spec));
  if (spec.distress > .05) {
    const distressMaterial = new T.MeshBasicMaterial({ color: '#151515', transparent: true, opacity: Math.min(.5, .12 + spec.distress * .35), wireframe: true });
    const distress = new T.Mesh(new T.SphereGeometry(Math.max(.3, spec.scaleX * .58), 12, 8), distressMaterial);
    distress.scale.set(1.15, 1.3, .58);
    distress.position.set(0, spec.y, spec.z + .04);
    add(distress, defaultAnchor(spec));
  }

  group.userData.dispose = () => {
    texture?.dispose();
    const surfaces = new Set<T.Texture>();
    group.traverse(object => {
      if (!(object instanceof T.Mesh)) return;
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach(entry => entry.dispose());
      const detailTexture = object.userData.detailTexture as T.Texture | undefined;
      detailTexture?.dispose();
      const surfaceTexture = object.userData.surfaceTexture as T.Texture | undefined;
      if (surfaceTexture) surfaces.add(surfaceTexture);
    });
    surfaces.forEach(surface => surface.dispose());
  };
  return group;
}

export function disposeProceduralGarment(group: T.Group | null | undefined) {
  if (!group) return;
  group.userData.dispose?.();
}
