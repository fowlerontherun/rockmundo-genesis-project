import { expect, it } from 'vitest';
import { stageWalkEnvelope } from './performanceMotion';
it('eases stride amplitude at both ends of a movement', () => {
  expect(stageWalkEnvelope(0)).toBe(0);
  expect(stageWalkEnvelope(.5)).toBe(1);
  expect(stageWalkEnvelope(1)).toBe(0);
  expect(stageWalkEnvelope(.2)).toBeCloseTo(stageWalkEnvelope(.8));
  expect(stageWalkEnvelope(NaN)).toBe(0);
});