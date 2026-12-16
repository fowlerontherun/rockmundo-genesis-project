import { expect, it } from 'vitest';
import { guitaristVocalCue } from './performanceMotion';
it('coordinates nearby backing vocalists only in clear chorus windows', () => {
  expect(guitaristVocalCue([0,0,0],[2,0,0],.5,1,[])).toBeCloseTo(1);
  expect(guitaristVocalCue([0,0,0],[4,0,0],.5,1,[])).toBe(0);
  expect(guitaristVocalCue([0,0,0],[2,0,0],.5,1,[[.5,0,0]])).toBe(0);
  expect(guitaristVocalCue([0,0,0],[2,0,0],0,1,[])).toBe(0);
  expect(guitaristVocalCue([0,0,0],[2,0,0],1,1,[])).toBe(0);
});