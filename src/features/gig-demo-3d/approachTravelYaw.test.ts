import { expect, it } from 'vitest';
import { approachTravelYaw } from './finalePose';
it('eases into travel and back toward the audience independently of frame order', () => {
  expect(approachTravelYaw(1,0,0)).toBe(0);
  expect(approachTravelYaw(1,0,.11)).toBeCloseTo(Math.PI/4);
  expect(approachTravelYaw(1,0,.5)).toBeCloseTo(Math.PI/2);
  expect(approachTravelYaw(-1,0,.5)).toBeCloseTo(-Math.PI/2);
  expect(approachTravelYaw(1,0,.89)).toBeCloseTo(Math.PI/4);
  expect(approachTravelYaw(1,0,1)).toBe(0);
  expect(approachTravelYaw(0,0,.5)).toBe(0);
  expect(approachTravelYaw(NaN,0,.5)).toBe(0);
});