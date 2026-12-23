import {describe,expect,it} from 'vitest';
import {cheerMode,cheerSideMask} from './crowdCheering';

describe('asymmetric crowd cheering',()=>{
  it('selects stable left, right and two-arm variants within packed mode limits',()=>{
    expect(cheerMode(.1)).toBe(10);
    expect(cheerMode(.5)).toBe(11);
    expect(cheerMode(.9)).toBe(2);
    expect(cheerMode(NaN)).toBe(2);
    expect(new Set(Array.from({length:100},(_,i)=>cheerMode(i/100))).size).toBe(3);
  });
  it('feathers shoulder vertices and leaves the opposite arm neutral',()=>{
    expect(cheerSideMask(.3,10)).toBe(1);
    expect(cheerSideMask(-.3,10)).toBe(0);
    expect(cheerSideMask(-.3,11)).toBe(1);
    expect(cheerSideMask(.3,11)).toBe(0);
    expect(cheerSideMask(0,10)).toBe(0);
    expect(cheerSideMask(.165,10)).toBeCloseTo(.5);
    expect(cheerSideMask(-.165,11)).toBeCloseTo(.5);
    expect(cheerSideMask(0,2)).toBe(1);
  });
});
