export interface TicketInput {
 capacity:number; expectedAttendance:number; fame:number; price:number; referencePrice:number;
 onSaleAt:string; startsAt:string; now:string; sold:number;
 genreMultiplier:number; promotionMultiplier:number; fatigueMultiplier:number;
}
export function npcTicketSales(i:TicketInput){
 const start=Date.parse(i.startsAt),sale=Date.parse(i.onSaleAt),now=Date.parse(i.now);
 if(![start,sale,now].every(Number.isFinite)||sale>=start||
 !Number.isSafeInteger(i.capacity)||i.capacity<1||!Number.isSafeInteger(i.expectedAttendance)||i.expectedAttendance<0||i.expectedAttendance>i.capacity||
 !Number.isSafeInteger(i.sold)||i.sold<0||i.sold>i.capacity||!Number.isFinite(i.fame)||i.fame<0||i.fame>10000||
 !Number.isFinite(i.price)||i.price<0||i.price>10000||!Number.isFinite(i.referencePrice)||i.referencePrice<=0||
 ![i.genreMultiplier,i.promotionMultiplier,i.fatigueMultiplier].every(x=>Number.isFinite(x)&&x>=0&&x<=1.5))throw new Error("Invalid ticket input");
 const priceFactor=Math.min(1.5,Math.pow(Math.max(.25,i.price/i.referencePrice),-.65));
 const target=Math.min(i.capacity,Math.floor(i.expectedAttendance*priceFactor*i.genreMultiplier*i.promotionMultiplier*i.fatigueMultiplier));
 const progress=Math.max(0,Math.min(1,(now-sale)/(start-sale)));
 const exponent=1.4-1.05*i.fame/10000;
 const cumulative=Math.floor(target*Math.pow(progress,exponent));
 const ticketsSold=Math.max(i.sold,cumulative);
 return {target:Math.max(i.sold,target),ticketsSold,newTickets:ticketsSold-i.sold, grossTicketValue:ticketsSold*i.price};
}
