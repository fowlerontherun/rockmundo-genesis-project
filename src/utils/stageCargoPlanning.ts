import { resolveBandEquipmentLiveSetup, type BandEquipmentLiveSetupItem } from "./liveSetup";

export interface CargoItem extends BandEquipmentLiveSetupItem {
  id: string;
  equipment_name: string;
  size_units?: number | null;
  vehicle_id?: string | null;
}
export interface CargoVehicle {
  id: string;
  name: string;
  capacity_units?: number | null;
  rental_end_date?: string | null;
  condition_percent?: number | null;
}
const validUnits = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;

export function planStageCargo(items: CargoItem[], vehicles: CargoVehicle[], asOf: number) {
  const selected = resolveBandEquipmentLiveSetup(items);
  const selectedIds = new Set(selected.selectedIds);
  const rig = items.filter(item => selectedIds.has(item.id));
  const unavailableVehicles = vehicles.filter(v =>
    !validUnits(v.capacity_units) ||
    (v.condition_percent != null && (!Number.isFinite(v.condition_percent) || v.condition_percent <= 0 || v.condition_percent > 100)) ||
    (v.rental_end_date != null && (!Number.isFinite(asOf) || !Number.isFinite(Date.parse(v.rental_end_date)) || Date.parse(v.rental_end_date) <= asOf)));
  const excluded = new Set(unavailableVehicles.map(v => v.id));
  const loads = vehicles.filter(v => !excluded.has(v.id)).map(v => ({
    id: v.id, name: v.name, capacity: v.capacity_units as number, used: 0,
    items: [] as CargoItem[],
  }));
  const unknownSize = rig.filter(item => !validUnits(item.size_units));
  const unpacked: CargoItem[] = [];
  const reassigned: CargoItem[] = [];
  const known = rig.filter(item => validUnits(item.size_units))
    .sort((a, b) => b.size_units! - a.size_units! || a.id.localeCompare(b.id));
  // Planning only: pack largest items first, prefer a recorded vehicle if it
  // has room, then choose the tightest remaining fit. No inventory is moved.
  for (const item of known) {
    const size = item.size_units!;
    const eligible = loads.filter(v => v.capacity - v.used >= size);
    const vehicle = eligible.find(v => v.id === item.vehicle_id) ??
      eligible.sort((a, b) => (a.capacity - a.used) - (b.capacity - b.used) || a.id.localeCompare(b.id))[0];
    if (!vehicle) {
      unpacked.push(item);
      continue;
    }
    vehicle.used += size;
    vehicle.items.push(item);
    if (item.vehicle_id && item.vehicle_id !== vehicle.id) reassigned.push(item);
  }
  return {
    selectionMode: selected.selectionMode,
    selectedCount: rig.length,
    totalUnits: known.reduce((sum, item) => sum + item.size_units!, 0),
    totalCapacity: loads.reduce((sum, v) => sum + v.capacity, 0),
    loads, unpacked, unknownSize, unavailableVehicles, reassigned,
    // A heuristic failure is not proof that no packing arrangement exists.
    fits: unpacked.length === 0 && unknownSize.length === 0,
  };
}
