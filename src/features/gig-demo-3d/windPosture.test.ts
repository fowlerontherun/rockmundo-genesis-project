import {describe,expect,it} from 'vitest';
import * as T from 'three';
import {windPosture,windFollowOffset} from './windPosture';
import {buildInstrument} from './instruments';

describe('wind instrument performance posture',()=>{
  const neutral={chest:0,head:0,withdraw:0,follow:0};
  it('coordinates breathing with the existing wind phrase and instrument weight',()=>{
    const trumpet=windPosture('trumpet','brass',7.2,1,.5,true);
    const tuba=windPosture('tuba','brass',7.2,1,.5,true);
    const flute=windPosture('flute','flute',7.2,1,.5,true);
    expect(trumpet.chest).toBeGreaterThan(tuba.chest);
    expect(trumpet.withdraw).toBeGreaterThan(tuba.withdraw);
    expect(trumpet.follow).toBeGreaterThan(tuba.follow);
    expect(flute.head).toBeLessThan(trumpet.head);
    expect(windPosture('trumpet','brass',3,1,.5,true).withdraw).toBe(0);
    expect(windPosture('trumpet','brass',15.2,1,.5,true).chest).toBeCloseTo(trumpet.chest);
  });
  it('leaves disabled, electronic and unsupported instruments neutral',()=>{
    expect(windPosture('trumpet','brass',7.2,1,.5,false)).toEqual(neutral);
    expect(windPosture('ewi','reed',7.2,1,.5,true)).toEqual(neutral);
    expect(windPosture('violin','bow',7.2,1,.5,true)).toEqual(neutral);
    expect(windPosture('trumpet','brass',7.2,0,.5,true)).toEqual(neutral);
    expect(windPosture('trumpet','brass',7.2,1,0,true)).toEqual(neutral);
    expect(windPosture('trumpet','brass',7.2,1,1,true)).toEqual(neutral);
    expect(windPosture('flute','flute',NaN,1,.5,true)).toEqual(neutral);
  });
  it('bounds follow offsets, keeps direction and never accumulates motion',()=>{
    expect(windFollowOffset(.04,.02,0,.5,.01)).toEqual([.02,.01,.01]);
    const offset=windFollowOffset(3,-2,1,1,.018);
    expect(Math.hypot(...offset)).toBeCloseTo(.085);
    expect(offset[0]).toBeGreaterThan(0);
    expect(offset[1]).toBeLessThan(0);
    expect(windFollowOffset(3,-2,1,1,.018)).toEqual(offset);
    expect(windFollowOffset(3,-2,1,0,.018)).toEqual([0,0,0]);
    expect(windFollowOffset(NaN,0,0,1,0)).toEqual([0,0,0]);
  });
  it.each(['trumpet','tuba','alto_sax','clarinet','flute'] as const)('provides a stable modeled mouthpiece mark for %s',id=>{
    const rig=buildInstrument(id);
    const anchor=rig.root.getObjectByName('wind-mouthpiece-anchor');
    expect(anchor).toBeDefined();
    const rest=anchor!.getWorldPosition(new T.Vector3());
    rig.animate(7.2,1,false);
    expect(anchor!.getWorldPosition(new T.Vector3()).distanceTo(rest)).toBeLessThan(1e-8);
    rig.root.traverse(object=>{if(object instanceof T.Mesh)object.geometry.dispose();});
  });
});
