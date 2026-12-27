import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Never accepts a URL, credentials or real player data. Test the exact
// checked-in SQL with synthetic dependencies in separate in-memory engines.
const migration = file => readFileSync(new URL("../../supabase/migrations/" + file, import.meta.url), "utf8");
const uuid = n => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const account = uuid(1), otherAccount = uuid(2);
const creator = uuid(11), sibling = uuid(12), outsider = uuid(13);
const song = uuid(21), absent = uuid(22), mismatch = uuid(23), bandSong = uuid(24), rejectSong = uuid(25);
const video = uuid(31), absentVideo = uuid(32), mismatchVideo = uuid(33), bandVideo = uuid(34);
const band = uuid(41);
const quoted = value => "'" + value + "'";
const q = quoted;
const scalar = async (db, sql) => Object.values((await db.query(sql)).rows[0])[0];
async function asRole(db, role, work) {
  await db.exec("SET ROLE " + role);
  try { return await work(); } finally { await db.exec("RESET ROLE"); }
}
const setup = `
  CREATE ROLE anon;
  CREATE ROLE authenticated;
  CREATE ROLE service_role;
  CREATE SCHEMA auth;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
    AS 'SELECT nullif(current_setting(''lab.uid'',true),'''')::uuid';
  CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE
    AS 'SELECT current_setting(''lab.role'',true)';
  GRANT USAGE ON SCHEMA auth TO authenticated,service_role;
  CREATE TABLE public.profiles(id uuid PRIMARY KEY, user_id uuid NOT NULL,
    deleted_at timestamptz, died_at timestamptz, cash bigint DEFAULT 0, fans integer DEFAULT 0);
  CREATE TABLE public.songs(id uuid PRIMARY KEY, profile_id uuid, user_id uuid, band_id uuid, title text, hype integer DEFAULT 0);
  INSERT INTO public.profiles(id,user_id,cash) VALUES
    ('${creator}','${account}',100), ('${sibling}','${account}',200), ('${outsider}','${otherAccount}',300);
  INSERT INTO public.songs(id,profile_id,user_id,band_id,title) VALUES
    ('${song}','${creator}','${account}',NULL,'Creator song'),
    ('${absent}',NULL,NULL,NULL,'Unattributed song'),
    ('${mismatch}','${outsider}','${account}',NULL,'Mismatched creator'),
    ('${bandSong}','${creator}','${account}','${band}','Band song'),
    ('${rejectSong}','${creator}','${account}',NULL,'fixture-reject');
`;

