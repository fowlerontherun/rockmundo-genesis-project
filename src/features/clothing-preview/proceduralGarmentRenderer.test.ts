import * as T from 'three';
import * as textures from './garmentSurfaceTextures';
import { describe, expect, it, vi } from 'vitest';
import type { ClothingDetailLayer, ClothingItem } from '@/hooks/useSkinStore';
import { buildProceduralGarment, disposeProceduralGarment } from './proceduralGarmentRenderer';
import { isCompositeSurfaceLayer } from './garmentSurfaceTextures';

// Exercise fallback geometry even when CI has the optional native canvas package.
function buildWithoutCanvas(clothing: ClothingItem) {
  const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  try {
    return buildProceduralGarment(clothing);
  } finally {
    context.mockRestore();
  }
}

function item(category: string, wearableSlot: string, garment: Record<string, unknown> = {}): ClothingItem {
  return {
    id: `${wearableSlot}-item`,
    name: 'Rig test garment',
    description: null,
    category,
    wearable_slot: wearableSlot,
    price: 0,
    is_premium: false,
    rarity: 'common',
    color_variants: [],
    collection_id: null,
    release_date: null,
    expiry_date: null,
    is_limited_edition: false,
    featured: false,
    rpm_asset_id: null,
    garment_config: garment,
    material_config: { fabric: 'cotton', primaryColor: '#20232b', secondaryColor: '#d8ad49' },
    pattern_config: { type: 'solid' },
    detail_layers: [],
  } as ClothingItem;
}

function detail(type: ClothingDetailLayer['type']): ClothingDetailLayer {
  return { id: 'layer', type, name: type, zone: 'main', color: '#ffffff' };
}

function anchors(clothing: ClothingItem) {
  const garment = buildProceduralGarment(clothing);
  const result: string[] = [];
  garment.traverse(object => {
    if (object instanceof T.Mesh) result.push(String(object.userData.rigAnchor || ''));
  });
  disposeProceduralGarment(garment);
  return result;
}

