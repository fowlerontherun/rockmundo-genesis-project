import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const migration = (file) => readFileSync(
  new URL(`../../supabase/migrations/${file}`, import.meta.url), 'utf8',
);

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test('settles a mixed NPC tour payout batch once and defers inconsistent refunds', async () => {
  const db = new PGlite();
  try {
    await db.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;');
    await db.exec(migration('20261214200416_npc_industry_catalogue.sql'));
    // The upstream gig runners are not under test. Insert their projected
    // records, then run the real tour settlement migrations and batch runner.
    await db.exec(`
      ALTER TABLE public.npc_industry_artists ADD COLUMN current_skill integer;
      CREATE TABLE public.venues (id uuid PRIMARY KEY, city_id uuid);
      CREATE TABLE public.npc_industry_gig_proposals (
        plan_id uuid PRIMARY KEY, venue_id uuid REFERENCES public.venues(id), starts_at timestamptz
      );
      CREATE TABLE public.npc_industry_gig_results (
        plan_id uuid PRIMARY KEY, tickets_sold integer, attendance integer
      );
      CREATE TABLE public.npc_industry_gig_finance (
        plan_id uuid PRIMARY KEY, gross numeric, total_cost numeric
      );
      CREATE TABLE public.npc_industry_gig_growth_awards (
        plan_id uuid PRIMARY KEY, fans_awarded integer, fame_awarded integer, skill_awarded integer
      );
      CREATE TABLE public.npc_industry_gig_tickets (
        plan_id uuid PRIMARY KEY, tickets_sold integer, gross_ticket_value numeric
      );
      CREATE TABLE public.npc_industry_skill_awards (
        plan_id uuid PRIMARY KEY, artist_id uuid, skill_before integer, skill_after integer
      );
      CREATE TABLE public.npc_industry_tour_travel (
        tour_plan_id uuid, destination_position integer, route_id uuid, from_city_id uuid,
        to_city_id uuid, departure_at timestamptz, arrival_at timestamptz, base_cost numeric
      );
    `);
    await db.exec(migration('20261214211349_npc_industry_tour_persistence.sql'));
    await db.exec(migration('20261214211744_npc_industry_tour_settlement.sql'));
    await db.exec(migration('20261215191540_npc_industry_cancellation_refunds.sql'));
    await db.exec(migration('20261216140941_npc_industry_tour_travel_integrity.sql'));
    await db.exec(migration('20261216145315_npc_industry_partial_tour_settlement.sql'));
    await db.exec(migration('20261216174747_npc_industry_tour_settlement_runner.sql'));
    await db.exec(migration('20261217174905_npc_industry_tour_batch_fairness.sql'));

    const artist = id(99);
    const venue = id(98);
    await db.query(`
      INSERT INTO public.npc_industry_artists
        (id, artist_key, display_name, genre, identity_type, current_skill)
      VALUES ($1, 'fixture', 'Fixture Artist', 'Rock', 'fictional', 30)
    `, [artist]);
    await db.query('INSERT INTO public.venues VALUES ($1, $2)', [venue, id(97)]);

    const scenarios = [
      { tour: 1, states: ['completed', 'completed'] },
      { tour: 2, states: ['completed', 'cancelled'] },
      { tour: 3, states: ['cancelled', 'cancelled'] },
      { tour: 4, states: ['completed', 'cancelled'], inconsistentRefund: true },
    ];
    const insertPlan = (key, kind, status) => db.query(`
      INSERT INTO public.npc_industry_plans (id, artist_id, idempotency_key, kind, status, scheduled_at)
      VALUES ($1, $2, $1::uuid::text, $3, $4, statement_timestamp() - interval '4 days')
    `, [id(key), artist, kind, status]);
    for (const s of scenarios) {
      await insertPlan(s.tour, 'tour', 'committed');
      await db.query(`
        INSERT INTO public.npc_industry_tours
          (plan_id, starts_at, ends_at, date_count, consecutive_gigs, rest_days)
        VALUES ($1, statement_timestamp() - interval '4 days', statement_timestamp() - interval '1 day', 2, 2, 1)
      `, [id(s.tour)]);
      for (const [index, state] of s.states.entries()) {
        const gig = id(s.tour * 10 + index);
        await insertPlan(s.tour * 10 + index, 'gig', state);
        await db.query(`
          INSERT INTO public.npc_industry_gig_proposals VALUES ($1, $2, statement_timestamp() - interval '2 days')
        `, [gig, venue]);
        await db.query('INSERT INTO public.npc_industry_tour_dates VALUES ($1, $2, $3)', [id(s.tour), gig, index + 1]);
        await db.query('INSERT INTO public.npc_industry_gig_tickets VALUES ($1, 10, 100)', [gig]);
        if (state === 'completed') {
          await db.query('INSERT INTO public.npc_industry_gig_results VALUES ($1, 10, 8)', [gig]);
          await db.query('INSERT INTO public.npc_industry_gig_finance VALUES ($1, 100, 25)', [gig]);
          await db.query('INSERT INTO public.npc_industry_gig_growth_awards VALUES ($1, 3, 2, 1)', [gig]);
        } else {
          await db.query(`
            INSERT INTO public.npc_industry_gig_cancellations
              (plan_id, reason, tickets_refunded, refund_value)
            VALUES ($1, 'player_booking', 10, $2)
          `, [gig, s.inconsistentRefund ? 90 : 100]);
        }
      }
    }

    const run = async () => (await db.query('SELECT public.process_npc_industry_due_tours() AS result')).rows[0].result;
    const expected = (status, settled = 0, partial = 0, cancelled = 0, deferred = 0) =>
      ({ status, settled, partial, cancelled, deferred, errors: 0 });

    assert.deepEqual(await run(), expected('paused'));
    await db.exec('UPDATE public.npc_industry_config SET enabled = true, dry_run = false');
    assert.deepEqual(await run(), expected('processed', 1, 1, 1, 1));
    assert.deepEqual(await run(), expected('processed', 0, 0, 0, 1));

    assert.deepEqual((await db.query(`
      SELECT plan_id, gross::int, operating_profit::int FROM public.npc_industry_tour_results
    `)).rows, [{ plan_id: id(1), gross: 200, operating_profit: 150 }]);
    assert.deepEqual((await db.query(`
      SELECT r.plan_id, p.status, r.gross::int, r.refund_value::int, r.operating_profit::int
      FROM public.npc_industry_partial_tour_results r JOIN public.npc_industry_plans p ON p.id = r.plan_id
      ORDER BY r.plan_id
    `)).rows, [
      { plan_id: id(2), status: 'completed', gross: 100, refund_value: 100, operating_profit: 75 },
      { plan_id: id(3), status: 'cancelled', gross: 0, refund_value: 200, operating_profit: 0 },
    ]);
    await db.query('UPDATE public.npc_industry_gig_cancellations SET refund_value = 100 WHERE plan_id = $1', [id(41)]);
    assert.deepEqual(await run(), expected('processed', 0, 1));
    assert.deepEqual(await run(), expected('processed'));
    assert.deepEqual((await db.query(`
      SELECT count(*)::int AS settlements FROM public.npc_industry_skill_awards
      WHERE skill_before = skill_after
    `)).rows, [{ settlements: 4 }]);
  } finally {
    await db.close();
  }
});
