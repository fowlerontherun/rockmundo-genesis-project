import {describe,it,expect} from "vitest";
import {selectNpcGig,type VenueSlot} from "./gigSelection";
const market={countryCode:"GB",fans:10000,popularity:1};
const now="2026-12-14T00:00:00Z";
const slot:VenueSlot={venueId:"v",cityId:"c",countryCode:"GB",capacity:600,startsAt:"2026-12-17T20:00:00Z",available:true,playerDemand:false,weeklySlots:10,weeklyNpcBookings:0};
describe("NPC gig selection",()=>{
 it("matches capacity to regional fan demand",()=>expect(selectNpcGig(market,5000,[slot],now)?.expectedAttendance).toBe(600));
 it("protects player demand",()=>expect(selectNpcGig(market,5000,[{...slot,playerDemand:true}],now)).toBeNull());
 it("limits NPC slots to twenty percent",()=>expect(selectNpcGig(market,5000,[{...slot,weeklyNpcBookings:2}],now)).toBeNull());
 it("rejects occupied or oversized venues",()=>expect(selectNpcGig(market,5000,[{...slot,available:false},{...slot,capacity:100000}],now)).toBeNull());
 it("requires advance booking",()=>expect(selectNpcGig(market,5000,[{...slot,startsAt:"2026-12-15T20:00:00Z"}],now)).toBeNull());
 it("rejects other countries and no fans",()=>{expect(selectNpcGig(market,5000,[{...slot,countryCode:"US"}],now)).toBeNull();expect(selectNpcGig({...market,fans:0},5000,[slot],now)).toBeNull();});
});
