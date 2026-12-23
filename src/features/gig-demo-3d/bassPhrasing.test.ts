import {describe,expect,it} from 'vitest';
import {bassPluckCue} from './bassPhrasing';
import {stringStrokePosition,stringResonance} from './instruments';

describe('bass pluck phrasing',()=>{
  it('alternates fingers on actual notes even across phrase boundaries',()=>{
    const notes=Array.from({length:48},(_,i)=>bassPluckCue(i/4+.08)).filter(cue=>cue.accent>0);
    expect(notes).toHaveLength(27);
    expect(notes[0].finger).toBe('Index');
    for(let i=1;i<notes.length;i++)expect(notes[i].finger).not.toBe(notes[i-1].finger);
  });
  it('holds a neutral stroke during rests and returns smoothly at boundaries',()=>{
    expect(bassPluckCue(.35).accent).toBe(0);
    expect(stringStrokePosition(.35,true)).toBe(0);
    for(let i=1;i<48;i++){
      const t=i/4;
      expect(Math.abs(stringStrokePosition(t-.000001,true))).toBeLessThan(.0001);
      expect(Math.abs(stringStrokePosition(t,true))).toBe(0);
    }
    expect(stringStrokePosition(.08,true)).toBeGreaterThan(0);
    expect(stringStrokePosition(.58,true)).toBeLessThan(0);
  });
  it('vibrates only the selected string and never vibrates during rests',()=>{
    for(let i=0;i<16;i++){
      const t=i/4+.04,cue=bassPluckCue(t);
      for(let string=0;string<4;string++){
        if(cue.accent===0||string!==cue.stringIndex)expect(stringResonance(t,true,string,1)).toBe(0);
        else expect(Math.abs(stringResonance(t,true,string,1))).toBeGreaterThan(0);
      }
      expect(stringResonance(t,true,cue.stringIndex,0)).toBe(0);
    }
    expect(bassPluckCue(NaN)).toEqual(bassPluckCue(0));
  });
});
