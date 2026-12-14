import {describe,it,expect} from "vitest";
import {draftRelease} from "./releaseDraft";
const input={planKey:"test-plan",kind:"album" as const,skill:80,maxSkill:85,existingTitles:[]};
describe("NPC release drafts",()=>{
 it("generates deterministic albums with unique tracks",()=>{const a=draftRelease(input);expect(a).toEqual(draftRelease(input));expect(a.tracks.length).toBeGreaterThanOrEqual(8);expect(a.tracks.length).toBeLessThanOrEqual(12);expect(new Set(a.tracks.map(t=>t.title)).size).toBe(a.tracks.length);});
 it("generates a single",()=>expect(draftRelease({...input,kind:"single"}).tracks).toHaveLength(1));
 it("respects skill cap",()=>expect(draftRelease(input).tracks.every(t=>t.quality<=85)).toBe(true));
 it("avoids existing track titles",()=>{const a=draftRelease(input);const b=draftRelease({...input,existingTitles:a.tracks.map(t=>t.title)});expect(b.tracks.every(t=>!a.tracks.some(x=>x.title===t.title))).toBe(true);});
});
