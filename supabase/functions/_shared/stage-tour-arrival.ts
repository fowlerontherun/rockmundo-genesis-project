export interface SelectedStageGear {
  id: string;
  equipment_name?: string | null;
}
export interface PlannedTourGear {
  equipment_id?: string | null;
  equipment_source?: string | null;
  is_spare?: boolean | null;
  in_transit?: boolean | null;
  current_city_id?: string | null;
}
export type PlannedArrivalStatus = 'unplanned' | 'ambiguous' | 'in_transit' | 'other_city' | 'reported_in_city' | 'location_unknown';

/** The Tour HQ plan is editable by band managers. These are advisory
 * classifications, never verified arrivals or inputs to authoritative scoring. */
export function assessStageTourArrival(
  selected: SelectedStageGear[],
  manifest: PlannedTourGear[],
  venueCityId: string | null | undefined,
) {
  const byItem = new Map<string, PlannedTourGear[]>();
  for (const row of manifest) {
    if (row.equipment_source !== 'band' || !row.equipment_id || row.is_spare) continue;
    const matches = byItem.get(row.equipment_id) ?? [];
    matches.push(row);
    byItem.set(row.equipment_id, matches);
  }
  const items = selected.map(item => {
    const matches = byItem.get(item.id) ?? [];
    let status: PlannedArrivalStatus;
    if (!matches.length) status = 'unplanned';
    else if (matches.length !== 1) status = 'ambiguous';
    else if (matches[0].in_transit === true) status = 'in_transit';
    else if (!matches[0].current_city_id || !venueCityId) status = 'location_unknown';
    else if (matches[0].current_city_id !== venueCityId) status = 'other_city';
    else status = 'reported_in_city';
    return { id: item.id, name: item.equipment_name || 'Stage equipment', status };
  });
  return {
    source: 'editable_tour_plan' as const,
    verified: false as const,
    items,
    reportedInCityCount: items.filter(item => item.status === 'reported_in_city').length,
    requiresReviewCount: items.filter(item => item.status !== 'reported_in_city').length,
  };
}
