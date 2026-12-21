import { describe, expect, it } from "vitest";
import { acceptedContactPortrait, relationshipCount, relationshipEntityLabel } from "./relationshipPresentation";
describe("relationship presentation",()=>{
  it("only uses existing accepted contact portraits for the matching character",()=>{
    const rows=[{friendship:{status:"pending"},otherProfile:{id:"a",avatar_url:"pending"}},{friendship:{status:"accepted"},otherProfile:{id:"b",avatar_url:"actual"}},{friendship:{status:"removed"},otherProfile:{id:"c",avatar_url:"removed"}}];
    expect(acceptedContactPortrait(rows,"b")).toBe("actual");
    expect(acceptedContactPortrait(rows,"a")).toBeNull();
    expect(acceptedContactPortrait(rows,"c")).toBeNull();
    expect(acceptedContactPortrait(rows,"other")).toBeNull();
    expect(acceptedContactPortrait(rows,undefined)).toBeNull();
    expect(acceptedContactPortrait([],"b")).toBeNull();
  });
  it("keeps genuine zero distinct from unavailable contacts",()=>{
    expect(relationshipCount([],false,false)).toBe(0);
    expect(relationshipCount([1],true,false)).toBeNull();
    expect(relationshipCount([1],false,true)).toBeNull();
  });
  it("does not infer industry from a generic NPC type",()=>{
    expect(relationshipEntityLabel("npc")).toBe("NPC · industry unknown");
    expect(relationshipEntityLabel("player")).toBe("Player character");
    expect(relationshipEntityLabel("band")).toBe("Band");
  });
});
