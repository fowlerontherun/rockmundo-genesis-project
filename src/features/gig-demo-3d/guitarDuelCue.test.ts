import { expect, it } from 'vitest';
import { guitarDuelCue } from './performanceMotion';
it('alternates guitar emphasis with opposing inward turns', () => {
  const a = [0,0,0], b = [2,0,0];
  const first = guitarDuelCue(a,b,.08,1,false,[])!;
  const second = guitarDuelCue(b,a,.08,1,true,[])!;
  expect(first.yaw).toBeCloseTo(-second.yaw);
  expect(first.emphasis).toBeGreaterThan(second.emphasis);
  expect(guitarDuelCue(b,a,.18,1,true,[])!.emphasis).toBeGreaterThan(guitarDuelCue(a,b,.18,1,false,[])!.emphasis);
  expect(guitarDuelCue(a,b,.5,1,false,[])).toBeNull();
  expect(guitarDuelCue(a,b,.08,1,false,[[.4,0,.2]])).toBeNull();
  expect(guitarDuelCue(a,[4,0,0],.08,1,false,[])).toBeNull();
});