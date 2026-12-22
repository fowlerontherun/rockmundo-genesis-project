// @vitest-environment node
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { assemblePlayerModel, disposeModel, rememberMerchTexture, fittedSleeveClearance, type ModelLibrary, trouserJointEase, denimKneeFold, fittedSleeveFold } from './model';
import { appearanceSchema, defaultAppearance, resolveAppearance, STYLES, modelFile, SLOTS, STARTER_ITEMS, STARTER_VISUAL_FALLBACKS, starterItemsForWardrobe, visualEquipmentItem, equipmentStyle, resolveAppearance as roundTrip } from './appearance';
import { Musician } from '@/features/gig-demo-3d/performers';

const library: ModelLibrary = new Map();
beforeAll(async () => {
  for (const frame of ['masculine', 'feminine'] as const) for (const style of STYLES) {
    const file = modelFile(frame, style), data = readFileSync(`public/gig-demo-3d/${file}`);
    library.set(file, (await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer, '')).scene);
  }
});

function boneWeight(mesh: T.SkinnedMesh, vertex: number, pattern: RegExp) {
  const indices = mesh.geometry.getAttribute('skinIndex'), weights = mesh.geometry.getAttribute('skinWeight');
  let total = 0;
  for (let c = 0; c < 4; c++) if (pattern.test(mesh.skeleton.bones[indices.getComponent(vertex, c)]?.name ?? '')) total += weights.getComponent(vertex, c);
  return total;
}

function expectGarmentArmCoverage(model: T.Object3D, pattern: RegExp, limit: number) {
  let triangles = 0;
  model.traverse(node => {
    if (!(node instanceof T.SkinnedMesh) || !/Body/i.test(node.name + node.parent?.name)) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    const geometry = node.geometry;
    const groups = geometry.groups.length ? geometry.groups : [{ start: 0, count: geometry.index?.count ?? geometry.getAttribute('position').count, materialIndex: 0 }];
    for (const group of groups) {
      const material = materials[group.materialIndex ?? 0];
      if (!material.visible || /skin|eye|earring|metal|hair/i.test(material.name)) continue;
      for (let i = group.start; i < group.start + group.count; i += 3) {
        const weights = [0,1,2].map(offset => boneWeight(node, geometry.index ? geometry.index.getX(i + offset) : i + offset, pattern));
        expect(weights.reduce((sum, weight) => sum + weight, 0) / 3, `${node.name}: ${material.name}`).toBeLessThanOrEqual(limit);
        triangles++;
      }
    }
  });
  expect(triangles).toBeGreaterThan(0);
}

