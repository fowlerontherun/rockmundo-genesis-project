import { expect, it } from 'vitest';
import { pairedFootLock } from './performanceMotion';
it('holds the supporting foot at its last stage position until swing', () => {
  expect(pairedFootLock(.32,.25,0,-1).x).toBe(0);
  expect(pairedFootLock(.33,.25,0,1).lift).toBeGreaterThan(.04);
  expect(pairedFootLock(.43,.25,0,1).x).toBeCloseTo(.25);
  expect(pairedFootLock(.55,.25,0,-1).x).toBeCloseTo(.25);
  expect(pairedFootLock(.70,.25,0,1).x).toBeCloseTo(.25);
  expect(pairedFootLock(.85,.25,0,1).x).toBeCloseTo(0);
});