import { describe, expect, it } from 'vitest';
import { planInstrumentTransitions, validatePerformancePlan, type PerformancePart, type SongPerformancePlan } from './performancePlan';

const instrument = (id: string, role = 'Electric Guitar', performerId = 'p1'): PerformancePart => ({
  id: 'instrument-' + id, performerId, role, kind: 'instrument',
  equipment: { source: 'personal_gear', id },
});
const vocal: PerformancePart = { id: 'vocal', performerId: 'p1', role: 'Lead Vocals', kind: 'vocal' };
const plan = (...parts: PerformancePart[]): SongPerformancePlan => ({ schemaVersion: 1, songId: 'song', parts });

describe('stagecraft performance plan', () => {
  it('allows guitar plus vocals live and multiple studio overdubs', () => {
    expect(validatePerformancePlan(plan(instrument('a'), vocal), 'live')).toEqual([]);
    expect(validatePerformancePlan(plan(instrument('a'), instrument('b', 'Keyboards'), vocal), 'studio')).toEqual([]);
  });
  it('rejects simultaneous physical instruments or multiple vocal parts', () => {
    expect(validatePerformancePlan(plan(instrument('a'), instrument('b')), 'live')).toContainEqual(
      expect.objectContaining({ code: 'multiple_live_instruments' }),
    );
    expect(validatePerformancePlan(plan(vocal, { ...vocal, id: 'backing' }), 'live')).toContainEqual(
      expect.objectContaining({ code: 'multiple_live_vocals' }),
    );
  });
  it('rejects a shared physical instrument in a live song', () => {
    expect(validatePerformancePlan(plan(instrument('a'), { ...instrument('a', 'Bass', 'p2'), id: 'second' }), 'live'))
      .toContainEqual(expect.objectContaining({ code: 'shared_live_equipment' }));
  });
  it('rejects duplicate part IDs and equipment on vocal-only parts', () => {
    const issues = validatePerformancePlan(plan(vocal, { ...vocal, equipment: { source: 'personal_gear', id: 'a' } }), 'studio');
    expect(issues.map(i => i.code)).toEqual(['duplicate_part', 'invalid_equipment']);
  });
  it('plans changes between guitars and keyboard while preserving vocals', () => {
    const a = plan(instrument('tele'), vocal), b = plan(instrument('gretsch'), vocal);
    const c = plan(instrument('keys', 'Keyboards'), vocal);
    expect(planInstrumentTransitions(a, b)).toMatchObject([{ performerId: 'p1', kind: 'exchange' }]);
    expect(planInstrumentTransitions(b, c)).toMatchObject([{ performerId: 'p1', kind: 'exchange' }]);
    expect(planInstrumentTransitions(c, c)).toEqual([]);
  });
  it('distinguishes collection, delivery, role change and unresolved equipment', () => {
    const a = plan(instrument('a'), vocal);
    expect(planInstrumentTransitions(a, plan(vocal))[0].kind).toBe('collect');
    expect(planInstrumentTransitions(plan(vocal), a)[0].kind).toBe('deliver');
    expect(planInstrumentTransitions(a, plan(instrument('a', 'Rhythm Guitar'), vocal))[0].kind).toBe('role_change');
    expect(planInstrumentTransitions(a, plan({ ...instrument('a'), equipment: undefined }, vocal))[0].kind).toBe('resolve_equipment');
  });
  it('does not accept invalid live plans or confuse distinct inventory sources', () => {
    expect(() => planInstrumentTransitions(plan(instrument('a'), instrument('b')), plan(vocal))).toThrow('invalid_live_performance_plan');
    const crafted = { ...instrument('a'), equipment: { source: 'luthiery' as const, id: 'a' } };
    expect(planInstrumentTransitions(plan(instrument('a')), plan(crafted))[0].kind).toBe('exchange');
  });
  it('returns deterministic performer order', () => {
    const previous = plan(instrument('a', 'Bass', 'z'), instrument('b', 'Electric Guitar', 'a'));
    expect(planInstrumentTransitions(previous, plan()).map(t => t.performerId)).toEqual(['a', 'z']);
  });
});