describe('shipped modular stage models', () => {
  it.each(['masculine', 'feminine'] as const)('assembles every %s starter outfit with correctly bound and scaled parts', frame => {
    for (const head of STYLES) for (const top of STYLES) for (const bottom of STYLES) for (const footwear of STYLES) {
      const appearance = defaultAppearance(); appearance.body.frame = frame; appearance.head.style = head;
      appearance.equipment.top.itemId = `starter.top.${top}`; appearance.equipment.bottom.itemId = `starter.bottom.${bottom}`; appearance.equipment.footwear.itemId = `starter.footwear.${footwear}`;
      const model = assemblePlayerModel(library, appearance);
      const boneNames: string[] = []; model.traverse(node => { if (node instanceof T.Bone) boneNames.push(node.name); });
      expect(new Set(boneNames).size).toBe(boneNames.length);
      const parts = new Set<string>(); let skinVertices = 0;
      model.traverse(node => {
        if (!(node instanceof T.SkinnedMesh)) return;
        let parent: T.Object3D | null = node; while (parent && !/_(Body|Head|Legs|Feet)/i.test(parent.name)) parent = parent.parent;
        if (parent) parts.add(parent.name.match(/_(Body|Head|Legs|Feet)/i)![1].toLowerCase());
        else expect(node.name).toMatch(/^avatar-v1-skin-underlay-/); // Explicit bone-bound body coverage.
        node.skeleton.update();
        for (let i = 0; i < node.geometry.attributes.position.count; i += 61) {
          const vertex = node.getVertexPosition(i, new T.Vector3()).applyMatrix4(node.matrixWorld);
          expect(vertex.toArray().every(Number.isFinite)).toBe(true);
          expect(vertex.length()).toBeLessThan(3); skinVertices++;
        }
      });
      expect([...parts].sort()).toEqual(['body', 'feet', 'head', 'legs']); expect(skinVertices).toBeGreaterThan(20);
      const bounds = new T.Box3().setFromObject(model);
      expect(bounds.max.y - bounds.min.y).toBeGreaterThan(1.5); expect(bounds.max.y - bounds.min.y).toBeLessThan(2.2);
      disposeModel(model);
    }
  });
  it.each(['masculine', 'feminine'] as const)('keeps %s hands on the guitar after customisation, walking and seeking backwards', frame => {
    const appearance = defaultAppearance(); appearance.body = { ...appearance.body, frame, height: 1.1, build: .85 }; appearance.head.style = 'punk'; appearance.equipment.top.itemId = 'starter.top.suit';
    const source = assemblePlayerModel(library, appearance), actor = new Musician(source, 'guitar', [0, 0, 0], 0, undefined, appearance); disposeModel(source);
    const instrument = actor.root.getObjectByName('instrument')!;
    for (const time of [0, 12, 37, 4, 20]) {
      actor.walking = time === 12; actor.update(time, .8, false);
      const hand = actor.bones.get('Hand.L')!.getWorldPosition(new T.Vector3());
      const localHand = instrument.worldToLocal(hand);
      expect(Math.abs(localHand.x)).toBeLessThan(.1); expect(localHand.y).toBeGreaterThan(.5); expect(localHand.y).toBeLessThan(.9);
      const bounds = new T.Box3().setFromObject(actor.root); expect(bounds.max.y).toBeLessThan(2.8); expect(bounds.min.y).toBeGreaterThan(-.25);
    }
    actor.walking = false; actor.update(4, .8, false); const first = actor.bones.get('Head')!.matrixWorld.toArray(); actor.update(90, .8, false); actor.update(4, .8, false); expect(actor.bones.get('Head')!.matrixWorld.toArray()).toEqual(first);
    disposeModel(actor.root);
  });
  it.each(['masculine', 'feminine'] as const)('assembles %s hats, glasses, earrings and owned tattoo visuals on the animated rig', frame => {
    const appearance = defaultAppearance();
    appearance.body.frame = frame;
    appearance.accessories = { hat: 'beanie', hatColor: '#bd3548', glasses: 'round', glassesColor: '#d8ad49', earrings: 'hoops', earringColor: '#d8ad49' };
    const tattoos = [{
      id: 'tattoo-visual-1', profile_id: 'profile-1', body_slot: 'left_upper_arm' as const,
      ink_color: '#18202b', quality_score: 88, is_infected: false, category: 'musical' as const,
    }];
    const restored = roundTrip(JSON.parse(JSON.stringify(appearance)));
    expect(restored.accessories).toEqual({ ...appearance.accessories, leftEarring: 'hoops', rightEarring: 'hoops' });
    expect(roundTrip(JSON.parse(JSON.stringify(restored)))).toEqual(restored);
    const model = assemblePlayerModel(library, appearance, tattoos);
    expect(model.getObjectByName('avatar-hat-beanie')).toBeTruthy();
    expect(model.getObjectByName('avatar-glasses-round')).toBeTruthy();
    for (const side of ['left', 'right']) expect(model.getObjectByName(`avatar-earring-${side}-hoops`)).toBeTruthy();
    expect(model.getObjectByName('avatar-tattoo-tattoo-visual-1')).toBeTruthy();
    const actor = new Musician(model, 'vocals', [0, 0, 0], 0, undefined, appearance);
    actor.update(8, .75, false);
    expect(actor.root.getObjectByName('avatar-hat-beanie')).toBeTruthy();
    expect(actor.root.getObjectByName('avatar-glasses-round')).toBeTruthy();
    for (const side of ['left', 'right']) expect(actor.root.getObjectByName(`avatar-earring-${side}-hoops`)).toBeTruthy();
    expect(actor.root.getObjectByName('avatar-tattoo-tattoo-visual-1')).toBeTruthy();
    disposeModel(model); disposeModel(actor.root);
  });
  it.each(['masculine', 'feminine'] as const)('renders detailed %s face choices on the same animated Head rig', frame => {
    const appearance = defaultAppearance();
    appearance.body.frame = frame;
    appearance.head.faceShape = 'angular';
    appearance.head.eyeColor = '#4f755a';
    appearance.head.eyebrowStyle = 'arched';
    appearance.head.eyebrowColor = '#854b32';
    appearance.head.skinDetail = 'freckles';
    const model = assemblePlayerModel(library, appearance);
    const head = model.getObjectByName('Head') as T.Bone;
    expect(head?.userData.avatarFaceShape).toBe('angular');
    expect(model.getObjectByName('avatar-face-details')).toBeTruthy();
    expect(model.getObjectByName('avatar-eyebrow-left')).toBeTruthy();
    expect(model.getObjectByName('avatar-eyebrow-right')).toBeTruthy();
    expect(model.getObjectByName('avatar-freckle-0')).toBeTruthy();
    const actor = new Musician(model, 'vocals', [0, 0, 0], 0, undefined, appearance);
    actor.update(7, .75, false);
    expect(actor.root.getObjectByName('avatar-face-details')).toBeTruthy();
    expect(actor.root.getObjectByName('avatar-eyebrow-left')).toBeTruthy();
    expect(actor.root.getObjectByName('avatar-freckle-0')).toBeTruthy();
    disposeModel(model); disposeModel(actor.root);
  });
  it.each(['masculine', 'feminine'] as const)('renders %s stomach, thigh and calf catalogue tattoos', frame => {
    const appearance = defaultAppearance(); appearance.body.frame = frame;
    const tattoos = [
      { id: 'stomach', profile_id: 'profile-1', body_slot: 'stomach' as const, ink_color: '#101010', quality_score: 95, is_infected: false, category: 'blackwork' as const },
      { id: 'thigh', profile_id: 'profile-1', body_slot: 'right_thigh' as const, ink_color: '#111111', quality_score: 83, is_infected: false, category: 'realism' as const },
      { id: 'calf', profile_id: 'profile-1', body_slot: 'left_calf' as const, ink_color: '#222222', quality_score: 78, is_infected: false, category: 'fine_line' as const },
    ];
    const model = assemblePlayerModel(library, appearance, tattoos);
    for (const tattoo of tattoos) expect(model.getObjectByName(`avatar-tattoo-${tattoo.id}`)).toBeTruthy();
    const actor = new Musician(model, 'vocals', [0, 0, 0], 0, undefined, appearance);
    actor.update(5, .6, false);
    for (const tattoo of tattoos) expect(actor.root.getObjectByName(`avatar-tattoo-${tattoo.id}`)).toBeTruthy();
    disposeModel(model); disposeModel(actor.root);
  });

  it.each(['masculine', 'feminine'] as const)('renders the %s topless option from the real skinned body instead of a transparent fake shirt', frame => {
    const appearance = defaultAppearance('topless');
    appearance.body.frame = frame;
    appearance.equipment.top.itemId = 'starter.top.topless';
    const model = assemblePlayerModel(library, appearance);
    let visibleSkin = 0;
    let hiddenGarment = 0;
    model.traverse(node => {
      if (!(node instanceof T.Mesh) || !/Body/i.test(node.name + node.parent?.name)) return;
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
        if (/skin/i.test(material.name) && material.visible !== false) visibleSkin += 1;
        if (!/skin/i.test(material.name) && material.visible === false) hiddenGarment += 1;
      }
    });
    expect(visibleSkin).toBeGreaterThan(0);
    expect(hiddenGarment).toBeGreaterThan(0);
    expect(model.getObjectByName('avatar-v1-skin-underlay-torso')).toBeTruthy();
    for (const side of ['l', 'r']) {
      expect(model.getObjectByName(`avatar-v1-skin-underlay-upper-arm-${side}`)).toBeTruthy();
      expect(model.getObjectByName(`avatar-v1-skin-underlay-lower-arm-${side}`)).toBeTruthy();
      expect(model.getObjectByName(`avatar-v1-skin-underlay-elbow-${side}`)).toBeTruthy();
    }
    expect(model.userData.rockmundoAvatarPresentation).toBe('stage');
    disposeModel(model);
  });

  it.each(['masculine', 'feminine'] as const)('renders the %s Tattoo Parlour model unclothed without changing the saved outfit', frame => {
    const appearance = defaultAppearance('tattoo-unclothed');
    appearance.body.frame = frame;
    appearance.equipment.top.itemId = 'starter.top.suit';
    appearance.equipment.bottom.itemId = 'starter.bottom.punk';
    const tattoos = [{
      id: 'tattoo-visible', profile_id: 'profile-1', body_slot: 'chest' as const,
      ink_color: '#111111', quality_score: 90, is_infected: false, category: 'blackwork' as const,
    }];
    const model = assemblePlayerModel(library, appearance, tattoos, [], 'balanced', 'tattoo');
    let hiddenClothingMaterials = 0;
    let visibleSkinMaterials = 0;
    model.traverse(node => {
      if (!(node instanceof T.Mesh) || /Head/i.test(node.name + node.parent?.name)) return;
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
        if (/skin/i.test(material.name) && material.visible !== false) visibleSkinMaterials += 1;
        if (!/skin/i.test(material.name) && material.visible === false) hiddenClothingMaterials += 1;
      }
    });
    expect(hiddenClothingMaterials).toBeGreaterThan(0);
    expect(visibleSkinMaterials).toBeGreaterThan(0);
    expect(model.getObjectByName('avatar-v1-skin-underlay-torso')).toBeTruthy();
    expect(model.getObjectByName('avatar-v1-skin-underlay-upper-leg-l')).toBeTruthy();
    expect(model.getObjectByName('avatar-tattoo-tattoo-visible')).toBeTruthy();
    expect(model.userData.rockmundoAvatarPresentation).toBe('tattoo');
    expect(appearance.equipment.top.itemId).toBe('starter.top.suit');
    expect(appearance.equipment.bottom.itemId).toBe('starter.bottom.punk');
    disposeModel(model);
  });

  it.each(['masculine', 'feminine'] as const)('uses stable donor-skinned V1 clothing on the %s live avatar', frame => {
    for (const [slot, itemIds] of [
      ['top', ['starter.top.casual','starter.top.v-neck','starter.top.long-sleeve','starter.top.hoodie','starter.top.denim-jacket']],
      ['bottom', ['starter.bottom.denim-shorts','starter.bottom.boxer-briefs','starter.bottom.chinos','starter.bottom.wide-leg']],
    ] as const) {
      for (const itemId of itemIds) {
        const appearance = defaultAppearance(itemId);
        appearance.body.frame = frame;
        appearance.equipment[slot].itemId = itemId;
        const model = assemblePlayerModel(library, appearance);
        let proceduralPieces = 0;
        let visibleDonorMaterials = 0;
        model.traverse(node => {
          if (!(node instanceof T.Mesh)) return;
          if (node.name.startsWith('Starter_Body_') || node.name.startsWith('Starter_Legs_')) proceduralPieces += 1;
          const partName = `${node.name} ${node.parent?.name ?? ''}`;
          if (!new RegExp(slot === 'top' ? 'Body' : 'Legs', 'i').test(partName)) return;
          for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
            if (!/skin/i.test(material.name) && material.visible !== false) visibleDonorMaterials += 1;
          }
        });
        expect(proceduralPieces).toBe(0);
        expect(visibleDonorMaterials).toBeGreaterThan(0);
        disposeModel(model);
      }
    }
  });

  it.each(['masculine', 'feminine'] as const)('polishes the %s Rockmundo tee on the existing skinned donor mesh', frame => {
    const appearance = defaultAppearance('crew-tee-donor-polish');
    appearance.body.frame = frame;
    appearance.equipment.top.itemId = 'starter.top.casual';
    const model = assemblePlayerModel(library, appearance);
    const polished: T.SkinnedMesh[] = [];
    model.traverse(node => {
      if (node instanceof T.SkinnedMesh && node.userData.avatarV1CrewTeePolished) polished.push(node);
      expect(node.name.startsWith('Starter_Body_')).toBe(false);
    });
    expect(polished.length).toBeGreaterThan(0);
    expect(polished.some(mesh => Number(mesh.userData.avatarV1CrewTeeVertexCount) > 20)).toBe(true);
    expect(polished.some(mesh => Number(mesh.userData.avatarV1CrewTeeSleeveVertexCount) > 0)).toBe(true);
    for (const mesh of polished) {
      expect(mesh.skeleton.bones.length).toBeGreaterThan(10);
      expect(mesh.geometry.getAttribute('skinWeight')).toBeTruthy();
      expect(mesh.geometry.getAttribute('skinIndex')).toBeTruthy();
    }
    disposeModel(model);
  });

  it.each(['masculine', 'feminine'] as const)('polishes the %s stable skinned tee family without enabling procedural clothing', frame => {
    for (const itemId of [
      'starter.top.casual',
      'starter.top.stripe',
      'starter.top.plain-black',
      'starter.top.plain-white',
      'starter.top.vintage-charcoal',
      'starter.top.v-neck',
    ] as const) {
      const appearance = defaultAppearance(itemId);
      appearance.body.frame = frame;
      appearance.equipment.top.itemId = itemId;
      const model = assemblePlayerModel(library, appearance);
      const polished: T.SkinnedMesh[] = [];
      model.traverse(node => {
        if (node instanceof T.SkinnedMesh && node.userData.avatarV1CrewTeeVariant === itemId) polished.push(node);
        expect(node.name.startsWith('Starter_Body_')).toBe(false);
      });
      expect(polished.length).toBeGreaterThan(0);
      for (const mesh of polished) {
        expect(mesh.geometry.getAttribute('skinWeight')).toBeTruthy();
        expect(mesh.geometry.getAttribute('skinIndex')).toBeTruthy();
      }
      if (itemId === 'starter.top.vintage-charcoal') expect(equipmentStyle(appearance, 'top')).toBe('casual');
      if (itemId === 'starter.top.v-neck') expect(model.getObjectByName('avatar-v1-v-neck-trim')).toBeTruthy();
      disposeModel(model);
    }
  });

  it.each(['masculine', 'feminine'] as const)('renders the %s T-shirt family with real short sleeves and exposed skinned arms', frame => {
    for (const itemId of [
      'starter.top.casual',
      'starter.top.stripe',
      'starter.top.plain-black',
      'starter.top.plain-white',
      'starter.top.vintage-charcoal',
      'starter.top.v-neck',
    ] as const) {
      const appearance = defaultAppearance(itemId);
      appearance.body.frame = frame;
      appearance.equipment.top.itemId = itemId;
      const model = assemblePlayerModel(library, appearance);
      expectGarmentArmCoverage(model, /lowerarm|forearm/i, .15);
      for (const side of ['l', 'r']) for (const segment of ['upper-arm', 'lower-arm', 'elbow']) {
        const skin = model.getObjectByName(`avatar-v1-skin-underlay-${segment}-${side}`) as T.SkinnedMesh;
        expect(skin?.isSkinnedMesh).toBe(true);
        expect(skin.geometry.getAttribute('position').count).toBeGreaterThan(0);
      }
      expect(model.getObjectByName('avatar-v1-fitted-long-sleeves')).toBeFalsy();
      expect(model.getObjectByName('avatar-v1-hoodie-hood')).toBeFalsy();
      expect(model.getObjectByName('avatar-v1-zip-hoodie-hood')).toBeFalsy();
      disposeModel(model);
    }
  });

  it.each(['masculine', 'feminine'] as const)('never crops the %s full-length trouser and jeans catalogue', frame => {
    for (const itemId of [
      'starter.bottom.casual',
      'starter.bottom.punk',
      'starter.bottom.suit',
      'starter.bottom.denim',
      'starter.bottom.blue-jeans',
      'starter.bottom.black-jeans',
      'starter.bottom.dark-slim-jeans',
      'starter.bottom.plaid',
      'starter.bottom.pinstripe',
      'starter.bottom.chinos',
    ] as const) {
      const appearance = defaultAppearance(itemId);
      appearance.body.frame = frame;
      appearance.equipment.bottom.itemId = itemId;
      const model = assemblePlayerModel(library, appearance);
      let cropped = 0;
      model.traverse(node => {
        if (node instanceof T.SkinnedMesh && node.userData.avatarV1CroppedBottom) cropped += 1;
      });
      expect(cropped).toBe(0);
      if (itemId === 'starter.bottom.punk') expect(equipmentStyle(appearance, 'bottom')).toBe(frame === 'masculine' ? 'suit' : 'casual');
      disposeModel(model);
    }
  });

  it.each(['masculine', 'feminine'] as const)('crops %s shorts and underwear from the stable skinned donor geometry', frame => {
    for (const itemId of [
      'starter.bottom.denim-shorts',
      'starter.bottom.boxer-briefs',
      'starter.bottom.briefs',
    ] as const) {
      const appearance = defaultAppearance(itemId);
      appearance.body.frame = frame;
      appearance.equipment.bottom.itemId = itemId;
      const model = assemblePlayerModel(library, appearance);
      const cropped: T.SkinnedMesh[] = [];
      model.traverse(node => {
        if (node instanceof T.SkinnedMesh && node.userData.avatarV1CroppedBottomVariant === itemId) cropped.push(node);
        expect(node.name.startsWith('Starter_Legs_')).toBe(false);
      });
      expect(cropped.length).toBeGreaterThan(0);
      expect(cropped.every(mesh => Number(mesh.userData.avatarV1CroppedBottomIndexCount) > 0)).toBe(true);
      for (const mesh of cropped) {
        expect(mesh.geometry.getAttribute('skinWeight')).toBeTruthy();
        expect(mesh.geometry.getAttribute('skinIndex')).toBeTruthy();
      }
      disposeModel(model);
    }
  });

  it.each(['masculine', 'feminine'] as const)('shapes %s full-length trousers without replacing the donor rig', frame => {
    for (const itemId of ['starter.bottom.chinos', 'starter.bottom.black-jeans', 'starter.bottom.dark-slim-jeans'] as const) {
      const appearance = defaultAppearance(itemId);
      appearance.body.frame = frame;
      appearance.equipment.bottom.itemId = itemId;
      const model = assemblePlayerModel(library, appearance);
      const shaped: T.SkinnedMesh[] = [];
      model.traverse(node => {
        if (node instanceof T.SkinnedMesh && node.userData.avatarV1TrouserVariant === itemId) shaped.push(node);
        expect(node.name.startsWith('Starter_Legs_')).toBe(false);
      });
      expect(shaped.length).toBeGreaterThan(0);
      disposeModel(model);
    }
  });

  it.each(['masculine', 'feminine'] as const)('builds the %s long-sleeve from fitted skinned arm geometry', frame => {
    const appearance = defaultAppearance('long-sleeve-fitted');
    appearance.body.frame = frame;
    appearance.equipment.top.itemId = 'starter.top.long-sleeve';
    const model = assemblePlayerModel(library, appearance);
    const sleeves = model.getObjectByName('avatar-v1-fitted-long-sleeves') as T.SkinnedMesh | undefined;
    expect(sleeves).toBeTruthy();
    expect(sleeves?.userData.avatarV1FittedSleeves).toBe(true);
    expect(Number(sleeves?.userData.avatarV1FittedSleeveTriangleCount)).toBeGreaterThan(4);
    expect(sleeves?.geometry.getAttribute('skinWeight')).toBeTruthy();
    expect(sleeves?.geometry.getAttribute('skinIndex')).toBeTruthy();
    expect(starterItemsForWardrobe('top').some(item => item.id === 'starter.top.long-sleeve')).toBe(true);
    disposeModel(model);
  });

  it.each(['masculine', 'feminine'] as const)('keeps the %s tank sleeveless whether the donor needs trimming or is already sleeveless', frame => {
    const appearance = defaultAppearance('tank-fitted');
    appearance.body.frame = frame;
    appearance.equipment.top.itemId = 'starter.top.tank';
    const model = assemblePlayerModel(library, appearance);
    // The punk donor includes wrist cuffs; assert the upper arm is sleeveless.
    expectGarmentArmCoverage(model, /upperarm/i, .43);
    expect(model.getObjectByName('avatar-v1-fitted-long-sleeves')).toBeFalsy();
    expect(starterItemsForWardrobe('top').some(item => item.id === 'starter.top.tank')).toBe(true);
    disposeModel(model);
  });

  it.each(['masculine', 'feminine'] as const)('keeps the %s fitted long-sleeve and tank stable through gig animation', frame => {
    for (const itemId of ['starter.top.long-sleeve', 'starter.top.tank'] as const) {
      const appearance = defaultAppearance(itemId);
      appearance.body.frame = frame;
      appearance.equipment.top.itemId = itemId;
      const source = assemblePlayerModel(library, appearance);
      const actor = new Musician(source, 'guitar', [0, 0, 0], 0, undefined, appearance);
      disposeModel(source);
      for (const time of [0, 2.5, 8, 18]) {
        actor.update(time, .8, false);
        const bounds = new T.Box3().setFromObject(actor.root);
        expect(bounds.max.y).toBeLessThan(2.8);
        expect(bounds.min.y).toBeGreaterThan(-.25);
        expect(bounds.max.x - bounds.min.x).toBeLessThan(2.4);
      }
      expect(actor.root.getObjectByName('Starter_Body_garment-piece')).toBeFalsy();
      disposeModel(actor.root);
    }
  });

  it.each(['masculine', 'feminine'] as const)('preserves fitted upper-body skinning on the %s rig', frame => {
    for (const itemId of ['starter.top.vintage-charcoal', 'starter.top.v-neck', 'starter.top.hoodie', 'starter.top.zip-hoodie']) {
      const appearance = defaultAppearance('upper-body-fit');
      appearance.body.frame = frame;
      appearance.equipment.top.itemId = itemId;
      const model = assemblePlayerModel(library, appearance);
      let fitted = 0;
      model.traverse(node => {
        if (!(node instanceof T.SkinnedMesh) || !(node.userData.avatarV1CrewTeePolished || node.userData.avatarV1OuterwearPolished)) return;
        fitted++;
        const geometry = node.geometry;
        expect(Array.from(geometry.getAttribute('position').array).every(Number.isFinite)).toBe(true);
        expect(geometry.getAttribute('position').count).toBe(geometry.getAttribute('skinWeight').count);
      });
      expect(fitted).toBeGreaterThan(0);
      disposeModel(model);
    }
  });

  it.each(['masculine', 'feminine'] as const)('renders the %s pullover hoodie as a fitted skinned garment', frame => {
    const appearance = defaultAppearance('hoodie-fitted');
    appearance.body.frame = frame;
    appearance.equipment.top.itemId = 'starter.top.hoodie';
    const model = assemblePlayerModel(library, appearance);
    const sleeves = model.getObjectByName('avatar-v1-fitted-hoodie-sleeves') as T.SkinnedMesh | undefined;
    expect(sleeves).toBeTruthy();
    expect(sleeves?.userData.avatarV1FittedSleeveVariant).toBe('starter.top.hoodie');
    expect(Number(sleeves?.userData.avatarV1FittedSleeveTriangleCount)).toBeGreaterThan(4);
    expect(model.getObjectByName('avatar-v1-hoodie-hood')).toBeTruthy();
    expect(model.getObjectByName('avatar-v1-hoodie-kangaroo-pocket')).toBeTruthy();
    expect(model.getObjectByName('Starter_Body_garment-hoodie-kangaroo-pocket')).toBeFalsy();
    expect(starterItemsForWardrobe('top').some(item => item.id === 'starter.top.hoodie')).toBe(true);
    disposeModel(model);
  });

  it.each(['masculine', 'feminine'] as const)('keeps the %s fitted hoodie bounded during gig animation', frame => {
    const appearance = defaultAppearance('hoodie-animation');
    appearance.body.frame = frame;
    appearance.equipment.top.itemId = 'starter.top.hoodie';
    const source = assemblePlayerModel(library, appearance);
    const actor = new Musician(source, 'guitar', [0, 0, 0], 0, undefined, appearance);
    disposeModel(source);
    for (const time of [0, 3, 11, 24]) {
      actor.update(time, .8, false);
      const bounds = new T.Box3().setFromObject(actor.root);
      expect(bounds.max.y).toBeLessThan(2.85);
      expect(bounds.min.y).toBeGreaterThan(-.25);
      expect(bounds.max.x - bounds.min.x).toBeLessThan(2.45);
    }
    expect(actor.root.getObjectByName('avatar-v1-hoodie-hood')).toBeTruthy();
    disposeModel(actor.root);
  });

  it.each(['masculine', 'feminine'] as const)('renders the %s zip hoodie from fitted skinned V1 geometry', frame => {
    const appearance = defaultAppearance('zip-hoodie-fitted');
    appearance.body.frame = frame;
    appearance.equipment.top.itemId = 'starter.top.zip-hoodie';
    const model = assemblePlayerModel(library, appearance);
    const sleeves = model.getObjectByName('avatar-v1-fitted-zip-hoodie-sleeves') as T.SkinnedMesh | undefined;
    expect(sleeves).toBeTruthy();
    expect(sleeves?.userData.avatarV1FittedSleeveVariant).toBe('starter.top.zip-hoodie');
    expect(Number(sleeves?.userData.avatarV1FittedSleeveTriangleCount)).toBeGreaterThan(4);
    expect(model.getObjectByName('avatar-v1-zip-hoodie-hood')).toBeTruthy();
    expect(model.getObjectByName('avatar-v1-zip-hoodie-zip')).toBeTruthy();
    const zipper = model.getObjectByName('avatar-v1-zip-hoodie-zip') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
    const texture = zipper.material.map as T.DataTexture;
    expect(texture.name).toBe('avatar-v1-zipper-teeth-and-pull');
    expect(texture.image.width).toBe(32);
    expect(texture.image.height).toBe(256);
    expect(new Set(Array.from(texture.image.data as Uint8Array)).size).toBeGreaterThan(5);
    expect(zipper.userData.surfaceBound).toBe(true);
    expect(model.getObjectByName('avatar-v1-zip-hoodie-pocket-left')).toBeTruthy();
    expect(model.getObjectByName('avatar-v1-zip-hoodie-pocket-right')).toBeTruthy();
    expect(model.getObjectByName('Starter_Body_garment-piece')).toBeFalsy();
    expect(starterItemsForWardrobe('top').some(item => item.id === 'starter.top.zip-hoodie')).toBe(true);
    disposeModel(model);
  });

  it.each(['masculine', 'feminine'] as const)('keeps the %s fitted zip hoodie bounded during gig animation', frame => {
    const appearance = defaultAppearance('zip-hoodie-animation');
    appearance.body.frame = frame;
    appearance.equipment.top.itemId = 'starter.top.zip-hoodie';
    const source = assemblePlayerModel(library, appearance);
    const actor = new Musician(source, 'guitar', [0, 0, 0], 0, undefined, appearance);
    disposeModel(source);
    for (const time of [0, 4, 13, 25]) {
      actor.update(time, .8, false);
      const bounds = new T.Box3().setFromObject(actor.root);
      expect(bounds.max.y).toBeLessThan(2.85);
      expect(bounds.min.y).toBeGreaterThan(-.25);
      expect(bounds.max.x - bounds.min.x).toBeLessThan(2.45);
    }
    expect(actor.root.getObjectByName('avatar-v1-zip-hoodie-hood')).toBeTruthy();
    disposeModel(actor.root);
  });

  it.each(['masculine', 'feminine'] as const)('keeps the %s Rockmundo chest print nearly flush to the garment surface', frame => {
    const appearance = defaultAppearance('logo-surface');
    appearance.body.frame = frame;
    appearance.equipment.top.itemId = 'starter.top.casual';
    const model = assemblePlayerModel(library, appearance);
    const logo = model.getObjectByName('avatar-rockmundo-logo');
    expect(logo).toBeTruthy();
    expect(Number(logo?.userData.surfaceOffset)).toBeLessThanOrEqual(.0005);
    expect(logo?.userData.surfaceBound).toBe(true);
    disposeModel(model);
  });

  it.each(['masculine', 'feminine'] as const)('shortens the %s V1 finger chains without removing their animation bones', frame => {
    const appearance = defaultAppearance('hand-proportions');
    appearance.body.frame = frame;
    const model = assemblePlayerModel(library, appearance);
    for (const side of ['L', 'R'] as const) {
      const expected = { Thumb: .94, Index: .955, Middle: .95, Ring: .925, Pinky: .89 } as const;
      for (const [digit, scale] of Object.entries(expected)) {
        const bone = model.getObjectByName(`${digit}1.${side}`) as T.Bone | undefined;
        if (!bone) continue;
        expect(bone.scale.x).toBeCloseTo(scale, 3);
        expect(bone.scale.y).toBeCloseTo(scale, 3);
        expect(bone.scale.z).toBeCloseTo(scale, 3);
        expect(bone.userData.avatarV1FingerScale).toBeCloseTo(scale, 3);
      }
    }
    disposeModel(model);
  });

  it.each(['masculine', 'feminine'] as const)('scales all ten %s digit roots without changing their authored rest rotations', frame => {
    const appearance = defaultAppearance(); appearance.body.frame = frame;
    const model = assemblePlayerModel(library, appearance);
    const donor = library.get(modelFile(frame, 'casual'))!;
    let adjusted = 0;
    model.traverse(node => {
      if (!(node instanceof T.Bone) || !node.userData.avatarV1FingerScale) return;
      const original = donor.getObjectByName(node.name)!;
      expect(node.quaternion.toArray()).toEqual(original.quaternion.toArray());
      expect(node.scale.x).toBeCloseTo(original.scale.x * node.userData.avatarV1FingerScale);
      adjusted++;
    });
    expect(adjusted).toBe(10);
    disposeModel(model);
  });

  it('dyes the feminine casual shirt and keeps skin and eyes independent', () => {
    const appearance = defaultAppearance(); appearance.body.frame = 'feminine'; appearance.equipment.top = { itemId: 'starter.top.casual', color: '#00ff00' }; appearance.body.skin = '#8d5524';
    const model = assemblePlayerModel(library, appearance); const found = new Map<string, string>();
    model.traverse(node => { if (node instanceof T.Mesh && /Body/.test(node.name + node.parent?.name)) for (const material of Array.isArray(node.material) ? node.material : [node.material]) found.set(material.name, (material as T.MeshStandardMaterial).color.getHexString()); });
    expect(found.get('White')).toBe('00ff00'); expect(found.get('Skin')).toBe('8d5524'); disposeModel(model);
  });
  it.each(['masculine', 'feminine'] as const)('moves the visible %s clothing with the IK bones, not an unbound duplicate rig', frame => {
    const appearance = defaultAppearance(); appearance.body.frame = frame; appearance.equipment.top.itemId = 'starter.top.suit';
    const source = assemblePlayerModel(library, appearance), actor = new Musician(source, 'drums', [0, 0, 0], 0, undefined, appearance); disposeModel(source);
    const meshes: T.SkinnedMesh[] = []; actor.model.traverse(node => { if (node instanceof T.SkinnedMesh) meshes.push(node); });
    for (const mesh of meshes) for (const bone of mesh.skeleton.bones) {
      const key = bone.name.replace(/([a-z0-9])([LR])$/, '$1.$2').replace(/_/g, '.').replace(/^Wrist\./, 'Hand.');
      expect(actor.bones.get(key)).toBe(bone);
    }
    const body = meshes.find(mesh => /Body/.test(mesh.name + mesh.parent?.name))!;
    const points = () => { body.skeleton.update(); return Array.from({ length: body.geometry.attributes.position.count }, (_, i) => body.getVertexPosition(i, new T.Vector3()).applyMatrix4(body.matrixWorld)); };
    actor.update(.1, 1, false); const before = points(); actor.update(.32, 1, false); const after = points();
    expect(Math.max(...before.map((point, i) => point.distanceTo(after[i])))).toBeGreaterThan(.02);
    disposeModel(actor.root);
  });
});
describe('feminine breast size', () => {
  it('defaults old appearances to a neutral breast size and validates the supported range', () => {
    const old = defaultAppearance('legacy-breast-size');
    delete old.body.breastSize;
    const resolved = resolveAppearance(JSON.parse(JSON.stringify(old)), 'legacy-breast-size');
    expect(resolved.body.breastSize).toBe(1);
    const small = defaultAppearance('small-breast-size'); small.body.frame = 'feminine'; small.body.breastSize = .7;
    const large = defaultAppearance('large-breast-size'); large.body.frame = 'feminine'; large.body.breastSize = 1.85;
    expect(appearanceSchema.safeParse(small).success).toBe(true);
    expect(appearanceSchema.safeParse(large).success).toBe(true);
    large.body.breastSize = 1.86;
    expect(appearanceSchema.safeParse(large).success).toBe(false);
  });

  it('changes feminine chest geometry while leaving masculine geometry neutral', () => {
    const feminine = defaultAppearance('breast-geometry');
    feminine.body.frame = 'feminine';
    feminine.body.breastSize = 1.3;
    const femaleModel = assemblePlayerModel(library, feminine);
    const affected: T.SkinnedMesh[] = [];
    femaleModel.traverse(node => {
      if (node instanceof T.SkinnedMesh && Number(node.userData.avatarV1BreastSizeAffectedVertices) > 0) affected.push(node);
    });
    expect(affected.length).toBeGreaterThan(0);
    expect(affected.some(mesh => mesh.userData.avatarV1BreastSize === 1.3)).toBe(true);
    disposeModel(femaleModel);

    const masculine = defaultAppearance('breast-geometry-m');
    masculine.body.frame = 'masculine';
    masculine.body.breastSize = 1.3;
    const maleModel = assemblePlayerModel(library, masculine);
    let maleAffected = 0;
    maleModel.traverse(node => { if (node.userData.avatarV1BreastSizeAffectedVertices) maleAffected += 1; });
    expect(maleAffected).toBe(0);
    disposeModel(maleModel);
  });

  it.each([
    'starter.top.casual',
    'starter.top.v-neck',
    'starter.top.long-sleeve',
    'starter.top.hoodie',
    'starter.top.zip-hoodie',
    'starter.top.suit',
  ] as const)('keeps feminine breast sizing fitted under %s', itemId => {
    const appearance = defaultAppearance(`breast-fit-${itemId}`);
    appearance.body.frame = 'feminine';
    appearance.body.breastSize = 1.3;
    appearance.equipment.top.itemId = itemId;
    const model = assemblePlayerModel(library, appearance);
    const bodyMeshes: T.SkinnedMesh[] = [];
    model.traverse(node => {
      if (!(node instanceof T.SkinnedMesh)) return;
      let parent: T.Object3D | null = node;
      while (parent && !/_Body(?:_|$)/i.test(parent.name)) parent = parent.parent;
      if (parent) bodyMeshes.push(node);
    });
    expect(bodyMeshes.length).toBeGreaterThan(0);
    expect(bodyMeshes.some(mesh => Number(mesh.userData.avatarV1BreastSizeAffectedVertices) > 0)).toBe(true);
    const bounds = new T.Box3().setFromObject(model);
    expect(bounds.max.z - bounds.min.z).toBeLessThan(1.2);
    disposeModel(model);
  });

  it('makes larger feminine breast sizes visibly deeper than smaller sizes', () => {
    const chestFront = (size: number) => {
      const appearance = defaultAppearance(`breast-visible-${size}`);
      appearance.body.frame = 'feminine';
      appearance.body.breastSize = size;
      appearance.equipment.top.itemId = 'starter.top.casual';
      const model = assemblePlayerModel(library, appearance);
      model.updateMatrixWorld(true);
      let front = -Infinity;
      model.traverse(node => {
        if (!(node instanceof T.Mesh)) return;
        if (node.userData.avatarV1BustVolume) {
          front = Math.max(front, new T.Box3().setFromObject(node).max.z);
          return;
        }
        if (!(node instanceof T.SkinnedMesh) || !Number(node.userData.avatarV1BreastSizeAffectedVertices)) return;
        const position = node.geometry.getAttribute('position');
        const point = new T.Vector3();
        node.skeleton.update();
        for (let vertex = 0; vertex < position.count; vertex++) {
          if (boneWeight(node, vertex, /spine2|spine[_.]002|chest/i) < .5) continue;
          node.getVertexPosition(vertex, point).applyMatrix4(node.matrixWorld);
          front = Math.max(front, point.z);
        }
      });
      disposeModel(model);
      return front;
    };

    const smallFront = chestFront(.7);
    const largeFront = chestFront(1.85);
    expect(Number.isFinite(smallFront)).toBe(true);
    expect(Number.isFinite(largeFront)).toBe(true);
    expect(largeFront - smallFront).toBeGreaterThan(.015);
  });

  it('keeps rounded skin volumes for the bare feminine torso', () => {
    const dimensions = (size: number) => {
      const appearance = defaultAppearance(`bust-volume-${size}`);
      appearance.body.frame = 'feminine';
      appearance.body.breastSize = size;
      appearance.equipment.top.itemId = 'starter.top.topless';
      const model = assemblePlayerModel(library, appearance);
      const left = model.getObjectByName('avatar-v1-feminine-bust-left') as T.Mesh | undefined;
      const right = model.getObjectByName('avatar-v1-feminine-bust-right') as T.Mesh | undefined;
      expect(left).toBeTruthy();
      expect(right).toBeTruthy();
      expect(left?.userData.avatarV1BustVolume).toBe(true);
      const bounds = new T.Box3().setFromObject(left!);
      const sizeVector = bounds.getSize(new T.Vector3());
      disposeModel(model);
      return sizeVector;
    };

    const small = dimensions(.7);
    const large = dimensions(1.85);
    expect(large.x).toBeGreaterThan(small.x * 1.35);
    expect(large.y).toBeGreaterThan(small.y * 1.35);
    expect(large.z).toBeGreaterThan(small.z * 2);
  });

  it.each(['stripe', 'plaid', 'v-neck', 'hoodie'])('keeps %s fabric on the skinned chest without plain overlays', top => {
    for (const size of [.7, 1, 1.85]) {
      const appearance = defaultAppearance(`clothed-chest-${top}-${size}`);
      appearance.body.frame = 'feminine';
      appearance.body.breastSize = size;
      appearance.equipment.top.itemId = `starter.top.${top}`;
      const model = assemblePlayerModel(library, appearance);
      expect(model.getObjectByName('avatar-v1-feminine-bust-left')).toBeUndefined();
      expect(model.getObjectByName('avatar-v1-feminine-bust-right')).toBeUndefined();
      disposeModel(model);
    }
  });

  it('keeps the Rockmundo chest print surface-bound across feminine breast sizes', () => {
    for (const size of [.7, 1, 1.85]) {
      const appearance = defaultAppearance(`breast-logo-${size}`);
      appearance.body.frame = 'feminine';
      appearance.body.breastSize = size;
      appearance.equipment.top.itemId = 'starter.top.casual';
      const model = assemblePlayerModel(library, appearance);
      const logo = model.getObjectByName('avatar-rockmundo-logo');
      expect(logo).toBeTruthy();
      expect(logo?.userData.surfaceBound).toBe(true);
      expect(Number(logo?.userData.surfaceOffset)).toBeLessThanOrEqual(.0005);
      disposeModel(model);
    }
  });

  it.each([.72, 1, 1.75])('keeps feminine breast size %s stable through gig animation', size => {
    const appearance = defaultAppearance(`breast-animation-${size}`);
    appearance.body.frame = 'feminine';
    appearance.body.breastSize = size;
    const source = assemblePlayerModel(library, appearance);
    const actor = new Musician(source, 'guitar', [0, 0, 0], 0, undefined, appearance);
    disposeModel(source);
    for (const time of [0, 3, 9, 18]) {
      actor.update(time, .8, false);
      const bounds = new T.Box3().setFromObject(actor.root);
      expect(bounds.max.y).toBeLessThan(2.85);
      expect(bounds.min.y).toBeGreaterThan(-.25);
      expect(bounds.max.x - bounds.min.x).toBeLessThan(2.5);
    }
    disposeModel(actor.root);
  });
});

