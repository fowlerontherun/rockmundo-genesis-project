import { atlasRouteCoordinates } from '../atlasRoute';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const map = readFileSync('src/components/map/InteractiveWorldMap.tsx', 'utf8');
const atlas = readFileSync('src/components/map/WorldAtlas.tsx', 'utf8');
const wizard = readFileSync('src/hooks/useTourWizard.ts', 'utf8');
const manager = readFileSync('src/pages/TourManager.tsx', 'utf8');

describe('World Atlas tour integration contract', () => {
  it('passes unfiltered city coordinates to the globe while filtering visible pins', () => {
    expect(atlas).toContain('routeCities={cities}');
    expect(map).toContain('const routeSource = routeCities ?? cities');
    expect(map).toContain('atlasRouteCoordinates(routeSource, routeCityIds)');
    expect(atlas).toContain('atlasRouteCoordinates(cities, plannedStops)');
    const cities = [
      { id: 'a', latitude: 10, longitude: 25 },
      { id: 'hidden', latitude: 0, longitude: -10 },
      { id: 'b', latitude: 55, longitude: 60 },
    ];
    expect(atlasRouteCoordinates(cities, ['b', 'hidden', 'a'])).toEqual([[60, 55], [-10, 0], [25, 10]]);
    expect(map).toContain("activeMap.off('style.load', updateRoute)");
  });

  it.each([null, NaN, Infinity, 91])('never draws through an invalid middle stop (%s)', latitude => {
    const cities = [
      { id: 'a', latitude: 10, longitude: 25 },
      { id: 'invalid', latitude, longitude: 0 },
      { id: 'b', latitude: 55, longitude: 60 },
    ];
    expect(atlasRouteCoordinates(cities, ['a', 'invalid', 'b'])).toEqual([]);
    expect(atlasRouteCoordinates(cities, ['a', 'missing', 'b'])).toEqual([]);
  });

  it('does not silently drop unbookable map stops', () => {
    expect(wizard).toContain('findUnmatchedRouteStops(routeCityIds, venueMatches)');
    expect(wizard).toContain('missingRouteCityIds.length === 0');
    expect(wizard).toContain('routeCitiesLoading || venuesLoading');
  });

  it('clears a previously imported route when creating a regular tour', () => {
    expect(manager).toContain('setDraftRouteCityIds([]); setWizardOpen(true);');
    expect(manager).toContain('if (!open) setDraftRouteCityIds([])');
  });
});
