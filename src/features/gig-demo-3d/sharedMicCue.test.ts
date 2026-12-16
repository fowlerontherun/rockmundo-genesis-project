import { it, expect } from 'vitest';
import { sharedMicCue } from './performanceMotion';
it('limits shared microphone cues to nearby clear stage positions', () => {
  expect(sharedMicCue([0,0,0],[1,0,0],.5,1,[])).toBeCloseTo(1);
  expect(sharedMicCue([0,0,0],[2,0,0],.5,1,[])).toBe(0);
  expect(sharedMicCue([0,0,0],[1,0,0],.5,1,[[.5,0,.5]])).toBe(0);
  expect(sharedMicCue([0,0,0],[1,0,0],0,1,[])).toBe(0);
  expect(sharedMicCue([0,0,0],[1,0,0],1,1,[])).toBe(0);
});