import { expect, it } from 'vitest';
import { backToBackPose } from './performanceMotion';
it('approaches symmetrically while retaining separation and returning to stage slots', () => {
  const a = [0,0,0], b = [1.8,0,0];
  const first = backToBackPose(a,b,.5,1,[])!;
  const second = backToBackPose(b,a,.5,1,[])!;
  expect(first.x).toBeCloseTo(-second.x);
  expect(first.yaw).toBeCloseTo(-second.yaw);
  expect(1.8 + second.x - first.x).toBeGreaterThanOrEqual(1.35 - 1e-8);
  expect(backToBackPose(a,b,0,1,[])).toBeNull();
  expect(backToBackPose(a,b,1,1,[])).toBeNull();
  expect(backToBackPose(a,b,.5,1,[[.4,0,.2]])).toBeNull();
  expect(backToBackPose(a,[4,0,0],.5,1,[])).toBeNull();
});