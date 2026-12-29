import { describe, expect, it } from "vitest";
import { resolveGigStageEquipment } from "../../../supabase/functions/_shared/live-setup";

const item = (id: string, equipment_type: string, condition_rating = 100, is_active = true) =>
  ({ id, equipment_type, quality_rating: 100, condition_rating, is_active });

describe("gig stage equipment coverage", () => {
  it("preserves a playable house baseline", () => {
    expect(resolveGigStageEquipment([], []).score).toBe(40);
  });
  it("rewards a balanced setup rather than duplicated lights or expensive extras", () => {
    const lights = [item("a", "moving_head"), item("b", "par_light"), item("c", "fog")];
    const rig = [...lights, item("pa", "pa_speaker"), item("mix", "mixer"), item("mon", "monitor")];
    expect(resolveGigStageEquipment(lights, []).score).toBe(49);
    expect(resolveGigStageEquipment(rig, []).score).toBe(100);
    expect(resolveGigStageEquipment(rig, []).coveredDepartments).toBe(4);
  });
  it("uses gig primary items instead of global active selections", () => {
    const rows = [item("pa", "pa_speaker"), item("mix", "mixer", 100, false)];
    const result = resolveGigStageEquipment(rows, [
      { band_stage_equipment_id: "mix", is_primary: true },
      { band_stage_equipment_id: "pa", is_primary: true, is_spare: true },
      { band_stage_equipment_id: "foreign", is_primary: true },
      { band_stage_equipment_id: "mix", is_primary: true },
    ]);
    expect(result.selectionMode).toBe("recorded_loadout");
    expect(result.selectedIds).toEqual(["mix"]);
    expect(result.departmentScores.audienceSound).toBe(40);
    expect(result.score).toBe(55);
  });
  it("retains fallback when the loadout has only personal or spare items", () => {
    const rows = [item("pa", "pa_speaker")];
    expect(resolveGigStageEquipment(rows, [{ is_primary: true }, { band_stage_equipment_id: "pa", is_spare: true, is_primary: true }]))
      .toEqual(resolveGigStageEquipment(rows, []));
  });
  it("makes a broken selected PA ineffective rather than nearly perfect", () => {
    const broken = resolveGigStageEquipment([item("pa", "pa_speaker", 0)], []);
    expect(broken.departmentScores.audienceSound).toBe(0);
    expect(broken.score).toBe(26);
    expect(resolveGigStageEquipment([item("pa", "pa_speaker")], []).score).toBeGreaterThan(broken.score);
  });
});
