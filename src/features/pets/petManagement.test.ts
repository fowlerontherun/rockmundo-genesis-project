import { describe,it,expect,vi } from "vitest";
import { normalizePetName,prepareAdoptionRequest,petBreedLabel } from "./petManagement";
describe("pet management",()=>{
  it("normalizes names with matching database character limits",()=>{
    expect(normalizePetName("  Bowie  ")).toBe("Bowie");
    expect(normalizePetName("🐹".repeat(40))).toBe("🐹".repeat(40));
    for(const name of ["","   ","x".repeat(41),"🐹".repeat(41),"bad\nname","bad\tname"]) expect(normalizePetName(name)).toBeNull();
  });
  it("retains the request ID for identical adoption retries",()=>{
    const newId=vi.fn().mockReturnValueOnce("first").mockReturnValueOnce("second");
    const a=prepareAdoptionRequest(null,"hamster:syrian"," Bowie ",newId);
    expect(prepareAdoptionRequest(a,"hamster:syrian","Bowie",newId)).toBe(a);
    expect(newId).toHaveBeenCalledTimes(1);
    expect(prepareAdoptionRequest(a,"hamster:syrian","Ziggy",newId).requestId).toBe("second");
  });
  it("rejects invalid names and catalogue IDs before sending",()=>{
    const newId=vi.fn();
    expect(()=>prepareAdoptionRequest(null,"missing","Bowie",newId)).toThrow();
    expect(()=>prepareAdoptionRequest(null,"hamster:syrian","",newId)).toThrow();
    expect(newId).not.toHaveBeenCalled();
    expect(petBreedLabel("hamster:syrian")).toBe("Syrian Hamster");
    expect(petBreedLabel("missing")).toBe("Unknown breed");
  });
});
