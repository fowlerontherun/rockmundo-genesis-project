import {describe,expect,it} from 'vitest';
import {performerExpression,expressionMorph} from './performerExpressions';

describe('contextual performer expression',()=>{
  const sample=(t:number,role='vocals',section='chorus',genre='Rock',singing=.7)=>performerExpression(t,0,role,section,.5,1,singing,genre,true);
  it('holds a gaze briefly, alternates audience direction and returns to neutral',()=>{
    expect(sample(0).yaw).toBe(0);
    expect(sample(2).yaw).toBeCloseTo(-.19);
    expect(sample(2.5).yaw).toBeCloseTo(-.19);
    expect(sample(4).yaw).toBe(0);
    expect(sample(10).yaw).toBeCloseTo(.19);
    expect(sample(2)).toEqual(sample(2));
  });
  it('looks down toward instruments during concentration cues',()=>{
    expect(sample(2,'guitar','solo','Rock',0).pitch).toBeGreaterThan(.1);
    expect(sample(2,'keyboard','solo','Rock',0).pitch).toBeGreaterThan(.1);
    expect(sample(2,'drums','breakdown','Rock',0).pitch).toBeGreaterThan(.1);
    expect(sample(2).pitch).toBeLessThan(0);
  });
  it('distinguishes energetic and quiet expressions and bounds facial weights',()=>{
    expect(sample(5,'vocals','chorus','Metal').squint).toBeGreaterThan(sample(5,'vocals','chorus','Acoustic').squint);
    expect(sample(5,'vocals','chorus','Metal').smile).toBe(0);
    expect(sample(5).smile).toBeGreaterThan(0);
    expect(sample(5).brow).toBeGreaterThan(0);
    expect(sample(5,'guitar','solo','Rock',0).smile).toBe(0);
    const neutral={yaw:0,pitch:0,squint:0,smile:0,brow:0};
    expect(performerExpression(5,0,'vocals','chorus',.5,1,.7,'Rock',false)).toEqual(neutral);
    expect(performerExpression(5,0,'vocals','chorus',1,1,.7,'Rock',true)).toEqual(neutral);
    expect(performerExpression(NaN,0,'vocals','chorus',.5,1,.7,'Rock',true)).toEqual(neutral);
  });
  it('only binds explicit supported morph names',()=>{
    expect(expressionMorph('mouthSmileLeft')).toBe('smile');
    expect(expressionMorph('eye_squint_R')).toBe('squint');
    expect(expressionMorph('browInnerUp')).toBe('brow');
    expect(expressionMorph('eyeBlinkLeft')).toBeNull();
    expect(expressionMorph('hairSway')).toBeNull();
    expect(expressionMorph('trouserBendL')).toBeNull();
  });
});
