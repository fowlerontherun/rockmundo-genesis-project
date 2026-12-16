import { expect, it } from 'vitest';
import { pairedStepFootwork } from './performanceMotion';
it('alternates lifted feet on approach and reverses direction on return', () => {
  expect(pairedStepFootwork(.33,.25,1,1).lift).toBeGreaterThan(.04);
  expect(pairedStepFootwork(.33,.25,-1,1).lift).toBeCloseTo(0);
  expect(pairedStepFootwork(.43,.25,-1,1).lift).toBeGreaterThan(.04);
  expect(pairedStepFootwork(.70,.25,-1,1).lateral).toBeLessThan(0);
  expect(pairedStepFootwork(.55,.25,1,1).lift).toBe(0);
  expect(pairedStepFootwork(.9,.25,1,1).lift).toBe(0);
});