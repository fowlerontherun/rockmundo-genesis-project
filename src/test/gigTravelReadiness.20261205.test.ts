import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const base = readFileSync('supabase/migrations/20261205185000_start_tour_travel_and_remind_gig_members.sql','utf8');
const latest = readFileSync('supabase/migrations/20261205185200_guard_stale_tour_departures_and_link_gig_destination.sql','utf8');
const vip = readFileSync('supabase/migrations/20261205185100_prioritize_vip_gig_concierge.sql','utf8');
const prefs = readFileSync('src/components/travel/TravelNotificationPreferences.tsx','utf8');
const travel = readFileSync('src/pages/Travel.tsx','utf8');

describe('gig travel departure and readiness contract', () => {
  it('starts due prebooked tour departures with ownership, origin, cancellation and concurrency guards', () => {
    expect(latest).toContain('p.id=h.profile_id AND p.user_id=h.user_id');
    expect(latest).toContain('p.current_city_id=h.from_city_id');
    expect(latest).toContain("h.arrival_time>=now()-interval '12 hours'");
    expect(latest).toContain("l.status IS DISTINCT FROM 'cancelled'");
    expect(latest).toContain('NOT COALESCE(t.cancelled,false)');
    expect(latest).toContain('FOR UPDATE OF p SKIP LOCKED');
    expect(latest).toContain("WHERE id=r.id AND status='scheduled'");
    expect(latest).toContain("h.status='in_progress'");
    expect(latest).toContain("metadata->>'travel_history_id'=r.id::text");
    expect(base).toContain("cron.schedule('start-due-tour-travel','* * * * *'");
  });
  it('makes VIP entitlement authoritative and does not dispatch beyond no-show grace', () => {
    expect(vip).toContain('IF r.is_vip THEN');
    expect(vip).not.toContain('IF r.is_vip AND r.vip_gig_concierge_enabled THEN');
    expect(vip).not.toContain("RETURN jsonb_build_object('status','disabled','booked',false)");
    expect(vip).toContain("vs.status = 'active'");
    expect(vip).toContain("v_gig.scheduled_date + interval '12 hours'");
    expect(vip).toContain("th.tour_leg_id IS NULL");
    expect(vip).toContain("'travel_conflict'");
    expect(vip).toContain("FROM PUBLIC,anon,authenticated");
    expect(prefs).toContain('Always on');
    expect(prefs).not.toContain('saveVipConcierge');
  });
  it('deduplicates per profile, gig and urgency and links to actual destination booking', () => {
    for (const stage of ['72h','24h','2h']) expect(latest).toContain("'"+stage+"'");
    expect(latest).toContain('pg_advisory_xact_lock');
    expect(latest).toContain("n.profile_id=c.profile_id");
    expect(latest).toContain("'gig_id',c.gig_id,'stage',c.stage");
    expect(latest).toContain("'/travel?destination='||c.city_id::text");
    expect(travel).toContain('searchParams.get("destination")');
    expect(latest).not.toContain('book_authoritative_travel');
    expect(base).toContain("cron.schedule('remind-unbooked-gig-travel','*/15 * * * *'");
  });
});