describe('appearance boundaries', () => {
  it('upgrades saved appearances without a muscle field to the natural body type', () => {
    const old = defaultAppearance('legacy-muscle');
    delete old.body.muscle;
    const resolved = resolveAppearance(JSON.parse(JSON.stringify(old)), 'legacy-muscle');
    expect(resolved.body.muscle).toBe('natural');
    expect(appearanceSchema.safeParse(old).success).toBe(true);
  });
  it('rejects unknown items, URLs, non-finite dimensions, invalid colours and extra keys', () => {
    for (const edit of [
      (a: ReturnType<typeof defaultAppearance>) => { a.equipment.top.itemId = 'paid.exclusive'; },
      (a: ReturnType<typeof defaultAppearance>) => { a.equipment.top.itemId = 'https://example.com/model.glb'; },
      (a: ReturnType<typeof defaultAppearance>) => { a.body.height = Infinity; },
      (a: ReturnType<typeof defaultAppearance>) => { a.head.hair = 'red'; },
      (a: ReturnType<typeof defaultAppearance>) => { a.accessories!.hat = 'crown' as never; },
      (a: ReturnType<typeof defaultAppearance>) => { a.accessories!.glassesColor = 'transparent'; },
      (a: ReturnType<typeof defaultAppearance>) => { a.accessories!.earrings = 'chains' as never; },
      (a: ReturnType<typeof defaultAppearance>) => { a.head.faceShape = 'triangle' as never; },
      (a: ReturnType<typeof defaultAppearance>) => { a.head.eyebrowStyle = 'zigzag' as never; },
      (a: ReturnType<typeof defaultAppearance>) => { a.head.skinDetail = 'glitter' as never; },
      (a: ReturnType<typeof defaultAppearance>) => { a.head.eyeColor = 'green'; },
      (a: ReturnType<typeof defaultAppearance>) => { a.body.muscle = 'impossible' as never; },
    ]) {
      const value = defaultAppearance();
      value.equipment.bottom.color = '#123abc';
      edit(value);
      const parsed = appearanceSchema.safeParse(value);
      if (parsed.success) throw new Error('Invalid avatar accepted');
      const repaired = resolveAppearance(value, 'safe');
      expect(appearanceSchema.safeParse(repaired).success).toBe(true);
      expect(repaired.equipment.bottom).toEqual(value.equipment.bottom);
      for (const issue of parsed.error.issues) {
        expect(repaired).toHaveProperty(issue.path, issue.path.reduce<unknown>(
          (node, key) => (node as Record<PropertyKey, unknown>)[key], defaultAppearance('safe'),
        ));
      }
    }
    expect(appearanceSchema.safeParse({ ...defaultAppearance(), bonus: 100 }).success).toBe(false);
  });
});

