import {describe,expect,it} from 'vitest';
import * as T from 'three';
import {bowContact,bowPhrase,bowedInstrument} from './bowPhrasing';
import {buildInstrument} from './instruments';

describe('bowed string phrasing',()=>{
  it('keeps strokes within the hair length and eases string crossings',()=>{
    for(let t=0;t<30;t+=.031){
      const cue=bowPhrase(t,1);
      expect(cue.stroke).toBeGreaterThanOrEqual(.269999);
      expect(cue.stroke).toBeLessThanOrEqual(.730001);
      expect(cue.stringIndex).toBeGreaterThanOrEqual(0);
      expect(cue.stringIndex).toBeLessThanOrEqual(3);
      expect(cue.press).toBeGreaterThanOrEqual(0);
      expect(cue.press).toBeLessThanOrEqual(1);
      expect(Math.abs(bowPhrase(t+.0001,1).stringIndex-cue.stringIndex)).toBeLessThan(.002);
    }
    expect(bowPhrase(.5,1).stroke).toBeCloseTo(.73);
    expect(bowPhrase(1.5,1).stroke).toBeCloseTo(.27);
    expect(bowPhrase(2,0).stroke).toBe(.5);
    expect(bowPhrase(2,0).press).toBe(0);
    expect(bowedInstrument('erhu')).toBe(false);
  });
  it.each(['violin','viola','cello','upright_bass'] as const)('keeps the %s bow and wrist tied to the same modeled string surface',id=>{
    const rig=buildInstrument(id);
    const body=rig.root.getObjectByName('bowed-string-body')!;
    const bow=rig.root.getObjectByName('playing-bow')!;
    expect(bow.children.length).toBeGreaterThan(0);
    for(const t of [0,.5,1.5,2.39,2.4,7.2,12.4]){
      rig.animate(t,1,false);
      const cue=bowContact(id,t,1);
      const expected=body.localToWorld(new T.Vector3(...cue.contact));
      const actual=bow.localToWorld(new T.Vector3(cue.length*cue.stroke,0,0));
      expect(actual.distanceTo(expected)).toBeLessThan(1e-5);
      const grip=bow.localToWorld(new T.Vector3(.015,0,.035));
      expect(rig.right.getWorldPosition(new T.Vector3()).distanceTo(grip)).toBeLessThan(1e-5);
    }
    rig.animate(2,1,true);
    const resting=bow.position.clone();
    rig.animate(20,1,true);
    expect(bow.position.distanceTo(resting)).toBeLessThan(1e-8);
    rig.root.traverse(object=>{if(object instanceof T.Mesh){object.geometry.dispose();}});
  });
});