async function validateVideo() {
  const db = new PGlite();
  try {
    await db.exec(setup + `
      CREATE TABLE public.music_videos(id uuid PRIMARY KEY,song_id uuid,title text,
        status text,release_date timestamptz,views_count bigint DEFAULT 0,earnings numeric DEFAULT 0,hype_score integer DEFAULT 0);
      CREATE TABLE public.video_simulation_day_claims(run_date date PRIMARY KEY);
      CREATE TABLE public.bands(id uuid PRIMARY KEY,weekly_fans integer,fan_sentiment_score numeric,morale integer);
      CREATE TABLE public.band_earnings(band_id uuid,amount integer,source text,description text,earned_by_user_id uuid,profile_id uuid,metadata jsonb);
      CREATE TABLE public.band_sentiment_events(band_id uuid,event_type text,sentiment_change integer,media_intensity_change integer,sentiment_after numeric,source text,description text,metadata jsonb);
      INSERT INTO public.music_videos(id,song_id,title,status) VALUES
        ('${video}','${song}','Creator video','released'),
        ('${absentVideo}','${absent}','Unattributed video','released'),
        ('${mismatchVideo}','${mismatch}','Mismatched video','released'),
        ('${bandVideo}','${bandSong}','Missing band video','released');
      SELECT set_config('lab.role','service_role',false);
    `);
    await db.exec(migration("20261026100500_video_atomic_daily_receipts.sql"));
    const today = "(now() AT TIME ZONE 'UTC')::date";
    const claim = "SELECT public.claim_next_daily_video(" + today + ")";
    const settle = id => "SELECT public.settle_daily_video(" + today + "," + q(id) + ",1234,247,2,false)";
    const state = async () => ({
      profiles: (await db.query("SELECT id,cash,fans FROM public.profiles ORDER BY id")).rows,
      videos: (await db.query("SELECT id,views_count,earnings::text,hype_score FROM public.music_videos ORDER BY id")).rows,
      songs: (await db.query("SELECT id,hype FROM public.songs ORDER BY id")).rows,
      carry: (await db.query("SELECT video_id,creator_cents,band_cents FROM public.video_royalty_carry ORDER BY video_id")).rows,
    });
    const before = await state();
    await assert.rejects(asRole(db,"authenticated",()=>scalar(db,settle(video))), /permission denied/);
    assert.equal(await asRole(db,"service_role",()=>scalar(db,claim)), video);
    assert.equal(await asRole(db,"service_role",()=>scalar(db,settle(video))), true);
    const after = await state();
    assert.equal(Number(after.profiles[0].cash),102);
    assert.equal(Number(after.profiles[0].fans),1);
    assert.deepEqual(after.profiles.slice(1),before.profiles.slice(1));
    assert.equal(Number(after.videos[0].views_count),1234);
    assert.equal(Number(after.videos[0].earnings),2.47);
    assert.equal(after.carry[0].creator_cents,47);
    assert.equal(await scalar(db,"SELECT owner_profile_id FROM public.video_daily_settlements WHERE video_id="+q(video)),creator);
    assert.equal(await asRole(db,"service_role",()=>scalar(db,settle(video))),false);
    assert.deepEqual(await state(),after);
    for (const [id,error] of [[absentVideo,/Song creator profile missing or mismatched/],[mismatchVideo,/Song creator profile missing or mismatched/],[bandVideo,/Video band missing/]]) {
      assert.equal(await asRole(db,"service_role",()=>scalar(db,claim)),id);
      await assert.rejects(asRole(db,"service_role",()=>scalar(db,settle(id))),error);
      // Missing band throws after the SQL would have changed video, song and
      // player. Verify rollback across ALL of those tables, including carry.
      assert.deepEqual(await state(),after);
      assert.equal(await scalar(db,"SELECT status FROM public.video_daily_settlements WHERE video_id="+q(id)),"processing");
      assert.equal(await asRole(db,"service_role",()=>scalar(db,"SELECT public.fail_daily_video("+today+","+q(id)+",'fixture failure')")),true);
      assert.equal(await scalar(db,"SELECT status FROM public.video_daily_settlements WHERE video_id="+q(id)),"failed");
    }
    assert.equal(await asRole(db,"service_role",()=>scalar(db,claim)),null);
    console.log("Video settlement: exact sibling isolation, fractional carry, duplicate retry, role denial, absent/mismatched creator and late failure rollback verified");
  } finally { await db.close(); }
}

