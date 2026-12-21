import { QueryClient } from '@tanstack/react-query';
import { expect, it } from 'vitest';
import { appearanceKey } from './appearanceKey';

it('refreshes strict portraits on existing cosmetic invalidations without reusing partial stage data', async () => {
  const client = new QueryClient();
  const portrait = appearanceKey(['p'], true);
  const stage = appearanceKey(['p'], false);
  client.setQueryData(stage, 'partial');
  expect(client.getQueryData(portrait)).toBeUndefined();
  client.setQueryData(portrait, 'complete');
  await client.invalidateQueries({ queryKey: ['gig-player-appearances'] });
  expect(client.getQueryState(stage)?.isInvalidated).toBe(true);
  expect(client.getQueryState(portrait)?.isInvalidated).toBe(true);
  client.clear();
});
