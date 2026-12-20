import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const migration = (name) => readFileSync(new URL(`../../supabase/migrations/${name}.sql`, import.meta.url), 'utf8');
const baseline = migration('20261215174039_npc_industry_gig_settlement_runner');
const fairness = migration('20261219053000_npc_industry_gig_batch_fairness');

test('NPC gig retries do not starve newer gigs or leave partial settlement', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create table npc_industry_plans(id int primary key, kind text, status text, scheduled_at timestamptz);
      create table npc_industry_config(singleton boolean, enabled boolean, dry_run boolean);
      create table npc_industry_gig_finance(plan_id int primary key);
      create table npc_industry_gig_growth_awards(plan_id int primary key);

      create function complete_npc_industry_gig(int) returns boolean language plpgsql as $$
      begin
        update public.npc_industry_plans set status='completed' where id=$1;
        return true;
      end $$;
      create function apply_npc_industry_gig_growth(int) returns boolean language plpgsql as $$
      begin
        insert into public.npc_industry_gig_growth_awards values ($1);
        return true;
      end $$;
      create function settle_npc_industry_gig_finance(int) returns boolean language plpgsql as $$
      begin
        if $1 < 50 then return false; end if;
        if $1 = 50 then raise exception 'fixture error'; end if;
        insert into public.npc_industry_gig_finance values ($1);
        return true;
      end $$;

      insert into npc_industry_config values (true,true,true);
      insert into npc_industry_plans
        select i,'gig','committed',now() - interval '5 hours' + i * interval '1 second'
        from generate_series(1,51) i;
      insert into npc_industry_plans values (52,'gig','committed',now()),
        (53,'tour','committed',now()-interval '5 hours');
      ${baseline}
      ${fairness}
    `);
    const row = async (sql) => (await db.query(sql)).rows[0];
    const run = async () => (await row('select process_npc_industry_due_gigs() as result')).result;
    assert.deepEqual(await run(), { status: 'paused', settled: 0 });
    assert.equal((await row('select count(*)::int n from npc_industry_plans where gig_settlement_attempted_at is not null')).n, 0);
    await db.exec('update npc_industry_config set dry_run=false');

    assert.deepEqual(await run(), { status: 'processed', settled: 0, deferred: 49, errors: 1 });
    assert.equal((await row('select count(*)::int n from npc_industry_gig_growth_awards')).n, 0);
    assert.equal((await row("select count(*)::int n from npc_industry_plans where status='completed'")).n, 0);
    assert.equal((await row('select count(*)::int n from npc_industry_plans where gig_settlement_attempted_at is not null')).n, 50);

    assert.equal((await run()).settled, 1);
    assert.equal((await run()).settled, 0);
    assert.deepEqual((await db.query('select plan_id from npc_industry_gig_finance')).rows, [{ plan_id: 51 }]);
    assert.deepEqual((await db.query('select plan_id from npc_industry_gig_growth_awards')).rows, [{ plan_id: 51 }]);
    assert.equal((await row('select count(*)::int n from npc_industry_plans where id>=52 and gig_settlement_attempted_at is not null')).n, 0);
    assert.deepEqual(await row(`select
       has_function_privilege('anon','process_npc_industry_due_gigs()','execute') as anon,
       has_function_privilege('authenticated','process_npc_industry_due_gigs()','execute') as player,
       has_function_privilege('service_role','process_npc_industry_due_gigs()','execute') as service`),
    { anon: false, player: false, service: true });
  } finally {
    await db.close();
  }
});
