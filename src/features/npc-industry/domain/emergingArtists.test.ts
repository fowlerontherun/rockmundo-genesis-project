import {describe,it,expect} from "vitest";
import {planEmergingArtists,type RosterArtist} from "./emergingArtists";
const now=Date.UTC(2026,11,14);
const retired:RosterArtist={artistKey:"old",displayName:"Old Band",genre:"Rock",homeCountryCode:"GB",enabled:false,retiredAt:now-1};
const active:RosterArtist={...retired,artistKey:"active",enabled:true,retiredAt:null};
describe("emerging artist proposals",()=>{
 it("creates a low-skill fictional successor with preserved market and genre",()=>{const [a]=planEmergingArtists([retired],now);expect(a).toMatchObject({replacementFor:"old",genre:"Rock",homeCountryCode:"GB",enabled:false,rightsStatus:"pending",identityType:"fictional"});expect(a.currentSkill).toBeLessThan(a.maxSkill);expect(a.maxCareerDays).toBeGreaterThanOrEqual(5*365);expect(a.maxCareerDays).toBeLessThanOrEqual(45*365);});
 it("does not replace active artists or fill an empty roster",()=>{expect(planEmergingArtists([active],now)).toEqual([]);expect(planEmergingArtists([],now)).toEqual([]);});
 it("respects target including pending artists",()=>expect(planEmergingArtists([retired,{...active,enabled:false}],now,1)).toEqual([]));
 it("does not replace an artist twice",()=>expect(planEmergingArtists([retired,{...active,replacementFor:"old"}],now)).toEqual([]));
 it("limits batch size",()=>expect(planEmergingArtists([retired,{...retired,artistKey:"old2"}],now,200,1)).toHaveLength(1));
 it("repeats deterministically",()=>expect(planEmergingArtists([retired],now)).toEqual(planEmergingArtists([retired],now)));
 it("ignores future retirement dates",()=>expect(planEmergingArtists([{...retired,retiredAt:now+1}],now)).toEqual([]));
});