describe('dresses, skirts and vest tops', () => {
  it.each(['masculine', 'feminine'] as const)('fits skirts and dresses to the %s performance rig', frame => {
    for (const id of ['starter.bottom.mini-skirt', 'starter.bottom.pleated-skirt', 'starter.top.sundress', 'starter.top.skater-dress']) {
      const appearance = defaultAppearance(id);
      appearance.body.frame = frame;
      const slot = id.includes('.top.') ? 'top' : 'bottom';
      appearance.equipment[slot] = { itemId: id, color: '#d376a1' };
      const before = JSON.stringify(appearance);
      const source = assemblePlayerModel(library, appearance);
      const skirt = source.getObjectByName('avatar-v1-fitted-skirt') as T.SkinnedMesh;
      expect(skirt).toBeInstanceOf(T.SkinnedMesh);
      expect((skirt.material as T.MeshStandardMaterial).color.getHexString()).toBe('d376a1');
      expect(skirt.skeleton.bones).toHaveLength(3);
      expect(JSON.stringify(appearance)).toBe(before);
      let visibleLegs = 0;
      source.traverse(node => { if (node instanceof T.Mesh) for (const material of Array.isArray(node.material) ? node.material : [node.material]) { if (material.name === 'Skin_SkirtLegs' && material.visible) visibleLegs++; } });
      expect(visibleLegs).toBeGreaterThan(0);
      const actor = new Musician(source, 'guitar', [0,0,0], 0, undefined, appearance);
      disposeModel(source);
      for (const time of [0, 2, 7]) {
        actor.update(time, .8, false);
        const bounds = new T.Box3().setFromObject(actor.root);
        expect(bounds.min.y).toBeGreaterThan(-.25);
        expect(bounds.max.y).toBeLessThan(2.85);
      }
      disposeModel(actor.root);
    }
  });

  it.each(['vest', 'striped-vest', 'sundress', 'skater-dress'])('keeps %s sleeveless and supplies visible arms', top => {
    const appearance = defaultAppearance(top);
    appearance.body.frame = 'feminine';
    appearance.equipment.top.itemId = `starter.top.${top}`;
    const model = assemblePlayerModel(library, appearance);
    expectGarmentArmCoverage(model, /upperarm/i, .26);
    expect(model.getObjectByName('avatar-v1-skin-underlay-upper-arm-l')).toBeTruthy();
    disposeModel(model);
  });
});

