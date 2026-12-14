import { describe,it,expect } from "vitest";
import { achievementIdsInChat } from "./ChatAchievementShare";
const id="12345678-1234-1234-1234-123456789abc";
describe("achievement share references",()=>{
 it("recognizes earned record identifiers",()=>expect(achievementIdsInChat("Unlocked [achievement:"+id+"]")).toEqual([id]));
 it("rejects malformed references",()=>expect(achievementIdsInChat("[achievement:Road Warrior]")).toEqual([]));
 it("deduplicates references",()=>expect(achievementIdsInChat(("[achievement:"+id+"] ").repeat(3))).toEqual([id]));
});
