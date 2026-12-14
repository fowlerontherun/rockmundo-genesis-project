import { describe, expect, it } from "vitest";
import { gigIdsInChat } from "./ChatGigShare";
const id = "12345678-1234-1234-1234-123456789abc";
describe("gig sharing", () => {
 it("accepts spectator links", () => expect(gigIdsInChat("Come along /gigs/live?gig=" + id)).toEqual([id]));
 it("rejects performer and external URLs", () => expect(gigIdsInChat("/performance/gig/" + id + " https://example.com/gigs/live?gig=" + id)).toEqual([]));
 it("deduplicates", () => expect(gigIdsInChat(("/gigs/live?gig=" + id + " ").repeat(2))).toEqual([id]));
});
