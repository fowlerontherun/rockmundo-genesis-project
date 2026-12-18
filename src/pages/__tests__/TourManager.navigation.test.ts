import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync('src/pages/TourManager.tsx', 'utf8');

describe('Tour Manager simplified navigation', () => {
  it('exposes three task-focused sections instead of six separate tour tabs', () => {
    const tabValues = [...source.matchAll(/<SummaryTab tab="([^"]+)"/g)].map(match => match[1]);
    expect(tabValues).toEqual(['my-tours', 'explore', 'play-together']);
    expect(source).toContain('requestedTab === "play-together"');
    for (const value of tabValues) {
      expect(source).toContain(`<TabsContent value="${value}"`);
    }
  });

  it('defers atlas and other-tour queries until Explore is selected', () => {
    expect(source.match(/enabled: tourTab === "explore"/g)).toHaveLength(2);
    expect(source).toContain('Tour revenue & fame');
  });

  it('keeps all tour statuses, the map, booking entry points and support access', () => {
    for (const label of [
      'Current tours', 'Upcoming tours', 'Tour history',
      'WorldAtlas', 'Other bands on tour', 'Create Tour',
      'SupportMarketplacePanel', 'BookedTourSupportDialog',
    ]) {
      expect(source).toContain(label);
    }
    expect(source).toContain('myToursError');
    expect(source).toContain('retryMyTours()');
    expect(source).toContain('otherToursError');
    expect(source).toContain('retryOtherTours()');
  });
});
