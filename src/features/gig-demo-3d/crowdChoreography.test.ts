import { describe, expect, it } from 'vitest';
import { circlePitPosition, circlePitSlots, crowdEventPlan, crowdSurfPose, crowdSurfSupport } from './crowdChoreography';

const area = { width: 13, depth: 11, front: 2.15, runway: false };
describe('localized crowd events', () => {
  it('keeps quiet, sparse, reduced-motion, small and television crowds on the floor', () => {
    for (const [density, energy, reaction, reduced, floor, television] of [
      [.2, 1, 'jump', false, area, false], [1, .3, 'bounce', false, area, false],
      [1, 1, 'sway', false, area, false], [1, 1, 'phone_lights', false, area, false],
      [1, 1, 'mosh_pit', true, area, false], [1, 1, 'crowd_surf', false, area, true],
      [1, 1, 'mosh_pit', false, { ...area, runway: true }, false],
      [1, 1, 'mosh_pit', false, { ...area, width: 5 }, false],
    ] as const) {
      const event = crowdEventPlan(26, density, energy, reaction, reduced, floor, television);
      expect(event.pit).toBe(0); expect(event.surf).toBe(0);
    }
  });

  it('responds to replay item progress even outside the ambient event window', () => {
    for (const seconds of [35, 47, 400]) {
      expect(crowdEventPlan(seconds, 1, .6, 'mosh_pit', false, area, false, .5).pit).toBe(1);
      expect(crowdEventPlan(seconds, 1, .6, 'crowd_surf', false, area, false, .5).surf).toBe(1);
      for (const progress of [0, 1]) {
        const event = crowdEventPlan(seconds, 1, 1, 'crowd_surf', false, area, false, progress);
        expect(event.surf).toBe(0);
      }
    }
  });

  it('opens a clear center and spaces runners around the ring without merging bodies', () => {
    const event = crowdEventPlan(12, 1, 1, 'mosh_pit', false, area);
    const fans = Array.from({ length: 14 }, (_, rank) => ({ rank, x: event.centerX + Math.cos(rank * .3) * .9, z: event.centerZ + Math.sin(rank * .3) * .9 }));
    const slots = circlePitSlots(fans, event);
    const positions = fans.map(fan => circlePitPosition(fan.x, fan.z, .5, event, slots.get(fan.rank)));
    for (const [index, position] of positions.entries()) {
      expect(Math.hypot(position.x - event.centerX, position.z - event.centerZ)).toBeGreaterThanOrEqual(event.radius);
      for (const other of positions.slice(index + 1)) expect(Math.hypot(position.x - other.x, position.z - other.z)).toBeGreaterThan(.6);
    }
    const spectator = circlePitPosition(event.centerX + event.radius + .5, event.centerZ, .5, event);
    expect(spectator.running).toBe(0);
    expect(spectator.x - event.centerX).toBeGreaterThanOrEqual(event.radius + .99);
  });
});

it('limits dense circle pits to spaced runners and clears unassigned spectators', () => {
  const event = crowdEventPlan(12, 1, 1, 'mosh_pit', false, area);
  const fans = Array.from({ length: 45 }, (_, rank) => ({
    rank, x: event.centerX + Math.cos(rank * .7) * .8, z: event.centerZ + Math.sin(rank * .7) * .8,
  }));
  const slots = circlePitSlots(fans, event);
  expect(slots.size).toBeLessThan(fans.length);
  expect([...circlePitSlots([...fans].reverse(), event)]).toEqual([...slots]);
  const runners = fans.filter(fan => slots.has(fan.rank)).map(fan =>
    circlePitPosition(fan.x, fan.z, 0, event, slots.get(fan.rank), true));
  for (const [i, runner] of runners.entries()) {
    for (const other of runners.slice(i + 1)) expect(Math.hypot(runner.x - other.x, runner.z - other.z)).toBeGreaterThanOrEqual(.64999);
  }
  const spectator = circlePitPosition(event.centerX, event.centerZ, .5, event, undefined, true);
  expect(spectator.running).toBe(0);
  expect(Math.hypot(spectator.x - event.centerX, spectator.z - event.centerZ)).toBeCloseTo(event.radius + 1);
});

it('lifts and lowers in place with smooth travel and local supporting poses', () => {
  const base = { x: -2, z: 5 };
  const event = crowdEventPlan(12, 1, 1, 'crowd_surf', false, area, false, .5);
  const start = crowdSurfPose(base, { ...event, surfProgress: .1 }, area);
  const middle = crowdSurfPose(base, { ...event, surfProgress: .5 }, area);
  const end = crowdSurfPose(base, { ...event, surfProgress: .9 }, area);
  expect(start).toEqual({ ...base, lift: 1 });
  expect(end).toEqual(start);
  expect(middle.x).toBeGreaterThan(base.x);
  expect(crowdSurfSupport(middle.x, middle.z, middle)).toBe(1);
  expect(crowdSurfSupport(middle.x + 1, middle.z, middle)).toBeGreaterThan(0);
  expect(crowdSurfSupport(middle.x + 2, middle.z, middle)).toBe(0);
  expect(crowdSurfSupport(middle.x, middle.z, { ...middle, lift: 0 })).toBe(0);
  expect(crowdSurfPose(base, { ...event, surf: 0 }, area)).toEqual({ ...base, lift: 0 });
});
