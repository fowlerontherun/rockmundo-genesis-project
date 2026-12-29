import { describe, expect, it } from "vitest";
import { getVenueStagePowerBudgetKw, resolveGigStageEquipment } from "../../../supabase/functions/_shared/live-setup";

const item = (id: string, equipment_type: string, is_active = true) =>
  ({ id, equipment_type, is_active, quality_rating: 100, condition_rating: 100 });

describe("gig stage power compatibility", () => {
  it("uses bounded venue capacity bands, not legacy electrical ratings", () => {
    expect([150, 151, 500, 501, 1501, 5001, 20001, 60001].map(getVenueStagePowerBudgetKw))
      .toEqual([5, 15, 15, 35, 60, 150, 350, 500]);
    expect(getVenueStagePowerBudgetKw(null)).toBeNull();
    expect(getVenueStagePowerBudgetKw(NaN)).toBeNull();
    expect(getVenueStagePowerBudgetKw(0)).toBeNull();
  });

  it("does not penalise a compatible rig", () => {
    const rig = [item("pa", "pa_speaker"), item("mix", "mixer"), item("mon", "monitor"), item("light", "moving_head")];
    const result = resolveGigStageEquipment(rig, [], 150);
    expect(result.power.estimatedDrawKw).toBe(4.6);
    expect(result.power.effectiveness).toBe(1);
    expect(result.score).toBe(100);
  });

  it("reduces the actual equipment score when the same rig overloads a small venue", () => {
    const rig = [item("pa", "line_array"), item("mix", "mixer"), item("mon", "monitor"), item("light", "moving_head")];
    const small = resolveGigStageEquipment(rig, [], 150);
    const large = resolveGigStageEquipment(rig, [], 500);
    expect(small.power.estimatedDrawKw).toBe(8.1);
    expect(small.power.overloaded).toBe(true);
    expect(small.power.utilisationPercent).toBe(162);
    expect(small.score).toBe(62);
    expect(large.score).toBe(100);
    expect(large.power.overloaded).toBe(false);
  });

  it("does not count spare, duplicate, unselected or foreign loadout items", () => {
    const inventory = [item("pa", "pa_speaker"), item("spare", "line_array"), item("unused", "moving_head")];
    const result = resolveGigStageEquipment(inventory, [
      { band_stage_equipment_id: "pa", is_primary: true },
      { band_stage_equipment_id: "pa", is_primary: true },
      { band_stage_equipment_id: "spare", is_primary: true, is_spare: true },
      { band_stage_equipment_id: "foreign", is_primary: true },
    ], 100);
    expect(result.power.estimatedDrawKw).toBe(2.5);
    expect(result.power.overloaded).toBe(false);
  });

  it("counts physical duplicates selected for a show and keeps house departments separate", () => {
    const result = resolveGigStageEquipment([item("a", "line_array"), item("b", "line_array")], [], 150);
    expect(result.power.estimatedDrawKw).toBe(12);
    expect(result.departmentScores.audienceSound).toBe(42);
    expect(result.departmentScores.mixing).toBe(40);
  });

  it("preserves the starter baseline and avoids fictional penalties when venue capacity is unavailable", () => {
    expect(resolveGigStageEquipment([], [], 100).score).toBe(40);
    const result = resolveGigStageEquipment([item("pa", "line_array"), item("legacy", "unclassified")], [], null);
    expect(result.power.budgetKw).toBeNull();
    expect(result.power.unknownItemCount).toBe(1);
    expect(result.power.estimatedDrawKw).toBe(6.25);
    expect(result.power.effectiveness).toBe(1);
    expect(result.score).toBe(61);
  });
});
