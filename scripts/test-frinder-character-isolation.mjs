import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const source = readFileSync(new URL('../src/features/relationships/Frinder.tsx', import.meta.url), 'utf8');
test('both decks remount on character switch', () => {
  assert.match(source, /<PlayerDeck key=\{profileId\} profileId=\{profileId\}/);
  assert.match(source, /<NpcDeck key=\{profileId\} profileId=\{profileId\}/);
});
test('joined player can update preference through existing membership RPC', () => {
  assert.match(source, /Change favourite activity/);
  assert.match(source, /value=\{state\.interest \?\? "Gigs"\}/);
  assert.match(source, /onChange=\{e=>send\("join_adult",undefined,e\.target\.value\)\}/);
});
