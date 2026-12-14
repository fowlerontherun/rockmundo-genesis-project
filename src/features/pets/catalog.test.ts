import { describe, expect, it } from "vitest";
import { PET_BREEDS, plannedLifespanDays } from "./catalog";
describe("animal kingdom catalog candidates", () => {
  it("has 50 unique stable identifiers across five species", () => {
    expect(PET_BREEDS).toHaveLength(50);
    expect(new Set(PET_BREEDS.map(b=>b.id)).size).toBe(50);
    expect(new Set(PET_BREEDS.map(b=>b.species)).size).toBe(5);
  });
  it("has valid lifespan intervals and species-prefixed keys", () => {
    for(const breed of PET_BREEDS){
      expect(breed.id.startsWith(breed.species+":")).toBe(true);
      const [min,max]=plannedLifespanDays(breed);
      expect(min).toBeGreaterThan(0);
      expect(max).toBeGreaterThanOrEqual(min);
    }
  });
  it("retains longer cat than hamster lifespans", () => {
    const cat=PET_BREEDS.find(b=>b.id==="cat:domestic-shorthair")!;
    const hamster=PET_BREEDS.find(b=>b.id==="hamster:syrian")!;
    expect(plannedLifespanDays(cat)).toEqual([1440,2160]);
    expect(plannedLifespanDays(hamster)).toEqual([240,360]);
  });
});
