import {describe,it,expect} from "vitest";
import {rankCombinedChart,type Candidate} from "./combinedChartRanking";
const edition={country:"United Kingdom",scope:"single" as const,chartDate:"2026-12-14",metric:"combined" as const};
const player:Candidate={...edition,id:"p",source:"player",streams:300,combinedScore:100};
const npc:Candidate={...player,id:"n",source:"npc",combinedScore:90};
describe("combined chart preview",()=>{
 it("ranks higher player score first",()=>expect(rankCombinedChart([npc,player],edition).map(x=>x.id)).toEqual(["p","n"]));
 it("allows NPCs to win on merit",()=>expect(rankCombinedChart([player,{...npc,combinedScore:101}],edition)[0].source).toBe("npc"));
 it("excludes NPC rewards",()=>expect(rankCombinedChart([npc,player],edition).map(x=>x.eligibleForPlayerRewards)).toEqual([true,false]));
 it("isolates editions",()=>expect(rankCombinedChart([player,{...npc,country:"Japan"},{...npc,chartDate:"2026-12-13"}],edition)).toHaveLength(1));
 it("uses streaming metric when selected",()=>expect(rankCombinedChart([player,{...npc,streams:301}],{...edition,metric:"streaming"})[0].source).toBe("npc"));
 it("rejects duplicate identities and retains separate namespaces",()=>{expect(()=>rankCombinedChart([player,player],edition)).toThrow();expect(rankCombinedChart([player,{...npc,id:player.id}],edition)).toHaveLength(2);});
});
