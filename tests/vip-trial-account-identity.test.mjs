import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const sql = readFileSync(
  new URL('../supabase/migrations/20261201143559_repair_vip_trial_account_identity.sql', import.meta.url),
  'utf8',
);

test('signup grants VIP once per auth account, never per character', () => {
  assert.match(sql, /INSERT INTO public\.vip_subscriptions\s*\([\s\S]*?user_id[\s\S]*?\) VALUES \(\s*NEW\.user_id,/);
  assert.doesNotMatch(sql, /\) VALUES \(\s*NEW\.id,/);
  assert.match(sql, /FROM auth\.users WHERE id = NEW\.user_id FOR UPDATE/);
  assert.match(sql, /v\.user_id = NEW\.user_id/);
  assert.match(sql, /JOIN public\.profiles p ON p\.id = v\.user_id/);
  assert.match(sql, /p\.user_id = NEW\.user_id AND v\.subscription_type = 'trial'/);
});

test('backfill changes only currently valid profile-linked trials', () => {
  assert.match(sql, /UPDATE public\.vip_subscriptions v[\s\S]*?SET user_id = p\.user_id/);
  assert.match(sql, /FROM public\.profiles p\s+JOIN auth\.users a ON a\.id = p\.user_id/);
  assert.match(sql, /WHERE v\.user_id = p\.id/);
  assert.match(sql, /AND v\.subscription_type = 'trial'/);
  assert.match(sql, /AND v\.status = 'active'/);
  assert.match(sql, /AND v\.starts_at <= now\(\)/);
  assert.match(sql, /AND v\.expires_at > now\(\)/);
});

test('repair is recorded and audit data is not exposed to players', () => {
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.vip_trial_identity_repair_audit/);
  assert.match(sql, /RETURNING v\.id AS subscription_id,\s*p\.id AS former_profile_id,\s*p\.user_id AS corrected_user_id/);
  assert.match(sql, /INSERT INTO public\.vip_trial_identity_repair_audit/);
  assert.match(sql, /ALTER TABLE public\.vip_trial_identity_repair_audit ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /REVOKE ALL ON TABLE public\.vip_trial_identity_repair_audit FROM PUBLIC, anon, authenticated/);
});
