import {describe,it,expect} from "vitest";
import {npcTicketSales,type TicketInput} from "./ticketSales";
const base:TicketInput={capacity:1000,expectedAttendance:800,fame:5000,price:20,referencePrice:20,onSaleAt:"2026-12-14T00:00:00Z",startsAt:"2026-12-24T00:00:00Z",now:"2026-12-19T00:00:00Z",sold:0,genreMultiplier:1,promotionMultiplier:1,fatigueMultiplier:1};
describe("NPC tickets",()=>{
 it("sells more quickly for famous artists",()=>expect(npcTicketSales({...base,fame:10000}).ticketsSold).toBeGreaterThan(npcTicketSales({...base,fame:0}).ticketsSold));
 it("reduces demand for higher prices",()=>expect(npcTicketSales({...base,price:40}).target).toBeLessThan(npcTicketSales(base).target));
 it("caps total tickets at capacity",()=>expect(npcTicketSales({...base,price:1,promotionMultiplier:1.5,now:base.startsAt}).ticketsSold).toBe(1000));
 it("never removes sold tickets",()=>expect(npcTicketSales({...base,sold:900,price:100}).ticketsSold).toBe(900));
 it("does not duplicate cumulative sales on retry",()=>{const a=npcTicketSales(base);expect(npcTicketSales({...base,sold:a.ticketsSold}).newTickets).toBe(0);});
 it("has zero sales before launch",()=>expect(npcTicketSales({...base,now:"2026-12-13T00:00:00Z"}).ticketsSold).toBe(0));
 it("models audience fatigue",()=>expect(npcTicketSales({...base,fatigueMultiplier:.5}).target).toBeLessThan(npcTicketSales(base).target));
 it("rejects invalid capacity",()=>expect(()=>npcTicketSales({...base,sold:1001})).toThrow());
});