describe('V1 starter clothing safety gate', () => {
  it('only exposes visually verified starter clothing in the live wardrobe', () => {
    expect(starterItemsForWardrobe('top').map(item => item.id)).not.toEqual(expect.arrayContaining([
      'starter.top.denim-jacket',
      'starter.top.flannel-shirt',
    ]));
    expect(starterItemsForWardrobe('bottom').map(item => item.id)).not.toEqual(expect.arrayContaining([
      'starter.bottom.cargo-shorts',
      'starter.bottom.athletic-shorts',
      'starter.bottom.wide-leg',
    ]));
    expect(starterItemsForWardrobe('bottom').map(item => item.id)).toEqual(expect.arrayContaining([
      'starter.bottom.denim-shorts',
      'starter.bottom.boxer-briefs',
      'starter.bottom.briefs',
      'starter.bottom.chinos',
    ]));
  });

  it('keeps previously saved experimental clothing valid but renders a safe donor fallback', () => {
    for (const [savedId, fallbackId] of Object.entries(STARTER_VISUAL_FALLBACKS)) {
      const appearance = defaultAppearance(savedId);
      const slot = savedId.includes('.top.') ? 'top' : 'bottom';
      appearance.equipment[slot].itemId = savedId;
      expect(appearanceSchema.safeParse(appearance).success).toBe(true);
      expect(visualEquipmentItem(appearance, slot).id).toBe(fallbackId);
    }
  });

  it.each(['masculine', 'feminine'] as const)('never injects experimental rigid garments for saved %s avatars', frame => {
    for (const savedId of Object.keys(STARTER_VISUAL_FALLBACKS)) {
      const appearance = defaultAppearance(savedId);
      appearance.body.frame = frame;
      const slot = savedId.includes('.top.') ? 'top' : 'bottom';
      appearance.equipment[slot].itemId = savedId;
      const model = assemblePlayerModel(library, appearance);
      let procedural = 0;
      model.traverse(node => {
        if (node.name.startsWith('Starter_Body_') || node.name.startsWith('Starter_Legs_')) procedural += 1;
      });
      expect(procedural).toBe(0);
      if (slot === 'top') {
        expect(model.getObjectByName('avatar-v1-zip-hoodie-zip')).toBeFalsy();
        expect(model.getObjectByName('avatar-v1-denim-jacket-seam')).toBeFalsy();
        expect(model.getObjectByName('avatar-v1-flannel-placket')).toBeFalsy();
      }
      disposeModel(model);
    }
  });
});

