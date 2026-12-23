import {describe,expect,it} from 'vitest';
import {windBreath,windControl,windControlKind,windFingerIndex,windSlide} from './windPhrasing';

describe('wind instrument phrasing',()=>{
  it('maps piston valves and woodwind keys without inventing moving controls for other families',()=>{
    expect(windControlKind('trumpet','brass')).toBe('valve');
    expect(windControlKind('trombone','brass')).toBeNull();
    expect(windControlKind('french_horn','brass')).toBeNull();
    expect(windControlKind('didgeridoo','drone')).toBeNull();
    expect(windControlKind('alto_sax','reed')).toBe('key');
    expect(windControlKind('flute','flute')).toBe('key');
    expect(windFingerIndex('valve','brass','L',0)).toBe(-1);
    expect(windFingerIndex('valve','brass','R',2)).toBe(2);
    expect(windFingerIndex('valve','brass','R',3)).toBe(-1);
    expect(windFingerIndex('key','reed','L',0)).toBe(0);
    expect(windFingerIndex('key','reed','R',3)).toBe(7);
    expect(windFingerIndex('key','flute','L',0)).toBe(4);
    expect(windFingerIndex('key','flute','R',0)).toBe(0);
  });
  it('varies the controls with smooth deterministic transitions',()=>{
    expect(windControl(.5,1,'valve',0)).toBe(1);
    expect(windControl(.5,1,'valve',1)).toBe(0);
    expect(windControl(.8,1,'valve',1)).toBe(1);
    for(const kind of ['valve','key'] as const){
      for(let i=0;i<(kind==='valve'?3:8);i++){
        for(let t=0;t<16;t+=.017){
          const value=windControl(t,1,kind,i);
          expect(value).toBeGreaterThanOrEqual(0);
          expect(value).toBeLessThanOrEqual(1);
          expect(Math.abs(value-windControl(t+.00001,1,kind,i))).toBeLessThan(.001);
        }
      }
    }
  });
  it('keeps slide extension bounded, continuous and still during breaths',()=>{
    expect(windSlide(1.4,1)).toBeGreaterThan(0);
    expect(windSlide(7,1)).toBe(0);
    expect(windSlide(2,0)).toBe(0);
    for(let t=0;t<16;t+=.017){
      expect(windSlide(t,1)).toBeGreaterThanOrEqual(0);
      expect(windSlide(t,1)).toBeLessThanOrEqual(.14);
      expect(Math.abs(windSlide(t+.00001,1)-windSlide(t,1))).toBeLessThan(.001);
    }
  });
  it('releases valves and keys during breathing pauses and inactive playback',()=>{
    expect(windBreath(7)).toBe(1);
    expect(windBreath(8)).toBe(0);
    expect(windControl(7,1,'key',0)).toBe(0);
    expect(windControl(7,1,'valve',0)).toBe(0);
    expect(windControl(.5,0,'valve',0)).toBe(0);
    expect(windControl(.5,1,'valve',-1)).toBe(0);
    expect(windControl(.5,1,'key',8)).toBe(0);
    expect(windControl(.5,NaN,'valve',0)).toBe(0);
  });
});
