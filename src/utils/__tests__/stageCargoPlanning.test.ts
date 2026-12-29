import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { planStageCargo, type CargoItem, type CargoVehicle } from "../stageCargoPlanning";

const item = (id: string, size_units: number | null, is_active = true, vehicle_id?: string): CargoItem =>
  ({ id, equipment_name: id, equipment_type: id, size_units, is_active, vehicle_id });
const van = (id: string, capacity_units: number, other: Partial<CargoVehicle> = {}): CargoVehicle =>
  ({ id, name: id, capacity_units, ...other });
const now = Date.parse("2026-12-29T12:00:00Z");

describe("stage cargo planning", () => {
  it("reads the deployed equipment columns without requiring saved vehicle assignments", () => {
    const page = readFileSync(resolve(process.cwd(), "src/pages/BandVehicles.tsx"), "utf8");
    const query = page.match(/\.from\("band_stage_equipment"\)\s*\.select\("([^"]+)"\)/);
    expect(query?.[1].split(",")).toEqual(["id", "equipment_name", "equipment_type", "size_units", "is_active", "quality_rating", "condition_rating"]);
    expect(page).toContain("Saved vehicle assignments are unavailable");
    const plan = planStageCargo([item("pa", 4), item("mixer", 3)], [van("a", 8)], now);
    expect(plan.fits).toBe(true);
    expect(plan.loads[0].used).toBe(7);
    expect(plan.reassigned).toEqual([]);
  });
  it("packs only selected stage equipment, not every owned item", () => {
    const result = planStageCargo([item("pa", 8), item("unused", 100, false)], [van("v", 10)], now);
    expect(result.selectedCount).toBe(1);
    expect(result.totalUnits).toBe(8);
    expect(result.fits).toBe(true);
  });
  it("does not assume combined fleet capacity means a single item fits", () => {
    const result = planStageCargo([item("pa", 15)], [van("a", 10), van("b", 10)], now);
    expect(result.totalCapacity).toBe(20);
    expect(result.unpacked.map(i => i.id)).toEqual(["pa"]);
    expect(result.fits).toBe(false);
  });
  it("excludes expired rentals, invalid capacity and broken vehicles", () => {
    const result = planStageCargo([item("pa", 3)], [
      van("expired", 20, { rental_end_date: "2026-12-29T12:00:00Z" }),
      van("broken", 20, { condition_percent: 0 }),
      van("unknown", NaN),
      van("usable", 5, { rental_end_date: "2026-12-30T12:00:00Z" }),
    ], now);
    expect(result.unavailableVehicles).toHaveLength(3);
    expect(result.loads.map(v => v.id)).toEqual(["usable"]);
    expect(result.fits).toBe(true);
  });
  it("excludes malformed condition values and cannot confirm a rental without a valid clock", () => {
    const result = planStageCargo([item("pa", 2)], [
      van("negative", 10, { condition_percent: -1 }),
      van("infinite", 10, { condition_percent: Infinity }),
      van("overfull", 10, { condition_percent: 101 }),
      van("unknown", 10, { condition_percent: NaN }),
      van("rental", 10, { rental_end_date: "2026-12-30T12:00:00Z" }),
      van("owned", 5, { condition_percent: 100 }),
    ], NaN);
    expect(result.unavailableVehicles.map(v => v.id)).toEqual(["negative","infinite","overfull","unknown","rental"]);
    expect(result.loads.map(v => v.id)).toEqual(["owned"]);
    expect(result.totalCapacity).toBe(5);
    expect(result.fits).toBe(true);
  });
  it("preserves a valid vehicle assignment where possible without mutating input", () => {
    const items = [item("pa", 4, true, "b"), item("mixer", 4, true, "b")];
    const result = planStageCargo(items, [van("a", 5), van("b", 5)], now);
    expect(result.loads.map(v => v.used)).toEqual([4, 4]);
    expect(result.reassigned).toHaveLength(1);
    expect(items.every(i => i.vehicle_id === "b")).toBe(true);
  });
  it("keeps zero size legitimate but reports missing size instead of inventing it", () => {
    const result = planStageCargo([item("zero", 0), item("unknown", null)], [van("a", 1)], now);
    expect(result.totalUnits).toBe(0);
    expect(result.unknownSize.map(i => i.id)).toEqual(["unknown"]);
    expect(result.fits).toBe(false);
  });
  it("keeps house-only bands playable and flags a rig without transport", () => {
    expect(planStageCargo([], [], now).fits).toBe(true);
    expect(planStageCargo([item("pa", 1)], [], now).fits).toBe(false);
  });
  it("uses the best item per type for an automatic setup", () => {
    const rows = [
      { ...item("old", 50, false), equipment_type: "pa", quality_rating: 40 },
      { ...item("new", 4, false), equipment_type: "pa", quality_rating: 90 },
    ];
    const result = planStageCargo(rows, [van("v", 5)], now);
    expect(result.selectionMode).toBe("automatic");
    expect(result.loads[0].items.map(i => i.id)).toEqual(["new"]);
    expect(result.fits).toBe(true);
  });
});