describe('expanded starter wardrobe', () => {
  it.each(['masculine', 'feminine'] as const)('renders and preserves the full starter wardrobe on the %s gig rig', frame => {
    const expectedCounts = { top: 21, bottom: 19, footwear: 10 } as const;
    for (const slot of SLOTS) {
      expect(STARTER_ITEMS[slot]).toHaveLength(expectedCounts[slot]);
      expect(new Set(STARTER_ITEMS[slot].map(item => item.id)).size).toBe(STARTER_ITEMS[slot].length);
      for (const item of STARTER_ITEMS[slot]) {
        const appearance = defaultAppearance(); appearance.body.frame = frame;
        appearance.equipment[slot] = { itemId: item.id, color: '#338b8d' };
        expect(roundTrip(JSON.parse(JSON.stringify(appearance)))).toEqual(appearance);
        const assembled = assemblePlayerModel(library, appearance);
        const actor = new Musician(assembled, 'guitar', [0, 0, 0], 0, undefined, appearance);
        const shown = visualEquipmentItem(appearance, slot);
        if (shown.fabric !== 'plain') {
          const maps: T.Texture[] = [], sourceMaps: T.Texture[] = [];
          assembled.traverse(node => { if (node instanceof T.Mesh) for (const material of Array.isArray(node.material) ? node.material : [node.material]) if ((material as T.MeshStandardMaterial).map) sourceMaps.push((material as T.MeshStandardMaterial).map!); });
          actor.model.traverse(node => { if (node instanceof T.Mesh) for (const material of Array.isArray(node.material) ? node.material : [node.material]) { const mat = material as T.MeshStandardMaterial; if (mat.map?.name === `starter-fabric-${shown.fabric}-balanced`) { maps.push(mat.map); expect(mat.color.getHexString()).toBe('338b8d'); if (shown.fabric === 'patent') expect(mat.roughness).toBe(.2); } } });
          expect(maps.length).toBeGreaterThan(0);
          for (const map of maps) expect(sourceMaps).not.toContain(map);
        }
        disposeModel(assembled); actor.update(3, .8, false);
        const bounds = new T.Box3().setFromObject(actor.root); expect(bounds.max.y).toBeLessThan(2.8); expect(bounds.min.y).toBeGreaterThan(-.25);
        disposeModel(actor.root);
      }
    }
  });
});

