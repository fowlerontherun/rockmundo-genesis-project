import {describe,expect,it} from 'vitest';
import {keyboardPhrase,drumGripRebound} from './handPhrasing';

describe('instrument hand phrasing',()=>{
  it('uses staggered finger sequences and smooth bounded presses',()=>{
    const notes=Array.from({length:8},(_,i)=>keyboardPhrase(i*.25+.08,'L',1));
    expect(new Set(notes.map(n=>n.finger)).size).toBe(4);
    expect(keyboardPhrase(.08,'L',1).press).toBeGreaterThan(.9);
    expect(keyboardPhrase(.25,'L',1).press).toBe(0);
    expect(keyboardPhrase(.08,'R',1)).not.toEqual(keyboardPhrase(.08,'L',1));
    for(let t=0;t<12;t+=.031)for(const side of ['L','R'] as const){
      const p=keyboardPhrase(t,side,1);
      expect(p.press).toBeGreaterThanOrEqual(0);
      expect(p.press).toBeLessThanOrEqual(1);
      expect(Math.abs(p.centre-p.keyX)).toBeLessThan(.06);
      expect(side==='L'?p.keyX:-p.keyX).toBeGreaterThan(0);
    }
    expect(keyboardPhrase(3,'L',0).press).toBe(0);
    expect(keyboardPhrase(3,'R',0).centre).toBe(-.24);
  });
  it('synchronizes alternating stick rebound without opening the fulcrum grip',()=>{
    expect(drumGripRebound(0,'L',1)).toBe(0);
    expect(drumGripRebound(.12,'L',1)).toBeCloseTo(1);
    expect(drumGripRebound(.12,'R',1)).toBeLessThan(1);
    expect(drumGripRebound(.12,'L',0)).toBe(0);
    expect(drumGripRebound(.5,'L',1)).toBe(0);
  });
});
