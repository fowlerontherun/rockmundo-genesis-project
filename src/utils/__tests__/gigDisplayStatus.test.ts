import { describe, expect, it } from 'vitest';
import { gigDisplayStatus } from '../gigDisplayStatus';

describe('gigDisplayStatus', () => {
  const end = '2026-12-14T20:00:00Z';
  const now = Date.parse(end);
  it('keeps actual live performances live before their end', () => {
    expect(gigDisplayStatus({status:'in_progress',scheduled_end:end},now-1)).toBe('in_progress');
  });
  it('shows processing at and after the scheduled end', () => {
    for (const time of [now,now+1]) expect(gigDisplayStatus({status:'in_progress',scheduled_end:end},time)).toBe('processing_outcome');
  });
  it('does not invent an end for missing or invalid timestamps', () => {
    for (const scheduled_end of [null,'invalid']) expect(gigDisplayStatus({status:'in_progress',scheduled_end},now)).toBe('in_progress');
  });
  it('distinguishes report readiness from completion', () => {
    expect(gigDisplayStatus({status:'completed',result_ready_at:null},now)).toBe('processing_outcome');
    expect(gigDisplayStatus({status:'completed',result_ready_at:end},now)).toBe('completed');
  });
  it('preserves cancelled and scheduled states and handles pending outcomes', () => {
    for (const status of ['scheduled','confirmed','cancelled']) expect(gigDisplayStatus({status,scheduled_end:end},now)).toBe(status);
    for (const status of ['ready_for_completion','processing_outcome']) expect(gigDisplayStatus({status},now)).toBe('processing_outcome');
  });
});