async function validateChart() {
  const db = new PGlite();
  try {
    await db.exec(setup + `
      CREATE TABLE public.band_members(band_id uuid,profile_id uuid,member_status text);
      CREATE TABLE public.chart_entries(id uuid PRIMARY KEY,song_id uuid,rank integer,chart_type text);
      CREATE TABLE public.notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,profile_id uuid,
        category text,type text,title text,message text CHECK (message NOT LIKE '%fixture-reject%'),action_path text,metadata jsonb);
      INSERT INTO public.band_members VALUES ('${band}','${sibling}','active'), ('${band}','${outsider}','inactive');
      INSERT INTO public.chart_entries VALUES
        ('${uuid(51)}','${song}',5,'streaming'), ('${uuid(52)}','${absent}',7,'streaming'),
        ('${uuid(53)}','${bandSong}',8,'streaming'), ('${uuid(54)}','${rejectSong}',6,'streaming');
      SELECT set_config('lab.uid','${account}',false);
    `);
    const original = migration("20261013211126_atomic_chart_entry_notifications.sql");
    await db.exec(original);
    const call = (profile,entry) => asRole(db,"authenticated",()=>scalar(db,"SELECT public.create_chart_entry_notification("+q(profile)+","+q(entry)+")"));
    const count = table => scalar(db,"SELECT count(*)::int FROM public."+table);
    // Reproduce the actual account-level and nullable-SQL-predicate defects
    // before testing a prospective correction. Never apply to a hosted DB.
    assert.equal(typeof await call(sibling,uuid(51)),"string");
    assert.equal(typeof await call(sibling,uuid(52)),"string");
    await db.exec("TRUNCATE public.notifications,public.chart_notification_cooldowns");
    // Also reproduce the deployed schema's realistic case: user_id is
    // NOT NULL, but profile_id can be NULL. Do not infer the creator.
    await db.exec("UPDATE public.songs SET user_id="+q(account)+" WHERE user_id IS NULL");
    await db.exec("ALTER TABLE public.songs ALTER COLUMN user_id SET NOT NULL");
    assert.equal(typeof await call(sibling,uuid(52)),"string");
    await db.exec("TRUNCATE public.notifications,public.chart_notification_cooldowns");
    const candidate = readFileSync(new URL("./candidates/chart-notification-ownership.sql",import.meta.url),"utf8");
    await db.exec(candidate);
    await db.exec(candidate); // repeat definition without changing existing data
    assert.equal(await scalar(db,"SELECT has_function_privilege('anon','public.create_chart_entry_notification(uuid,uuid)','EXECUTE')"),false);
    assert.equal(await scalar(db,"SELECT has_function_privilege('authenticated','public.create_chart_entry_notification(uuid,uuid)','EXECUTE')"),true);
    await assert.rejects(asRole(db,"anon",()=>scalar(db,"SELECT public.create_chart_entry_notification("+q(creator)+","+q(uuid(51))+")")),/permission denied/);
    assert.equal(await call(sibling,uuid(51)),null);
    assert.equal(await call(sibling,uuid(52)),null);
    assert.equal(await call(creator,uuid(52)),null);
    assert.equal(await count("notifications"),0);
    assert.equal(await count("chart_notification_cooldowns"),0);
    await assert.rejects(call(outsider,uuid(51)),/Active character is unavailable/);
    assert.equal(typeof await call(creator,uuid(51)),"string");
    assert.equal(await call(creator,uuid(51)),null);
    await db.exec("UPDATE public.profiles SET died_at=now() WHERE id="+q(sibling));
    await assert.rejects(call(sibling,uuid(53)),/Active character is unavailable/);
    await db.exec("UPDATE public.profiles SET died_at=NULL WHERE id="+q(sibling));
    assert.equal(typeof await call(sibling,uuid(53)),"string");
    assert.equal(await call(sibling,uuid(53)),null);
    await db.exec("SELECT set_config('lab.uid',"+q(otherAccount)+",false)");
    assert.equal(await call(outsider,uuid(53)),null);
    await db.exec("SELECT set_config('lab.uid',"+q(account)+",false)");
    await assert.rejects(call(creator,uuid(54)),/check constraint/);
    assert.equal(await count("notifications"),2);
    assert.equal(await count("chart_notification_cooldowns"),2);
    // A failed notification insert did not consume the cooldown.
    await db.exec("UPDATE public.songs SET title='Recovered' WHERE id="+q(rejectSong));
    assert.equal(typeof await call(creator,uuid(54)),"string");
    assert.equal(await count("notifications"),3);
    assert.equal(await count("chart_notification_cooldowns"),3);
    console.log("Chart notification: reproduced sibling and NULL ownership leakage; isolated correction enforces exact creator or active band membership, denies unrelated accounts and preserves atomic cooldown/retry");
  } finally { await db.close(); }
}

await validateVideo();
await validateChart();
