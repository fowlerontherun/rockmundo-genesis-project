import { describe, expect, it } from "vitest";
import { assessStageTourArrival } from "../../../supabase/functions/_shared/stage-tour-arrival";

const gear = { id: "pa", equipment_name: "PA" };
const row = { equipment_id: "pa", equipment_source: "band", is_spare: false, in_transit: false, current_city_id: "venue-city" };
describe("stage tour arrival advisory", () => {
  it("does not certify a manager-reported location as a delivery", () => {
    const result = assessStageTourArrival([gear], [row], "venue-city");
    expect(result.verified).toBe(false);
    expect(result.items[0].status).toBe("reported_in_city");
    expect(result.reportedInCityCount).toBe(1);
  });
  it("flags transit even if the planned city matches", () => {
    expect(assessStageTourArrival([gear], [{ ...row, in_transit: true }], "venue-city").items[0].status).toBe("in_transit");
  });
  it("distinguishes a different city from missing location", () => {
    expect(assessStageTourArrival([gear], [row], "other").items[0].status).toBe("other_city");
    expect(assessStageTourArrival([gear], [row], null).items[0].status).toBe("location_unknown");
    expect(assessStageTourArrival([gear], [{ ...row, current_city_id: null }], "venue-city").items[0].status).toBe("location_unknown");
  });
  it("ignores spare, personal, rental and unrelated manifest entries", () => {
    const result = assessStageTourArrival([gear], [
      { ...row, is_spare: true },
      { ...row, equipment_source: "personal" },
      { ...row, equipment_source: "rental" },
      { ...row, equipment_id: "unrelated" },
    ], "venue-city");
    expect(result.items[0].status).toBe("unplanned");
    expect(result.requiresReviewCount).toBe(1);
  });
  it("never chooses between duplicate manifest entries", () => {
    const result = assessStageTourArrival([gear], [row, { ...row, in_transit: true }], "venue-city");
    expect(result.items[0].status).toBe("ambiguous");
  });
  it("keeps house-only setups free of false warnings", () => {
    expect(assessStageTourArrival([], [row], "venue-city").requiresReviewCount).toBe(0);
  });
});
