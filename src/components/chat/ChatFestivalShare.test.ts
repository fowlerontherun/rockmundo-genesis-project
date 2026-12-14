import { describe, expect, it } from "vitest";
import { festivalSlugsInChat } from "./ChatFestivalShare";
describe("festival sharing", () => {
 it("accepts public company links", () => expect(festivalSlugsInChat("Join /world/festivals/summer-rock")).toEqual(["summer-rock"]));
 it("rejects private management paths and external URLs", () => expect(festivalSlugsInChat("/festival-company/private https://example.com/world/festivals/summer-rock")).toEqual([]));
 it("deduplicates and limits cards", () => expect(festivalSlugsInChat("/world/festivals/a /world/festivals/a /world/festivals/b /world/festivals/c")).toEqual(["a","b"]));
});
