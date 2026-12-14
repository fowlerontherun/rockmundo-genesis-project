import { describe,it,expect } from "vitest";
import { stageRankedRoster } from "./roster";
const rows=Array.from({length:200},(_,i)=>({artistKey:"artist-"+i,name:"Artist "+i,rank:i+1}));
const stage=(r=rows)=>stageRankedRoster(r,"https://example.com/ranking","2026-12-14");
describe("NPC roster",()=>{
 it("stages exactly 200 inactive artists",()=>{const result=stage();expect(result).toHaveLength(200);expect(result.every(a=>!a.enabled&&a.rights_status==="pending")).toBe(true);});
 it("rejects partial rankings",()=>expect(()=>stage(rows.slice(1))).toThrow());
 it("rejects duplicate identities",()=>expect(()=>stage([...rows.slice(0,199),{...rows[199],artistKey:rows[0].artistKey}])).toThrow());
 it("rejects duplicate ranks",()=>expect(()=>stage([...rows.slice(0,199),{...rows[199],rank:1}])).toThrow());
 it("rejects invalid provenance",()=>expect(()=>stageRankedRoster(rows,"https://example.com","2026-02-30")).toThrow());
});
