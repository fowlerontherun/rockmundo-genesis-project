import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const sql = readFileSync(
  new URL('../supabase/migrations/20261201144751_notify_restored_vip_trial_users.sql', import.meta.url),
  'utf8',
);

test('one account-wide notice per eligible repaired trial account', () => {
  assert.match(sql, /SELECT DISTINCT\s+audit\.corrected_user_id,\s+NULL::uuid/);
  assert.match(sql, /FROM public\.vip_trial_identity_repair_audit audit/);
  assert.match(sql, /JOIN auth\.users account ON account\.id = audit\.corrected_user_id/);
  assert.match(sql, /v\.user_id = audit\.corrected_user_id/);
  assert.match(sql, /v\.subscription_type = 'trial'/);
  assert.match(sql, /v\.status = 'active'/);
  assert.match(sql, /v\.expires_at > now\(\)/);
});

test('notice is deduplicated and safely routes to Today', () => {
  assert.match(sql, /'event_key', 'server:vip_trial_restored:20261201'/);
  assert.match(sql, /ON CONFLICT DO NOTHING/);
  assert.match(sql, /'\/home'/);
  assert.doesNotMatch(sql, /\bUPDATE\s+public\.vip_subscriptions\b/i);
  assert.doesNotMatch(sql, /\bDELETE\b/i);
});
