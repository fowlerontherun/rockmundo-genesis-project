import { describe, expect, it } from "vitest";
import { worldNumber, matchesWorldSearch, cityDirectoryOrder, allowedBandId } from "./worldPresentation";
describe("world presentation", () => {
  it("preserves recorded zero but does not invent missing values", () => {
    expect(worldNumber(0,"%")).toBe("0%");
    expect(worldNumber(null,"%")).toBe("—");
    expect(worldNumber(NaN)).toBe("—");
    expect(worldNumber(4.5,"",1)).toBe("4.5");
  });
  it("matches existing city and directory fields", () => {
    expect(matchesWorldSearch(" concert hall ",["Venue","concert_hall",null])).toBe(true);
    expect(matchesWorldSearch("berlin",["Paris","France"])).toBe(false);
    expect(matchesWorldSearch(" ",[])).toBe(true);
  });
  it("sorts known city metrics before missing data without mutating input", () => {
    const cities = [{name:"Z",population:null},{name:"A",population:0},{name:"B",population:100}];
    expect(cityDirectoryOrder(cities,"population").map(c=>c.name)).toEqual(["B","A","Z"]);
    expect(cityDirectoryOrder(cities,"name").map(c=>c.name)).toEqual(["A","B","Z"]);
    expect(cities[0].name).toBe("Z");
  });
  it("rejects a selected band from another character", () => {
    expect(allowedBandId([{id:"a"},{id:"b"}],"b")).toBe("b");
    expect(allowedBandId([{id:"c"}],"b")).toBe("c");
    expect(allowedBandId([],"b")).toBeNull();
  });
});
