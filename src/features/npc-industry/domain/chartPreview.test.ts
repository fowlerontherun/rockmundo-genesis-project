import {describe,it,expect} from "vitest";
import {npcChartCandidates} from "./chartPreview";
const row={songId:"npc-track",countryCode:"GB",date:"2026-12-14",units:10,streams:299,single:true};
describe("NPC chart candidates",()=>{
 it("uses national combined scoring",()=>expect(npcChartCandidates([row],"2026-12-14")[0].combinedScore).toBe(11));
 it("aggregates before conversion",()=>expect(npcChartCandidates([row,{...row,date:"2026-12-13",units:0,streams:1}],"2026-12-14")[0].combinedScore).toBe(12));
 it("uses seven inclusive days",()=>expect(npcChartCandidates([{...row,date:"2026-12-07"},row],"2026-12-14")[0].units).toBe(10));
 it("separates countries and single scope",()=>expect(npcChartCandidates([row,{...row,countryCode:"US",single:false}],"2026-12-14")).toHaveLength(3));
});
