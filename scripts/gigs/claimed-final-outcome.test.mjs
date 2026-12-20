import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const file = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const guard = file('supabase/migrations/20261219043000_guard_player_gig_final_outcome_claim.sql');
const claims = file('supabase/migrations/20260927164500_repair_gig_completion_schema_drift.sql');
const edge = file('supabase/functions/complete-gig/index.ts');
const uuid = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test('newest unexpired gig completion claim can write the payout snapshot only once', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon;
      CREATE ROLE authenticated;
      CREATE ROLE service_role;
      CREATE TABLE public.gigs (
        id uuid PRIMARY KEY, status text NOT NULL DEFAULT 'in_progress', setlist_id uuid,
        started_at timestamptz DEFAULT now() - interval '2 hours', scheduled_date timestamptz,
        scheduled_end timestamptz, result_ready_at timestamptz, completion_claimed_at timestamptz,
        updated_at timestamptz
      );
      CREATE TABLE public.setlist_songs (setlist_id uuid, song_id uuid, performance_item_id uuid);
      CREATE TABLE public.songs (id uuid PRIMARY KEY, duration_seconds integer);
      CREATE TABLE public.performance_items_catalog (id uuid PRIMARY KEY, duration_seconds integer);
      CREATE TABLE public.gig_post_processing (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), gig_id uuid, status text,
        completed_at timestamptz, created_at timestamptz DEFAULT now()
      );
      CREATE TABLE public.gig_outcomes (
        id uuid PRIMARY KEY, gig_id uuid NOT NULL REFERENCES public.gigs(id), completed_at timestamptz,
        overall_rating numeric, performance_grade text, merch_revenue integer, merch_items_sold integer,
        total_revenue integer, venue_cost integer, crew_cost integer, equipment_cost integer,
        total_costs integer, net_profit integer, fame_gained integer, chemistry_change numeric,
        equipment_quality_avg numeric, crew_skill_avg numeric, band_chemistry_level numeric,
        member_skill_avg numeric, new_followers integer, casual_fans_gained integer,
        dedicated_fans_gained integer, superfans_gained integer, tout_attendance_reduction integer,
        production_breakdown jsonb, soundcheck_breakdown jsonb, production_incidents jsonb,
        xp_breakdown jsonb
      );
      GRANT SELECT, UPDATE ON public.gigs, public.gig_outcomes TO service_role;
    `);
    const start = claims.indexOf('CREATE OR REPLACE FUNCTION public.claim_gig_completion');
    assert.ok(start >= 0);
    await db.exec(claims.slice(start));
    await db.exec(guard);
    const gig = uuid(1), outcome = uuid(2), otherGig = uuid(3), otherOutcome = uuid(4);
    await db.query('INSERT INTO public.gigs (id) VALUES ($1), ($2)', [gig, otherGig]);
    await db.query('INSERT INTO public.gig_outcomes (id, gig_id) VALUES ($1, $2), ($3, $4)', [outcome, gig, otherOutcome, otherGig]);
    const claim = async () => (await db.query('SELECT public.claim_gig_completion($1) AS result', [gig])).rows[0].result;
    const save = async (claimedAt, payload = { net_profit: 999 }, outcomeId = outcome) => (await db.query(`
      SELECT public.save_claimed_gig_outcome($1, $2, $3, $4::jsonb) AS result
    `, [gig, outcomeId, claimedAt, JSON.stringify(payload)])).rows[0].result;

    const first = await claim();
    assert.equal(typeof first.claimedAt, 'string');
    assert.equal((await claim()).alreadyProcessing, true);
    const { rows: [old] } = await db.query(`
      UPDATE public.gigs SET completion_claimed_at = now() - interval '6 minutes'
      WHERE id = $1 RETURNING completion_claimed_at::text AS claimed_at
    `, [gig]);
    assert.equal(await save(old.claimed_at), 'claim_lost', 'expired claims are invalid even if not replaced');
    const active = await claim();
    assert.equal(typeof active.claimedAt, 'string');
    assert.notEqual(active.claimedAt, first.claimedAt);
    assert.equal(await save(first.claimedAt), 'claim_lost');
    assert.equal(await save(null), 'claim_lost');
    assert.equal(await save(active.claimedAt, { net_profit: 999 }, otherOutcome), 'outcome_missing');

    await db.exec('SET ROLE authenticated');
    await assert.rejects(save(active.claimedAt), { code: '42501' });
    await db.exec('RESET ROLE; SET ROLE service_role;');
    assert.equal(await save(active.claimedAt, {
      id: otherOutcome, gig_id: otherGig, completed_at: '2000-01-01T00:00:00Z',
      net_profit: 125, production_breakdown: { finance_version: 'arena_stadium_v2' },
    }), 'saved');
    assert.equal(await save(active.claimedAt), 'already_saved');
    const { rows } = await db.query(`
      SELECT id, gig_id, net_profit, production_breakdown, completed_at > now() - interval '1 minute' AS fresh
      FROM public.gig_outcomes ORDER BY id
    `);
    assert.deepEqual(rows, [
      { id: outcome, gig_id: gig, net_profit: 125, production_breakdown: { finance_version: 'arena_stadium_v2' }, fresh: true },
      { id: otherOutcome, gig_id: otherGig, net_profit: null, production_breakdown: null, fresh: null },
    ]);
  } finally {
    await db.close();
  }
});

test('live gig worker hands its exact claim to the final write before payout', () => {
  const start = edge.indexOf("rpc('save_claimed_gig_outcome'");
  assert.ok(start >= 0);
  const guardedTail = edge.slice(start);
  assert.match(guardedTail, /p_claimed_at: claim\.claimedAt/);
  assert.match(guardedTail, /if \(outcomeSave === 'claim_lost' \|\| outcomeSave === 'already_saved'\)/);
  const check = guardedTail.indexOf("if (outcomeSave !== 'saved')");
  const settle = guardedTail.indexOf("rpc('settle_gig_finance_v2'");
  assert.ok(check >= 0 && settle > check);
  assert.doesNotMatch(edge, /\.from\('gig_outcomes'\)\s*\.update\(/);
  const sendFields = guardedTail.slice(guardedTail.indexOf('      p_outcome: {'), guardedTail.indexOf('      },\n    });'));
  const workerKeys = [...sendFields.matchAll(/^        (\w+):/gm)].map((match) => match[1]);
  const serverKeys = [...guard.matchAll(/^    (\w+) = final_outcome\./gm)].map((match) => match[1]);
  assert.deepEqual(serverKeys, workerKeys, 'All payout snapshot fields must pass through the guard');
});
