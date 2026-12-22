import { describe, expect, it } from 'vitest';
import { getPerformerCapabilities, resolveRosterRole, suggestDefaultSongPlan, validateRosterSongPlan, type RosterMember } from './rosterCapabilities';
import { validatePerformancePlan } from './performancePlan';

const member = (overrides: Partial<RosterMember> = {}): RosterMember => ({
  id: 'm1', profile_id: 'p1', instrument_role: 'Electric Guitar',
  instrument_roles: ['Electric Guitar', 'Keyboards'], vocal_role: 'Lead Vocals', member_status: 'active', ...overrides,
});

describe('Stagecraft roster projection', () => {
  it('offers secondary instruments but defaults to primary guitar and vocals', () => {
    const result = getPerformerCapabilities(member())!;
    expect(result.options.map(o => o.role)).toEqual(['Electric Guitar','Keyboards','Lead Vocals']);
    expect(result.defaultRoles.map(o => o.role)).toEqual(['Electric Guitar','Lead Vocals']);
    expect(result.options[0].skillSlugs).toContain('instruments_basic_electric_guitar');
  });
  it('preserves a legacy primary role when the roles array is absent', () => {
    expect(getPerformerCapabilities(member({ instrument_roles: null, instrument_role: 'Rhythm Guitar', vocal_role: 'None' }))!.defaultRoles.map(o => o.role)).toEqual(['Rhythm Guitar']);
  });
  it('retains exact specialist instruments and does not confuse bass and guitar', () => {
    expect(resolveRosterRole('Upright Bass')?.instrumentId).toBe('upright_bass');
    expect(resolveRosterRole('Acoustic Guitar')?.instrumentId).toBe('acoustic_guitar');
    expect(resolveRosterRole('Bass Guitar')?.instrumentId).toBe('bass_guitar');
    expect(resolveRosterRole('Jazz Piano')?.instrumentId).toBe('jazz_piano');
  });
  it('keeps backing vocals distinct and honors None', () => {
    expect(getPerformerCapabilities(member({ vocal_role: 'Backing Vocals' }))!.defaultRoles[1].role).toBe('Backing Vocals');
    expect(getPerformerCapabilities(member({ vocal_role: 'None' }))!.defaultRoles).toHaveLength(1);
  });
  it('retains vocal-only legacy performers without fabricating instruments', () => {
    expect(getPerformerCapabilities(member({ instrument_role: 'Vocals', instrument_roles: [], vocal_role: null }))!.defaultRoles[0].kind).toBe('vocal');
  });
  it('does not default to simultaneous trumpet and singing', () => {
    expect(getPerformerCapabilities(member({ instrument_role: 'Trumpet', instrument_roles: ['Trumpet'] }))!.defaultRoles.map(o => o.role)).toEqual(['Trumpet']);
  });
  it('excludes inactive members and reports unknown roles instead of inventing equipment', () => {
    expect(getPerformerCapabilities(member({ member_status: 'inactive' }))).toBeNull();
    expect(getPerformerCapabilities(member({ instrument_role: 'manager', instrument_roles: [], vocal_role: 'None' }))!.unsupportedRoles).toEqual(['manager']);
    expect(resolveRosterRole('guitar technician')).toBeNull();
  });
  it('does not collapse touring NPCs with missing profiles into one performer', () => {
    const plan = suggestDefaultSongPlan('song', [member({ id: 'npc1', profile_id: null }), member({ id: 'npc2', profile_id: null })]);
    expect(new Set(plan.parts.map(p => p.performerId)).size).toBe(2);
    expect(validatePerformancePlan(plan,'live')).toEqual([]);
  });
  it('creates a valid default draft with unique parts and no invented equipment', () => {
    const plan = suggestDefaultSongPlan('song', [member(), member()]);
    expect(plan.parts).toHaveLength(2);
    expect(plan.parts.every(p => p.equipment === undefined)).toBe(true);
    expect(validatePerformancePlan(plan,'live')).toEqual([]);
  });
});

describe('Stagecraft selected song roles', () => {
  it('permits a musician to switch from guitar to keys and keep singing', () => {
    const roster = [member()];
    const first = suggestDefaultSongPlan('first', roster);
    const next = { ...first, songId: 'second', parts: first.parts.map(p => p.kind === 'instrument' ? { ...p, role: 'Keyboards' } : p) };
    expect(validateRosterSongPlan(first, roster, 'live')).toEqual([]);
    expect(validateRosterSongPlan(next, roster, 'live')).toEqual([]);
  });
  it('rejects undeclared or absent musicians and role-kind mismatches', () => {
    const roster = [member()];
    const plan = suggestDefaultSongPlan('song', roster);
    expect(validateRosterSongPlan({ ...plan, parts: [{ ...plan.parts[0], role: 'Drums' }, { ...plan.parts[1], performerId: 'stranger' }] }, roster, 'live').map(i => i.code)).toEqual(['role_not_available','performer_not_in_roster']);
    expect(validateRosterSongPlan({ ...plan, parts: [{ ...plan.parts[0], role: 'Lead Vocals' }] }, roster, 'live')[0].code).toBe('role_not_available');
  });
  it('allows wind and vocal overdubs but rejects simultaneous live use', () => {
    const roster = [member({ instrument_role: 'Trumpet', instrument_roles: ['Trumpet'] })];
    const plan = suggestDefaultSongPlan('song', roster);
    const combined = { ...plan, parts: [...plan.parts, { id: 'v', performerId: 'p1', kind: 'vocal' as const, role: 'Lead Vocals' }] };
    expect(validateRosterSongPlan(combined, roster, 'studio')).toEqual([]);
    expect(validateRosterSongPlan(combined, roster, 'live')[0].code).toBe('incompatible_live_vocals');
  });
});