describe('visible garment fitting regressions', () => {
  it.each(['masculine', 'feminine'] as const)('uses the merch silhouette and dye independently of the saved %s top', frame => {
    for (const [product, sleeveName, detailName] of [
      ['Premium Hoodie', 'avatar-v1-fitted-hoodie-sleeves', 'avatar-v1-hoodie-hood'],
      ['Zip Hoodie', 'avatar-v1-fitted-zip-hoodie-sleeves', 'avatar-v1-zip-hoodie-zip'],
      ['Long Sleeve Tee', 'avatar-v1-fitted-long-sleeves', null],
      ['Graphic Tee', null, null],
    ] as const) {
      for (const savedTop of ['topless', 'stripe', 'zip-hoodie', 'sundress', 'skater-dress', 'vest']) {
        const appearance = defaultAppearance();
        appearance.body = { ...appearance.body, frame, build: 1.15, breastSize: 1.35 };
        appearance.equipment.top.itemId = `starter.top.${savedTop}`;
        const before = structuredClone(appearance);
        const model = assemblePlayerModel(library, appearance, [], [], 'balanced', 'stage', {
          design_id: 'test-merch', band_id: 'band', design_name: 'Test', product_type: product, garment_color: '#ed4495',
        });
        expect(appearance).toEqual(before);
        expect(model.getObjectByName('avatar-v1-fitted-skirt')).toBeFalsy();
        if (sleeveName) {
          const sleeve = model.getObjectByName(sleeveName) as T.SkinnedMesh;
          expect(sleeve).toBeTruthy();
          expect((sleeve.material as T.MeshStandardMaterial).color.getHexString()).toBe('ed4495');
        } else {
          expect(model.getObjectByName('avatar-v1-fitted-zip-hoodie-sleeves')).toBeFalsy();
          expect(model.getObjectByName('avatar-v1-hoodie-hood')).toBeFalsy();
        }
        if (detailName) expect(model.getObjectByName(detailName)).toBeTruthy();
        expect(model.getObjectByName('avatar-v1-skin-underlay-torso')).toBeFalsy();
        disposeModel(model);
      }
    }
  });

  it.each(['masculine', 'feminine'] as const)('keeps exposed %s legs present for shorts, underwear and saved shorts fallbacks', frame => {
    for (const item of ['denim-shorts', 'cargo-shorts', 'athletic-shorts', 'boxer-briefs', 'briefs']) {
      const appearance = defaultAppearance(); appearance.body.frame = frame;
      appearance.equipment.bottom.itemId = `starter.bottom.${item}`;
      const model = assemblePlayerModel(library, appearance);
      expect(model.getObjectByName('avatar-v1-exposed-skinned-legs')).toBeTruthy();
      const cropped: T.SkinnedMesh[] = [];
      model.traverse(node => { if (node instanceof T.SkinnedMesh && node.userData.avatarV1CroppedBottom) cropped.push(node); });
      expect(cropped.length).toBeGreaterThan(0);
      expect(appearance.equipment.bottom.itemId).toBe(`starter.bottom.${item}`);
      disposeModel(model);
    }
  });
});

it.each(['masculine', 'feminine'] as const)('keeps every live %s garment finite, skinned and bounded at body-size limits', frame => {
  for (const size of ['small', 'large'] as const) for (const slot of SLOTS) for (const item of starterItemsForWardrobe(slot)) {
    const appearance = defaultAppearance();
    appearance.body = { ...appearance.body, frame, height: size === 'small' ? .9 : 1.1, build: size === 'small' ? .85 : 1.15, breastSize: size === 'small' ? .7 : 1.85 };
    appearance.equipment[slot].itemId = item.id;
    const assembled = assemblePlayerModel(library, appearance, [], [], 'crowd');
    const actor = new Musician(assembled, 'guitar', [0,0,0], 0, undefined, appearance);
    disposeModel(assembled);
    for (const time of [0, 7, 2]) {
      actor.update(time, .8, false);
      const bounds = new T.Box3().setFromObject(actor.root);
      expect(bounds.min.toArray().concat(bounds.max.toArray()).every(Number.isFinite), `${item.id} ${size}`).toBe(true);
      expect(bounds.max.y, `${item.id} ${size}`).toBeLessThan(3);
      expect(bounds.min.y, `${item.id} ${size}`).toBeGreaterThan(-.3);
    }
    actor.model.traverse(node => {
      if (!(node instanceof T.SkinnedMesh)) return;
      expect(node.skeleton.bones.length).toBeGreaterThan(0);
      const weights = node.geometry.getAttribute('skinWeight');
      for (let i = 0; i < weights.count; i += 61) expect([0,1,2,3].reduce((sum, c) => sum + weights.getComponent(i,c), 0)).toBeCloseTo(1, 3);
    });
    disposeModel(actor.root);
  }
});

it.each(['masculine', 'feminine'] as const)('preserves both dyes on %s patterned dresses and skips skin materials', frame => {
  const appearance = defaultAppearance(); appearance.body.frame = frame;
  appearance.equipment.top = { itemId: 'starter.top.sundress', color: '#ff0000', secondaryColor: '#00ff00', pattern: 'dots' };
  const model = assemblePlayerModel(library, appearance);
  const skirt = model.getObjectByName('avatar-v1-fitted-skirt') as T.SkinnedMesh;
  const fabric = skirt.material as T.MeshStandardMaterial;
  expect(fabric.color.getHexString()).toBe('ffffff');
  expect(fabric.map?.name).toContain('clothing-pattern-dots-#ff0000-#00ff00');
  let patternedBodice = false;
  model.traverse(node => {
    if (!(node instanceof T.Mesh)) return;
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      const map = (material as T.MeshStandardMaterial).map;
      if (/skin/i.test(material.name)) expect(map?.name ?? '').not.toContain('clothing-pattern');
      else if (node !== skirt && map?.name.includes('clothing-pattern-dots')) patternedBodice = true;
    }
  });
  expect(patternedBodice).toBe(true);
  disposeModel(model);
});

