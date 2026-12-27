import { describe, expect, it } from 'vitest';
import { buildRichGarmentVisualSpec, richGarmentSlot } from '../richGarmentVisuals';
import type { ClothingItem } from '@/hooks/useSkinStore';

const item = (overrides: Partial<ClothingItem> = {}): ClothingItem => ({
  id: 'item-1',
  name: 'Test garment',
  description: null,
  category: 'jacket',
  wearable_slot: 'outerwear',
  price: 100,
  is_premium: false,
  rarity: 'rare',
  color_variants: ['#111111'],
  collection_id: 'collection-1',
  release_date: null,
  expiry_date: null,
  is_limited_edition: false,
  featured: false,
  rpm_asset_id: null,
  garment_config: {},
  material_config: {},
  pattern_config: {},
  fit_config: {},
  wear_config: {},
  detail_layers: [],
  customization_zones: [],
  render_config: {},
  variant_matrix: [],
  ...overrides,
});

describe('richGarmentVisuals', () => {
  it('maps expanded clothing slots into renderable garment families', () => {
    expect(richGarmentSlot(item({ wearable_slot: 'outerwear' }))).toBe('top');
    expect(richGarmentSlot(item({ wearable_slot: 'dress' }))).toBe('top');
    expect(richGarmentSlot(item({ wearable_slot: 'bottom' }))).toBe('bottom');
    expect(richGarmentSlot(item({ wearable_slot: 'footwear' }))).toBe('footwear');
    expect(richGarmentSlot(item({ wearable_slot: 'headwear' }))).toBe('headwear');
    expect(richGarmentSlot(item({ wearable_slot: 'eyewear' }))).toBe('eyewear');
  });

  it('uses material-specific physical defaults when explicit values are absent', () => {
    const leather = buildRichGarmentVisualSpec(item({ material_config: { fabric: 'leather', primaryColor: '#222222' } }));
    const suede = buildRichGarmentVisualSpec(item({ material_config: { fabric: 'suede', primaryColor: '#553322' } }));
    expect(leather.roughness).toBeLessThan(suede.roughness);
    expect(leather.sheen).toBeGreaterThan(suede.sheen);
  });

  it('lets named variants override base colour, material and pattern', () => {
    const spec = buildRichGarmentVisualSpec(
      item({ material_config: { fabric: 'cotton', primaryColor: '#000000' }, pattern_config: { type: 'solid' } }),
      { id: 'red', label: 'Red vinyl tartan', color: '#cc2233', material: 'vinyl', pattern: 'tartan' },
    );
    expect(spec.primaryColor).toBe('#cc2233');
    expect(spec.material).toBe('vinyl');
    expect(spec.pattern).toBe('tartan');
  });

  it('makes oversized garments visibly larger than skinny garments', () => {
    const oversized = buildRichGarmentVisualSpec(item({ fit_config: { fit: 'oversized' } }));
    const skinny = buildRichGarmentVisualSpec(item({ fit_config: { fit: 'skinny' } }));
    expect(oversized.scaleX).toBeGreaterThan(skinny.scaleX);
    expect(oversized.scaleZ).toBeGreaterThan(skinny.scaleZ);
  });

  it('carries pattern controls, distress and detail count into the render spec', () => {
    const spec = buildRichGarmentVisualSpec(item({
      pattern_config: { type: 'stripes', scale: 2.5, rotation: 35, opacity: .7 },
      wear_config: { condition: 'heavily-distressed', distressIntensity: .8 },
      detail_layers: Array.from({ length: 8 }, (_, i) => ({ id: String(i), type: 'patch', name: `Patch ${i}`, zone: 'front', color: '#ffffff' })),
    }));
    expect(spec.patternScale).toBe(2.5);
    expect(spec.patternRotation).toBe(35);
    expect(spec.distress).toBe(.8);
    expect(spec.detailCount).toBe(8);
  });

  it('normalizes creator percentage sliders before rendering', () => {
    const spec = buildRichGarmentVisualSpec(item({
      material_config: { roughness: 65, sheen: 62, metallic: 37 },
      pattern_config: { scale: 274, rotation: -40, opacity: 100 },
      render_config: { scale: 100, bodyOffsetX: 12, bodyOffsetY: -8 },
    }));
    expect(spec.roughness).toBeCloseTo(.65);
    expect(spec.sheen).toBeCloseTo(.62);
    expect(spec.metalness).toBeCloseTo(.37);
    expect(spec.patternScale).toBeCloseTo(2.74);
    expect(spec.opacity).toBe(1);
    // The creator's 12% and -8% controls are small proportional offsets,
    // not maximum displacement from the avatar.
    expect(spec.bodyOffsetX).toBeCloseTo(.042);
    expect(spec.y).toBeCloseTo(1.142);
  });

  it('keeps creator offset steps continuous through zero', () => {
    for (const value of [-2, -1, 0, 1, 2]) {
      const spec = buildRichGarmentVisualSpec(item({
        render_config: { bodyOffsetX: value, bodyOffsetY: value, depthOffset: value },
      }));
      expect(spec.bodyOffsetX).toBeCloseTo(value * .0035);
      expect(spec.y).toBeCloseTo(1.17 + value * .0035);
      expect(spec.z).toBeCloseTo(value * .002);
    }
  });

  it('preserves legacy normalized aliases and fractional imports', () => {
    const spec = buildRichGarmentVisualSpec(item({
      render_config: { offsetX: 1, offsetY: -.5, depthOffset: -.5 },
    }));
    expect(spec.bodyOffsetX).toBe(.35);
    expect(spec.y).toBeCloseTo(.995);
    expect(spec.z).toBeCloseTo(-.1);
  });

  it('rejects invalid offsets without shifting garments', () => {
    const spec = buildRichGarmentVisualSpec(item({
      render_config: { bodyOffsetX: true, bodyOffsetY: "invalid", depthOffset: Infinity } as any,
    }));
    expect(spec.bodyOffsetX).toBe(0);
    expect(spec.y).toBe(1.17);
    expect(spec.z).toBe(0);
  });

  it('carries garment construction choices into the render spec', () => {
    const spec = buildRichGarmentVisualSpec(item({
      garment_config: { silhouette: 'oversized', cut: 'slim', sleeve: 'elbow', collar: 'v-neck', closure: 'buttons', length: 'cropped' },
    }));
    expect(spec.silhouette).toBe('oversized');
    expect(spec.cut).toBe('slim');
    expect(spec.sleeve).toBe('elbow');
    expect(spec.collar).toBe('v-neck');
    expect(spec.closure).toBe('buttons');
    expect(spec.length).toBe('cropped');
  });

  it('clamps unsafe imported render values', () => {
    const spec = buildRichGarmentVisualSpec(item({
      material_config: { roughness: 999, metallic: -8 },
      pattern_config: { scale: 999, rotation: 999 },
      render_config: { scale: 1000, offsetY: 500, depthOffset: -500, bodyOffsetX: 999 },
    }));
    expect(spec.roughness).toBe(1);
    expect(spec.metalness).toBe(0);
    expect(spec.patternScale).toBe(4);
    expect(spec.patternRotation).toBe(360);
    expect(spec.y).toBeCloseTo(1.52);
    expect(spec.z).toBe(-.2);
    expect(spec.bodyOffsetX).toBe(.35);
    expect(spec.scaleX).toBeLessThanOrEqual(.54 * 1.4);
  });
});
