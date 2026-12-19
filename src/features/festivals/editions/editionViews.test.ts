import { describe, expect, it } from "vitest";
import { currentFestivalEdition, previousFestivalResults } from "./editionViews";
import type { FestivalCompanyEdition } from "./repository";

const edition = (id: string, year: number, editable: boolean, status = "planning") =>
  ({ festivalEditionId: id, editionYear: year, editable, status } as FestivalCompanyEdition);

describe("simplified festival edition views", () => {
  it("shows just one current event, preferring live over a planning edition", () => {
    const items = [edition("draft", 4, true), edition("live", 5, true, "live"), edition("past", 3, false, "completed")];
    expect(currentFestivalEdition(items)?.festivalEditionId).toBe("live");
    expect(items.map(item => item.festivalEditionId)).toEqual(["draft", "live", "past"]);
  });
  it("continues the earliest available planning year if nothing is live", () => {
    expect(currentFestivalEdition([edition("later", 5, true), edition("next", 4, true)])?.festivalEditionId).toBe("next");
  });
  it("only returns read-only results up to the current game year, newest first", () => {
    expect(previousFestivalResults([edition("old", 1, false), edition("recent", 3, false), edition("current", 4, true), edition("future", 6, false)], 4).map(item => item.festivalEditionId)).toEqual(["recent", "old"]);
  });
  it("does not invent a current edition when only results exist", () => {
    expect(currentFestivalEdition([edition("past", 3, false)])).toBeNull();
  });
});