it.each(['hoodie', 'zip-hoodie'])('continues custom fabric over %s details without recolouring merch', item => {
  const appearance = defaultAppearance();
  appearance.body.frame = 'feminine';
  appearance.equipment.top = { itemId: `starter.top.${item}`, color: '#426baa', secondaryColor: '#ed4495', pattern: 'checks' };
  const model = assemblePlayerModel(library, appearance);
  const detailNames = item === 'hoodie'
    ? ['avatar-v1-hoodie-hood', 'avatar-v1-hoodie-kangaroo-pocket']
    : ['avatar-v1-zip-hoodie-hood', 'avatar-v1-zip-hoodie-pocket-left', 'avatar-v1-zip-hoodie-pocket-right'];
  const maps = detailNames.map(name => {
    const detail = model.getObjectByName(name) as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
    expect(detail.material.color.getHexString()).toBe('ffffff');
    expect(detail.material.map?.name).toBe('clothing-pattern-checks-#426baa-#ed4495');
    return detail.material.map;
  });
  expect(new Set(maps).size).toBe(1);
  const cord = model.getObjectByName('avatar-v1-hoodie-drawstring-left') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> | undefined;
  if (cord) { expect(cord.material.map).toBeNull(); expect(cord.material.color.getHexString()).toBe('ed4495'); }
  disposeModel(model);
  const merch = assemblePlayerModel(library, appearance, [], [], 'balanced', 'stage', {
    design_id: 'merch', band_id: 'band', design_name: 'Tour', product_type: item === 'hoodie' ? 'Premium Hoodie' : 'Zip Hoodie', garment_color: '#20232b',
  });
  for (const name of detailNames) {
    const detail = merch.getObjectByName(name) as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
    expect(detail.material.map).toBeNull();
    expect(detail.material.color.getHexString()).toBe('20232b');
  }
  disposeModel(merch);
});

it('uses one two-tone split for separate feminine torso and arm meshes', () => {
  const appearance = defaultAppearance(); appearance.body.frame = 'feminine';
  appearance.equipment.top = { itemId: 'starter.top.hoodie', color: '#426baa', secondaryColor: '#ed4495', pattern: 'two-tone' };
  const model = assemblePlayerModel(library, appearance);
  const ranges: string[] = [];
  model.traverse(node => {
    if (node instanceof T.SkinnedMesh && node.userData.avatarV1TwoToneRange) ranges.push(JSON.stringify(node.userData.avatarV1TwoToneRange));
  });
  expect(ranges.length).toBeGreaterThan(1);
  expect(new Set(ranges).size).toBe(1);
  disposeModel(model);
});

it('bounds merchandise textures and refreshes recently used entries without disposing borrowed textures', () => {
  const cache = new Map<string, T.Texture>();
  const textures = Array.from({ length: 97 }, () => new T.Texture());
  let disposed = false;
  textures[1].addEventListener('dispose', () => { disposed = true; });
  for (let i = 0; i < 96; i++) rememberMerchTexture(String(i), textures[i], cache);
  rememberMerchTexture('0', textures[0], cache);
  rememberMerchTexture('96', textures[96], cache);
  expect(cache.size).toBe(96);
  expect(cache.get('0')).toBe(textures[0]);
  expect(cache.has('1')).toBe(false);
  expect(cache.get('96')).toBe(textures[96]);
  expect(disposed).toBe(false);
  textures.forEach(texture => texture.dispose());
});

it('adds bounded sleeve ease around blended joints while preserving cuff fit', () => {
  for (const hoodie of [false, true]) {
    const baseline = hoodie ? .007 : .004;
    const extra = hoodie ? .004 : .0025;
    expect(fittedSleeveClearance(1, 0, 0, hoodie)).toBeCloseTo(baseline);
    expect(fittedSleeveClearance(.5, .5, 0, hoodie)).toBeCloseTo(baseline + extra);
    expect(fittedSleeveClearance(.5, 0, 0, hoodie)).toBeCloseTo(baseline + extra);
    expect(fittedSleeveClearance(.2, .5, .3, hoodie)).toBeCloseTo(baseline);
    for (let i = 0; i <= 100; i++) {
      const offset = fittedSleeveClearance(i / 100, 1 - i / 100, 0, hoodie);
      expect(offset).toBeGreaterThanOrEqual(baseline);
      expect(offset).toBeLessThanOrEqual(baseline + extra + 1e-9);
    }
  }
});

it('preserves additional fabric around knees without widening cuffs or waist', () => {
  const hip = 1, knee = .55, ankle = .1;
  expect(trouserJointEase(knee, hip, knee, ankle)).toBeCloseTo(.75);
  expect(trouserJointEase(hip, hip, knee, ankle)).toBe(0);
  expect(trouserJointEase(ankle, hip, knee, ankle)).toBe(0);
  expect(trouserJointEase(knee - .05, hip, knee, ankle)).toBeCloseTo(trouserJointEase(knee + .05, hip, knee, ankle));
  for (let y = ankle; y <= hip; y += .01) {
    expect(trouserJointEase(y, hip, knee, ankle)).toBeGreaterThanOrEqual(0);
    expect(trouserJointEase(y, hip, knee, ankle)).toBeLessThanOrEqual(.75);
  }
  expect(trouserJointEase(knee, ankle, knee, hip)).toBe(0);
});

it('keeps denim knee folds subtle, front-facing and local to the joint', () => {
  const hip = 1, knee = .55, ankle = .1;
  expect(denimKneeFold(knee, hip, knee, ankle, 1)).toBeCloseTo(.003);
  expect(denimKneeFold(knee, hip, knee, ankle, -1)).toBe(0);
  expect(denimKneeFold(hip, hip, knee, ankle, 1)).toBe(0);
  expect(denimKneeFold(ankle, hip, knee, ankle, 1)).toBe(0);
  for (let y = ankle; y <= hip; y += .001) {
    const fold = denimKneeFold(y, hip, knee, ankle, 1);
    expect(fold).toBeGreaterThanOrEqual(0);
    expect(fold).toBeLessThanOrEqual(.003 + 1e-9);
  }
  expect(denimKneeFold(knee, hip, knee, ankle, NaN)).toBe(0);
});

it('localizes sleeve folds to arm joints without changing cuff clearance', () => {
  for (const hoodie of [false, true]) {
    const maximum = hoodie ? .003 : .0015;
    expect(fittedSleeveFold(.5, .5, 0, hoodie)).toBeCloseTo(maximum);
    expect(fittedSleeveFold(.5, 0, 0, hoodie)).toBeCloseTo(maximum);
    expect(fittedSleeveFold(1, 0, 0, hoodie)).toBe(0);
    expect(fittedSleeveFold(0, 1, 0, hoodie)).toBe(0);
    expect(fittedSleeveFold(.4, .3, .3, hoodie)).toBe(0);
    expect(fittedSleeveFold(NaN, 0, 0, hoodie)).toBe(0);
    for (let i = 0; i <= 100; i++) {
      const value = fittedSleeveFold(i / 100, 1 - i / 100, 0, hoodie);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(maximum + 1e-9);
    }
  }
});

it.each(['masculine', 'feminine'] as const)('provides independent fitted trouser bend morphs for %s avatars', frame => {
  const appearance = defaultAppearance('knee-fold-test');
  appearance.body.frame = frame;
  appearance.equipment.bottom.itemId = 'starter.bottom.dark-slim-jeans';
  const model = assemblePlayerModel(library, appearance);
  let count = 0;
  model.traverse(node => {
    if (!(node instanceof T.SkinnedMesh) || !node.userData.avatarV1TrouserPolished) return;
    const morphs = node.geometry.morphAttributes.position ?? [];
    const left = morphs.find(m => m.name === 'trouserBendL');
    const right = morphs.find(m => m.name === 'trouserBendR');
    if (!left || !right) return;
    count++;
    expect(node.geometry.morphTargetsRelative).toBe(true);
    expect(left.count).toBe(node.geometry.attributes.position.count);
    expect(right.count).toBe(left.count);
    expect(node.morphTargetDictionary?.trouserBendL).not.toBe(node.morphTargetDictionary?.trouserBendR);
    for (let i = 0; i < left.count; i++) {
      const a = Math.hypot(left.getX(i), left.getY(i), left.getZ(i));
      const b = Math.hypot(right.getX(i), right.getY(i), right.getZ(i));
      expect(a * b).toBe(0);
    }
  });
  expect(count).toBeGreaterThan(0);
  disposeModel(model);
});

it('retains skinned knee coordinates and adds antialiased irregular denim fibres', async () => {
  const { applyRippedDenimMaterial } = await import('./rippedSkinnyJeans');
  const material = new T.MeshStandardMaterial();
  applyRippedDenimMaterial(material, '#a7795a');
  const shader = {
    uniforms: {},
    vertexShader: '#include <begin_vertex>',
    fragmentShader: '#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>',
  } as Parameters<typeof material.onBeforeCompile>[0];
  material.onBeforeCompile(shader, {} as T.WebGLRenderer);
  expect(shader.vertexShader).toContain('vRippedDenim = rippedDenimPosition');
  expect(shader.fragmentShader).toContain('fwidth(fibreWave)');
  expect(shader.fragmentShader).toContain('thread *= broken');
  expect(shader.fragmentShader).toContain('rippedDenimSkin');
  expect(material.customProgramCacheKey()).toBe('v1-ripped-skinny-denim-2');
  material.dispose();
});
