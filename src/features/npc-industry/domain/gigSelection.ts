export interface GigMarket {countryCode:string;fans:number;popularity:number}
export interface VenueSlot {venueId:string;cityId:string;countryCode:string;capacity:number;startsAt:string;available:boolean;playerDemand:boolean;weeklySlots:number;weeklyNpcBookings:number}
export function selectNpcGig(market:GigMarket,fame:number,slots:readonly VenueSlot[],now:string){
 const timestamp=Date.parse(now);
 if(!Number.isFinite(timestamp)||!Number.isSafeInteger(market.fans)||market.fans<0||!Number.isFinite(market.popularity)||market.popularity<0||market.popularity>1||!Number.isFinite(fame)||fame<0||fame>10000)throw new Error("Invalid gig demand");
 const expected=Math.floor(market.fans*market.popularity*(.02+.08*fame/10000));
 if(expected<20)return null;
 const eligible=slots.filter(s=>s.countryCode===market.countryCode&&s.available&&!s.playerDemand&&s.capacity>0&&Number.isSafeInteger(s.capacity)&&Number.isSafeInteger(s.weeklySlots)&&Number.isSafeInteger(s.weeklyNpcBookings)&&s.weeklyNpcBookings>=0&&s.weeklyNpcBookings<Math.floor(s.weeklySlots*.2)&&Date.parse(s.startsAt)>=timestamp+48*3600000&&s.capacity>=expected*.5&&s.capacity<=expected*1.5);
 const ranked=eligible.sort((a,b)=>Math.abs(a.capacity-expected)-Math.abs(b.capacity-expected)||Date.parse(a.startsAt)-Date.parse(b.startsAt)||a.venueId.localeCompare(b.venueId));
 const slot=ranked[0];
 return slot?{...slot,expectedAttendance:Math.min(expected,slot.capacity)}:null;
}
