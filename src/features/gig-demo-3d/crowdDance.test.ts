import {describe,expect,it} from 'vitest';
import {crowdDance,crowdDanceStyle,ordinaryCrowdDance} from './crowdDance';

describe('individual concert crowd dancing',()=>{
  it('assigns genre-specific movement priorities',()=>{
    const heavy=crowdDanceStyle('Heavy Metal'),quiet=crowdDanceStyle('Acoustic Folk'),dance=crowdDanceStyle('Electronic Dance'),indie=crowdDanceStyle('Britpop');
    expect(heavy.nod).toBeGreaterThan(dance.nod);
    expect(dance.sway).toBeGreaterThan(heavy.sway);
    expect(quiet.bounce).toBeLessThan(indie.bounce);
    expect(dance.bounce).toBeGreaterThan(indie.bounce);
  });
  it('varies participation across identities, preserves replay determinism and keeps movement bounded',()=>{
    const style=crowdDanceStyle('Rock');
    const identities=Array.from({length:20},(_,i)=>i/19);
    const sample=identities.map(id=>crowdDance(8,id,1,style,true));
    expect(sample.some(pose=>pose.lift>0)).toBe(true);
    expect(sample.some(pose=>pose.lift===0&&pose.pitch===0)).toBe(true);
    expect(sample).toEqual(identities.map(id=>crowdDance(8,id,1,style,true)));
    for(let time=0;time<24;time+=.125)for(const id of identities){
      const pose=crowdDance(time,id,1,style,true);
      expect(Math.abs(pose.pitch)).toBeLessThanOrEqual(.105);
      expect(Math.abs(pose.roll)).toBeLessThanOrEqual(.065);
      expect(pose.lift).toBeGreaterThanOrEqual(0);
      expect(pose.lift).toBeLessThanOrEqual(.095);
    }
  });
  it('returns neutral movement when disabled, silent or given invalid time',()=>{
    const style=crowdDanceStyle('Pop'),neutral={pitch:0,roll:0,lift:0};
    expect(crowdDance(8,.5,1,style,false)).toEqual(neutral);
    expect(crowdDance(8,.5,0,style,true)).toEqual(neutral);
    expect(crowdDance(NaN,.5,1,style,true)).toEqual(neutral);
  });
  it('preserves explicit crowd reactions and television choreography',()=>{
    for(const reaction of ['bounce','dance','auto'])expect(ordinaryCrowdDance(reaction)).toBe(true);
    for(const reaction of ['jump','mosh','wave','phone_lights','applause','still','disperse','singalong','cheer','roar','tv_loud'])expect(ordinaryCrowdDance(reaction)).toBe(false);
  });
});