describe('procedural garment stage rig anchors', () => {
  it('keeps default tops within avatar-sized bounds instead of spanning the whole scene', () => {
    const garment = buildProceduralGarment(item('t-shirt', 'top', { sleeve: 'short', silhouette: 'classic', collar: 'crew' }));
    const box = new T.Box3().setFromObject(garment);
    expect(box.max.x - box.min.x).toBeLessThan(1.45);
    expect(box.max.y - box.min.y).toBeLessThan(1.65);
    disposeProceduralGarment(garment);
  });

  it('treats editor detail scale 100 as 100 percent, not one hundred world units', () => {
    const clothing = item('t-shirt', 'top', { sleeve: 'none' });
    clothing.detail_layers = [{
      id: 'detail-1',
      type: 'graphic',
      name: 'Chest graphic',
      zone: 'main',
      color: '#ffffff',
      secondaryColor: '#000000',
      scale: 100,
      rotation: 0,
      opacity: 100,
      offsetX: 0,
      offsetY: 0,
    }];
    const garment = buildWithoutCanvas(clothing);
    const detail = garment.children[garment.children.length - 1] as T.Mesh;
    detail.geometry.computeBoundingBox();
    const box = detail.geometry.boundingBox;
    if (!box) throw new Error('Expected detail bounds');
    expect(box.max.x - box.min.x).toBeLessThan(.2);
    expect(box.max.y - box.min.y).toBeLessThan(.15);
    disposeProceduralGarment(garment);
  });

  it('classifies printable artwork separately from structural garment details', () => {
    expect(isCompositeSurfaceLayer({ type: 'text' } as ClothingDetailLayer)).toBe(true);
    expect(isCompositeSurfaceLayer({ type: 'graphic' } as ClothingDetailLayer)).toBe(true);
    expect(isCompositeSurfaceLayer({ type: 'badge' } as ClothingDetailLayer)).toBe(true);
    expect(isCompositeSurfaceLayer({ type: 'zip' } as ClothingDetailLayer)).toBe(false);
    expect(isCompositeSurfaceLayer({ type: 'studs' } as ClothingDetailLayer)).toBe(false);
  });

  it('keeps structural details as geometry while compositing flat artwork', () => {
    const clothing = item('jacket', 'top', { sleeve: 'long', closure: 'zip' });
    clothing.detail_layers = [
      { id: 'zip-1', type: 'zip', name: 'Side zip', zone: 'trim', color: '#cccccc', scale: 100, rotation: 0, opacity: 100, offsetX: 20, offsetY: 0, surface: 'front' },
    ];
    const garment = buildProceduralGarment(clothing);
    const structural = garment.children.filter(child => child instanceof T.Mesh && child.userData.rigAnchor === 'Torso');
    expect(structural.length).toBeGreaterThan(1);
    disposeProceduralGarment(garment);
  });

  it('keeps a successful chest composite and falls back only for the missing right sleeve', () => {
    const clothing = item('t-shirt', 'top', { sleeve: 'short' });
    const empty = buildProceduralGarment(clothing);
    const layer = { type: 'badge', name: 'Tour', zone: 'main', color: '#ffffff',
      scale: 100, rotation: 0, opacity: 100, offsetX: 0, offsetY: 0 } as const;
    clothing.detail_layers = [
      { ...layer, id: 'chest', surface: 'front' },
      { ...layer, id: 'arm', surface: 'right-sleeve' },
    ];
    const spy = vi.spyOn(textures, 'buildCompositeGarmentSurfaceTexture')
      .mockImplementation((_, surface) => surface === 'front' ? new T.CanvasTexture(document.createElement('canvas')) : null);
    try {
      const garment = buildProceduralGarment(clothing);
      expect(garment.children).toHaveLength(empty.children.length + 2);
      expect(garment.getObjectByName('garment-composite-front')).toBeDefined();
      expect(garment.children.at(-1)?.userData.rigAnchor).toBe('UpperArm.R');
      disposeProceduralGarment(garment);
    } finally {
      spy.mockRestore();
      disposeProceduralGarment(empty);
    }
  });

  it('draws editor scale 100 at 28% of the chest texture and anchors the composite sleeve', () => {
    const ctx = { clearRect: vi.fn(), save: vi.fn(), restore: vi.fn(), translate: vi.fn(),
      rotate: vi.fn(), fillText: vi.fn(), fillRect: vi.fn() };
    const canvas: { getContext(type: '2d'): CanvasRenderingContext2D | null } = HTMLCanvasElement.prototype;
    const context = vi.spyOn(canvas, 'getContext')
      .mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    try {
      const clothing = item('t-shirt', 'top', { sleeve: 'short' });
      const layer = { type: 'graphic', name: 'Print', zone: 'main', color: '#ffffff',
        scale: 100, rotation: 0, opacity: 100, offsetX: 0, offsetY: 0 } as const;
      clothing.detail_layers = [{ ...layer, id: 'chest', surface: 'front' }, { ...layer, id: 'arm', surface: 'left-sleeve' }];
      const garment = buildProceduralGarment(clothing);
      expect(ctx.fillText).toHaveBeenCalledWith('Print', 0, 0, 1024 * .28);
      const sleeve = garment.getObjectByName('garment-composite-left-sleeve');
      expect(sleeve?.userData.rigAnchor).toBe('UpperArm.L');
      expect(sleeve?.position.x).toBeGreaterThan(0);
      disposeProceduralGarment(garment);
    } finally {
      context.mockRestore();
    }
  });

  it('shares a live trouser print with independent UV halves until disposal', () => {
    const texture = new T.CanvasTexture(document.createElement('canvas'));
    const dispose = vi.spyOn(texture, 'dispose');
    const spy = vi.spyOn(textures, 'buildCompositeGarmentSurfaceTexture')
      .mockImplementation((_, surface) => surface === 'front' ? texture : null);
    try {
      const garment = buildProceduralGarment(item('pants', 'bottom'));
      for (const [side, min] of [['right', 0], ['left', .5]] as const) {
        const mesh = garment.getObjectByName('garment-composite-front-leg-' + side) as T.Mesh;
        expect(mesh.userData.surfaceTexture).toBe(texture);
        const uv = mesh.geometry.getAttribute('uv');
        const u = Array.from({length:uv.count}, (_,i) => uv.getX(i));
        expect([Math.min(...u), Math.max(...u)]).toEqual([min, min + .5]);
      }
      expect(dispose).not.toHaveBeenCalled();
      disposeProceduralGarment(garment);
      expect(dispose).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });

  it('places sleeve details on the matching arm anchor', () => {
    const clothing = item('t-shirt', 'top', { sleeve: 'short' });
    clothing.detail_layers = [{
      id: 'left-sleeve',
      type: 'badge',
      name: 'Sleeve badge',
      zone: 'main',
      color: '#ffffff',
      scale: 100,
      rotation: 0,
      opacity: 100,
      offsetX: 0,
      offsetY: 0,
      surface: 'left-sleeve',
      widthScale: 100,
      heightScale: 100,
    }];
    const garment = buildWithoutCanvas(clothing);
    const detail = garment.children[garment.children.length - 1] as T.Mesh;
    expect(detail.userData.rigAnchor).toBe('UpperArm.L');
    expect(Math.abs(detail.rotation.y)).toBeCloseTo(Math.PI / 2);
    disposeProceduralGarment(garment);
  });

  it('places back details behind the garment instead of floating on the chest', () => {
    const clothing = item('t-shirt', 'top', { sleeve: 'none' });
    clothing.detail_layers = [{
      id: 'back-print',
      type: 'graphic',
      name: 'Back print',
      zone: 'main',
      color: '#ffffff',
      scale: 100,
      rotation: 0,
      opacity: 100,
      offsetX: 0,
      offsetY: 0,
      surface: 'back',
      widthScale: 100,
      heightScale: 100,
    }];
    const garment = buildWithoutCanvas(clothing);
    const detail = garment.children[garment.children.length - 1] as T.Mesh;
    expect(detail.position.z).toBeLessThan(0);
    expect(Math.abs(detail.rotation.y)).toBeCloseTo(Math.PI);
    disposeProceduralGarment(garment);
  });

  it('renders shorts substantially shorter than full trousers', () => {
    const shorts = buildProceduralGarment(item('shorts', 'bottom'));
    const trousers = buildProceduralGarment(item('pants', 'bottom'));
    const shortBox = new T.Box3().setFromObject(shorts);
    const trouserBox = new T.Box3().setFromObject(trousers);
    expect(shortBox.max.y - shortBox.min.y).toBeLessThan(trouserBox.max.y - trouserBox.min.y);
    disposeProceduralGarment(shorts);
    disposeProceduralGarment(trousers);
  });
  it('builds top garments from an extruded clothing panel rather than a primitive capsule or cylinder', () => {
    const garment = buildProceduralGarment(item('t-shirt', 'top', { sleeve: 'short', silhouette: 'classic', collar: 'crew' }));
    const torso = garment.children.find(
      (child): child is T.Mesh => child instanceof T.Mesh && child.userData.rigAnchor === 'Torso',
    );
    expect(torso?.geometry.type).toBe('ExtrudeGeometry');
    if (!torso) throw new Error('Expected torso mesh');
    torso.geometry.computeBoundingBox();
    const box = torso.geometry.boundingBox;
    if (!box) throw new Error('Expected torso bounds');
    expect(box.max.x - box.min.x).toBeGreaterThan(box.max.z - box.min.z);
    expect(box.max.y - box.min.y).toBeGreaterThan(.5);
    disposeProceduralGarment(garment);
  });

  it('creates a real neckline notch in the top panel', () => {
    const crew = buildProceduralGarment(item('t-shirt', 'top', { sleeve: 'none', collar: 'crew' }));
    const vneck = buildProceduralGarment(item('t-shirt', 'top', { sleeve: 'none', collar: 'v-neck' }));
    const crewTorso = crew.children.find(
      (child): child is T.Mesh => child instanceof T.Mesh && child.userData.rigAnchor === 'Torso',
    );
    const vTorso = vneck.children.find(
      (child): child is T.Mesh => child instanceof T.Mesh && child.userData.rigAnchor === 'Torso',
    );
    if (!crewTorso || !vTorso) throw new Error('Expected neckline torso meshes');
    expect(crewTorso.geometry.attributes.position.count).toBeGreaterThan(20);
    expect(vTorso.geometry.attributes.position.count).toBeGreaterThan(20);
    expect(vTorso.geometry.attributes.position.count).not.toBe(crewTorso.geometry.attributes.position.count);
    disposeProceduralGarment(crew);
    disposeProceduralGarment(vneck);
  });

  it('lays sleeves along the avatar arms instead of vertically', () => {
    const garment = buildProceduralGarment(item('shirt', 'top', { sleeve: 'elbow' }));
    const sleeves = garment.children.filter(
      (child): child is T.Mesh => child instanceof T.Mesh && String(child.userData.rigAnchor).startsWith('UpperArm'),
    );
    expect(sleeves).toHaveLength(2);
    expect(Math.abs(sleeves[0].rotation.z)).toBeCloseTo(Math.PI / 2);
    disposeProceduralGarment(garment);
  });

  it('adds visible construction seams and folds without changing rig ownership', () => {
    const garment = buildProceduralGarment(item('shirt', 'top', { sleeve: 'long', silhouette: 'classic', collar: 'crew' }));
    expect(garment.getObjectByName('garment-shoulder-seam-left')).toBeTruthy();
    expect(garment.getObjectByName('garment-shoulder-seam-right')).toBeTruthy();
    expect(garment.getObjectByName('garment-hem-seam')).toBeTruthy();
    expect(garment.getObjectByName('garment-front-fold-1')).toBeTruthy();
    for (const name of ['garment-shoulder-seam-left', 'garment-shoulder-seam-right', 'garment-hem-seam', 'garment-front-fold-1']) {
      expect(garment.getObjectByName(name)?.userData.rigAnchor).toBe('Torso');
    }
    disposeProceduralGarment(garment);
  });


  it('adds hoodie pocket and drawstrings from the explicit hoodie template', () => {
    const garment = buildProceduralGarment(item('top', 'top', { templateKey: 'hoodie', sleeve: 'long', collar: 'hood' }));
    expect(garment.getObjectByName('garment-hoodie-kangaroo-pocket')).toBeTruthy();
    expect(garment.getObjectByName('garment-hoodie-drawstring-left')).toBeTruthy();
    expect(garment.getObjectByName('garment-hoodie-drawstring-right')).toBeTruthy();
    disposeProceduralGarment(garment);
  });

  it('adds shirt placket and chest pocket from the explicit shirt template', () => {
    const garment = buildProceduralGarment(item('top', 'top', { templateKey: 'shirt', sleeve: 'long', collar: 'shirt' }));
    expect(garment.getObjectByName('garment-shirt-placket')).toBeTruthy();
    expect(garment.getObjectByName('garment-shirt-chest-pocket')).toBeTruthy();
    disposeProceduralGarment(garment);
  });

  it('adds jacket lapels and pockets as construction geometry', () => {
    const garment = buildProceduralGarment(item('top', 'top', { templateKey: 'jacket', sleeve: 'long' }));
    expect(garment.getObjectByName('garment-jacket-lapel-left')).toBeTruthy();
    expect(garment.getObjectByName('garment-jacket-lapel-right')).toBeTruthy();
    expect(garment.getObjectByName('garment-jacket-pocket-left')).toBeTruthy();
    expect(garment.getObjectByName('garment-jacket-pocket-right')).toBeTruthy();
    disposeProceduralGarment(garment);
  });

  it('forces vest templates sleeveless even when a legacy sleeve value is present', () => {
    const garment = buildProceduralGarment(item('top', 'top', { templateKey: 'vest', sleeve: 'long' }));
    const armMeshes = garment.children.filter(
      child => child instanceof T.Mesh && String(child.userData.rigAnchor).startsWith('UpperArm'),
    );
    expect(armMeshes).toHaveLength(0);
    expect(garment.getObjectByName('garment-vest-armhole-left')).toBeTruthy();
    expect(garment.getObjectByName('garment-vest-armhole-right')).toBeTruthy();
    disposeProceduralGarment(garment);
  });

  it('renders coat bodies longer than jacket bodies at the same base scale', () => {
    const coat = buildProceduralGarment(item('top', 'top', { templateKey: 'coat', sleeve: 'long' }));
    const jacket = buildProceduralGarment(item('top', 'top', { templateKey: 'jacket', sleeve: 'long' }));
    const coatBox = new T.Box3().setFromObject(coat);
    const jacketBox = new T.Box3().setFromObject(jacket);
    expect(coatBox.max.y - coatBox.min.y).toBeGreaterThan(jacketBox.max.y - jacketBox.min.y);
    disposeProceduralGarment(coat);
    disposeProceduralGarment(jacket);
  });

  it('anchors top bodies and sleeves to torso and both upper arms', () => {
    const result = anchors(item('shirt', 'top', { sleeve: 'long' }));
    expect(result).toContain('Torso');
    expect(result).toContain('UpperArm.L');
    expect(result).toContain('UpperArm.R');
  });

  it('anchors trouser legs and construction creases independently to both upper legs', () => {
    const garment = buildProceduralGarment(item('pants', 'bottom'));
    expect(anchors(item('pants', 'bottom'))).toEqual(expect.arrayContaining(['UpperLeg.L', 'UpperLeg.R']));
    expect(garment.getObjectByName('garment-trouser-crease-left')?.userData.rigAnchor).toBe('UpperLeg.L');
    expect(garment.getObjectByName('garment-trouser-crease-right')?.userData.rigAnchor).toBe('UpperLeg.R');
    disposeProceduralGarment(garment);
  });

  it('anchors footwear independently to both feet', () => {
    expect(anchors(item('shoes', 'footwear'))).toEqual(expect.arrayContaining(['Foot.L', 'Foot.R']));
  });

  it('anchors headwear to the head', () => {
    const result = anchors(item('hat', 'headwear'));
    expect(result.length).toBeGreaterThan(0);
    expect(result.every(anchor => anchor === 'Head')).toBe(true);
  });
});

it('gives procedural leather jackets shaped lapels and torso-bound hardware', () => {
  const clothing = item('jacket', 'top', { templateKey: 'jacket', sleeve: 'long', closure: 'zip' });
  clothing.material_config = { fabric: 'leather', primaryColor: '#20232b', secondaryColor: '#aaaaaa' };
  const garment = buildProceduralGarment(clothing);
  for (const side of ['left', 'right']) {
    const lapel = garment.getObjectByName(`garment-jacket-lapel-${side}`) as T.Mesh;
    expect(lapel.geometry.type).toBe('ExtrudeGeometry');
    for (const name of [`garment-jacket-lapel-${side}`, `garment-jacket-lapel-snap-${side}`, `garment-jacket-pocket-zip-${side}`]) {
      const mesh = garment.getObjectByName(name) as T.Mesh;
      expect(mesh.userData.rigAnchor).toBe('Torso');
      expect(Array.from(mesh.geometry.attributes.position.array).every(Number.isFinite)).toBe(true);
    }
  }
  disposeProceduralGarment(garment);
});

it('adds denim-specific pocket construction without changing other jacket fabrics', () => {
  const denim = item('jacket', 'top', { templateKey: 'jacket', sleeve: 'long', closure: 'button' });
  denim.material_config = { fabric: 'denim', primaryColor: '#263f61', secondaryColor: '#c7a77b' };
  const model = buildProceduralGarment(denim);
  const cotton = buildProceduralGarment(item('jacket', 'top', { templateKey: 'jacket', sleeve: 'long' }));
  for (const side of ['left', 'right']) {
    for (const part of ['chest-pocket', 'pocket-flap', 'pocket-button', 'pocket-stitching']) {
      const name = `garment-denim-${part}-${side}`;
      const mesh = model.getObjectByName(name) as T.Mesh;
      expect(mesh.userData.rigAnchor).toBe('Torso');
      expect(Array.from(mesh.geometry.attributes.position.array).every(Number.isFinite)).toBe(true);
      expect(cotton.getObjectByName(name)).toBeUndefined();
    }
    const stitch = model.getObjectByName(`garment-denim-pocket-stitching-${side}`) as T.Mesh;
    expect(stitch.geometry.attributes.position.count).toBeGreaterThan(24);
  }
  disposeProceduralGarment(model);
  disposeProceduralGarment(cotton);
});

it.each(['boots', 'trainers'])('adds independently anchored lace and tread details to %s', templateKey => {
  const garment = buildProceduralGarment(item(templateKey, 'footwear', { templateKey }));
  for (const [side, anchor] of [['left', 'Foot.L'], ['right', 'Foot.R']]) {
    for (const part of ['laces', 'tread']) {
      const mesh = garment.getObjectByName(`garment-shoe-${part}-${side}`) as T.Mesh;
      expect(mesh.userData.rigAnchor).toBe(anchor);
      expect(mesh.geometry.attributes.position.count).toBeGreaterThan(24);
      expect(Array.from(mesh.geometry.attributes.position.array).every(Number.isFinite)).toBe(true);
    }
  }
  disposeProceduralGarment(garment);
});

it('keeps necklace upper arc fixed and excludes fitted chokers from sway', () => {
  const chain = item('necklace', 'accessory');
  const choker = item('choker', 'accessory');
  const model = buildProceduralGarment(chain);
  const fitted = buildProceduralGarment(choker);
  const mesh = model.getObjectByName('garment-necklace') as T.Mesh;
  expect(mesh.userData.rigAnchor).toBe('Torso');
  expect(mesh.morphTargetDictionary?.necklaceSway).toBe(0);
  const pos = mesh.geometry.attributes.position;
  const morph = mesh.geometry.morphAttributes.position[0];
  let anchored = 0, moving = 0;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getX(i) * Math.sin(mesh.rotation.z) + pos.getY(i) * Math.cos(mesh.rotation.z);
    const displacement = Math.hypot(morph.getX(i), morph.getY(i), morph.getZ(i));
    expect(displacement).toBeLessThanOrEqual(.012001);
    if (y >= 0) { expect(displacement).toBe(0); anchored++; }
    if (displacement > .001) moving++;
  }
  expect(anchored).toBeGreaterThan(0);
  expect(moving).toBeGreaterThan(0);
  expect((fitted.getObjectByName('garment-necklace') as T.Mesh).morphTargetDictionary?.necklaceSway).toBeUndefined();
  disposeProceduralGarment(model);
  disposeProceduralGarment(fitted);
});
