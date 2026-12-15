import { describe, expect, it } from 'vitest';
import { normalizeReplayStageEquipment } from './GigViewerReplayService';

describe('replay equipment snapshot normalization', () => {
  const id = '12345678-1234-1234-1234-123456789abc';
  it('supports legacy replays', () => {
    expect(normalizeReplayStageEquipment(undefined)).toBeNull();
    expect(normalizeReplayStageEquipment([])).toBeNull();
  });
  it('retains valid primary equipment metadata and discards malformed entries', () => {
    const item = { role: 'amplifier', source: 'member_owned', quality: 85 };
    const result = normalizeReplayStageEquipment({ [id]: [item, { ...item, quality: 101 }, { ...item, role: 'guitar' }, { ...item, source: 'unknown' }], invalid: [item] });
    expect(result?.[id]).toEqual([item]);
    expect(Object.keys(result ?? {})).toEqual([id]);
  });
  it('bounds the number of equipment entries', () => {
    expect(normalizeReplayStageEquipment({ [id]: Array.from({ length: 40 }, () => ({ role: 'accessory', source: 'band_owned', quality: 50 })) })?.[id]).toHaveLength(32);
  });
});

it('preserves bounded catalogue identity without requiring it for legacy snapshots', () => {
  const id = '12345678-1234-1234-1234-123456789abc';
  const item = { role: 'amplifier', source: 'member_owned', quality: 80 };
  expect(normalizeReplayStageEquipment({ [id]: [{ ...item, name: '  Stage Amp  ', brand: 'Forge', category: 'amplifier', subcategory: 'tube_head' }, item] })?.[id]).toEqual([
    { ...item, name: 'Stage Amp', brand: 'Forge', category: 'amplifier', subcategory: 'tube_head' }, item,
  ]);
});
