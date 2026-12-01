import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const sql = readFileSync(
  new URL('../supabase/migrations/20261201153001_grant_courtesy_vip_trial_minimum_30_days.sql', import.meta.url),
  'utf8',
);

test('courtesy applies only to repaired, currently active free trials', () => {
  assert.match(sql, /FROM public\.vip_trial_identity_repair_audit/);
  assert.match(sql, /SELECT DISTINCT ON \(v\.user_id\)/);
  assert.match(sql, /v\.subscription_type = 'trial'/);
  assert.match(sql, /v\.status = 'active'/);
  assert.match(sql, /v\.starts_at <= now\(\)/);
  assert.match(sql, /v\.expires_at > now\(\)/);
  assert.match(sql, /entitlement\.subscription_type IN \('paid', 'gifted'\)/);
});

test('only short remaining trial terms extend to 30 days', () => {
  assert.match(sql, /UPDATE public\.vip_subscriptions v\s+SET expires_at = now\(\) \+ interval '30 days'/);
  assert.match(sql, /FROM target t\s+WHERE v\.id = t\.subscription_id/);
  assert.match(sql, /t\.previous_expires_at < now\(\) \+ interval '30 days'/);
  assert.doesNotMatch(sql, /UPDATE public\.vip_subscriptions[\s\S]*?SET (?:status|subscription_type|stripe_subscription_id)\s*=/);
});

test('each account is permanently audited, including those not extended', () => {
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.vip_trial_courtesy_audit/);
  assert.match(sql, /user_id uuid PRIMARY KEY/);
  assert.match(sql, /resulting_expires_at >= previous_expires_at/);
  assert.match(sql, /NOT EXISTS \(\s*SELECT 1 FROM public\.vip_trial_courtesy_audit prior/);
  assert.match(sql, /COALESCE\(e\.resulting_expires_at, t\.previous_expires_at\)/);
  assert.match(sql, /ON CONFLICT \(user_id\) DO NOTHING/);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /REVOKE ALL ON TABLE public\.vip_trial_courtesy_audit FROM PUBLIC, anon, authenticated/);
});
