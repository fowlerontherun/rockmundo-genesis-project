import { describe, expect, it } from "vitest";
import { finaleBowPitch, stageTravelYaw, finaleAcknowledgement, finalePresentation } from "./finalePose";
describe("finale pose", () => {
  it("starts and ends upright with a bounded bow", () => {
    expect(finaleBowPitch(0, false, false)).toBe(0);
    expect(finaleBowPitch(.575, false, false)).toBeCloseTo(.28);
    expect(finaleBowPitch(1, false, false)).toBeCloseTo(0);
  });
  it("respects reduced motion and stationary instruments", () => {
    expect(finaleBowPitch(.575, true, false)).toBe(0);
    expect(finaleBowPitch(.575, false, true)).toBe(0);
  });
  it("faces backstage while retaining television limits", () => {
    expect(stageTravelYaw(0, -1, false, 0)).toBeCloseTo(Math.PI);
    expect(stageTravelYaw(0, -1, true, 0)).toBeCloseTo(.72);
    expect(stageTravelYaw(0, 0, false, 1)).toBe(1);
  });
});

describe('shared finale ceremony',()=>{
  const pose=(p:number,role='vocals',fixed=false)=>finaleAcknowledgement(p,role,fixed,false);
  it('greets, bows together and salutes before leaving',()=>{
    expect(pose(.13).wave).toBeGreaterThan(.9);
    expect(pose(.13,'drums',true).stickRaise).toBeGreaterThan(.5);
    expect(pose(.52).bow).toBeCloseTo(.34);
    expect(pose(.52,'guitar').bow).toBeCloseTo(.22);
    expect(pose(.52,'drums',true).bow).toBeCloseTo(.085);
    expect(pose(.52).wave).toBe(0);
    expect(pose(.52,'drums',true).stickRaise).toBe(0);
    expect(pose(.88).wave).toBeGreaterThan(.9);
    expect(pose(1)).toEqual({bow:0,nod:0,wave:0,stickRaise:0});
  });
  it('preserves reduced motion and chooses a wide view for the ensemble bow',()=>{
    expect(finaleAcknowledgement(.52,'vocals',false,true)).toEqual({bow:0,nod:0,wave:0,stickRaise:0});
    expect(finalePresentation(.13,false).wide).toBe(false);
    expect(finalePresentation(.52,false)).toEqual({warmth:1,wide:true});
    expect(finalePresentation(.88,false).wide).toBe(false);
    expect(finalePresentation(.52,true)).toEqual({warmth:0,wide:true});
  });
});
