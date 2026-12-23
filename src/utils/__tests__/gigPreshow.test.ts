import { describe, expect, it } from 'vitest';
import { calculatePreshowRisk, calculatePreshowSkillCheck, generatePreshowIncidents, getPreshowSessionStatus, getPreshowWindow, applyPreshowConsequencesToReadiness, summarizePreshowPerformanceModifiers, DEFAULT_PRESHOW_CONFIG } from '../gigPreshow';
import type { PreshowContext } from '../gigPreshow';

const readiness = { score: 78, rating: 'excellent' as const, factors: [], blockingIssues: [], warnings: [] };
const base: PreshowContext = { gigId: 'gig-1', bandId: 'band-1', scheduledAt: new Date(Date.now() + 12 * 3600_000).toISOString(), gigSize: 'medium', status: 'scheduled', readiness, crew: [{ role: 'sound_engineer', workerType: 'npc_staff', status: 'accepted', baseAbility: 70, attendance: 'confirmed' }, { role: 'stage_manager', workerType: 'npc_staff', status: 'accepted', baseAbility: 70, attendance: 'confirmed' }], equipment: [{ equipmentRole: 'amplifier', quality: 75, condition: 30, isPrimary: true }, { equipmentRole: 'amplifier', quality: 60, condition: 80, isSpare: true }], soundcheckType: 'standard_soundcheck', soundcheckValid: true, bandFunds: 1000, capacity: 400, ticketsSold: 250 };

describe('gig pre-show utilities', () => {
  it('opens and locks sessions from configurable windows', () => {
    const scheduledAt = new Date('2026-07-12T20:00:00Z');
    const ctx = { ...base, scheduledAt, gigSize: 'headline' as const };
    expect(getPreshowWindow(ctx).opensAt).toBe('2026-07-10T20:00:00.000Z');
    expect(getPreshowSessionStatus(ctx, new Date('2026-07-10T19:00:00Z'))).toBe('not_started');
    expect(getPreshowSessionStatus(ctx, new Date('2026-07-11T20:00:00Z'))).toBe('open');
    expect(getPreshowSessionStatus(ctx, new Date('2026-07-12T19:29:59Z'))).toBe('open');
    expect(getPreshowSessionStatus(ctx, new Date('2026-07-12T19:31:00Z'))).toBe('locked');
    expect(getPreshowSessionStatus(ctx, new Date('2026-07-12T19:30:00Z'))).toBe('locked');
  });

  it('generates incidents deterministically and never rerolls on refresh', () => {
    const now = new Date(Date.now());
    const first = generatePreshowIncidents(base, now);
    const second = generatePreshowIncidents(base, now);
    expect(second).toEqual(first);
    expect(first.length).toBeLessThanOrEqual(2);
    expect(first.every(i => i.options.some(o => o.defaultFallback))).toBe(true);
  });

  it('generates a real equipment incident with a deadline based on the supplied clock', () => {
    const ctx = { ...base, gigId: 'gig-4', scheduledAt: '2026-07-12T20:00:00Z', readiness: { ...readiness, score: 20 } };
    const now = new Date('2026-07-12T17:00:00Z');
    const incidents = generatePreshowIncidents(ctx, now);
    const amp = incidents.find(i => i.incidentType === 'amplifier_fault');
    expect(amp).toBeDefined();
    expect(amp?.eligibilitySnapshot.explanation).toContain('amplifier');
    expect(amp?.options.find(o => o.key === 'use_spare')).toMatchObject({ key: 'use_spare', unavailableReason: undefined });
    expect(amp?.decisionDeadline).toBe('2026-07-12T18:30:00.000Z');
    expect(generatePreshowIncidents(ctx, now)).toEqual(incidents);
  });

  it('only creates incidents inside the configured open window and caps deadlines at lock', () => {
    const ctx = { ...base, gigId: 'gig-4', scheduledAt: '2026-07-12T20:00:00Z', readiness: { ...readiness, score: 20 } };
    const config = { ...DEFAULT_PRESHOW_CONFIG, timing: { ...DEFAULT_PRESHOW_CONFIG.timing, lockMinutesBeforeStart: 15 } };
    expect(generatePreshowIncidents(ctx, new Date('2026-07-11T19:59:59Z'), config)).toEqual([]);
    const lastMinute = generatePreshowIncidents(ctx, new Date('2026-07-12T19:44:00Z'), config);
    expect(lastMinute.length).toBeGreaterThan(0);
    expect(lastMinute.every(i => i.decisionDeadline === '2026-07-12T19:45:00.000Z')).toBe(true);
    expect(generatePreshowIncidents(ctx, new Date('2026-07-12T19:45:00Z'), config)).toEqual([]);
    expect(generatePreshowIncidents({ ...ctx, status: 'cancelled' }, new Date('2026-07-12T17:00:00Z'), config)).toEqual([]);
  });

  it('reduces risk and incident count for well-prepared gigs', () => {
    const weak = { ...base, readiness: { ...readiness, score: 25 }, crew: [], equipment: [{ equipmentRole: 'amplifier' as const, quality: 35, condition: 20, isPrimary: true }], soundcheckType: 'none' as const };
    const strong = { ...base, readiness: { ...readiness, score: 96 } };
    expect(calculatePreshowRisk(strong)).toBeLessThan(calculatePreshowRisk(weak));
    expect(generatePreshowIncidents(strong, new Date()).length).toBeLessThanOrEqual(generatePreshowIncidents(weak, new Date()).length);
  });

  it('clamps skill checks and rewards skill/preparation', () => {
    const low = calculatePreshowSkillCheck({ baseChance: 50, relevantSkill: 20, equipmentQuality: 20, preparationScore: 20, difficulty: 80 });
    const high = calculatePreshowSkillCheck({ baseChance: 50, relevantSkill: 90, equipmentQuality: 90, preparationScore: 95, minutesUntilDeadline: 180 });
    expect(low.finalChance).toBe(15);
    expect(high.finalChance).toBeGreaterThan(low.finalChance);
    expect(high.finalChance).toBeLessThanOrEqual(92);
  });

  it('caps consequence application for readiness and performance', () => {
    const updated = applyPreshowConsequencesToReadiness(readiness, [{ readinessModifier: -99 }]);
    expect(updated.score).toBe(60);
    const mods = summarizePreshowPerformanceModifiers([{ performanceModifier: 1, soundQualityModifier: -1, flags: ['x'] }]);
    expect(mods.performanceModifier).toBe(0.12);
    expect(mods.soundQualityModifier).toBe(-0.1);
    expect(mods.flags).toEqual(['x']);
  });
});
