-- Read-only planning diagnostics; never promote partial coverage to verified telemetry.
create function public.preview_npc_industry_engagement_budget()
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare s public.npc_industry_engagement_snapshots%rowtype; c public.npc_industry_config%rowtype;
 a integer; m numeric; direct_a integer; direct_m numeric; w timestamptz; committed jsonb;
begin
 select * into c from public.npc_industry_config where singleton;
 if not found or not c.dry_run then return jsonb_build_object('status','dry_run_required'); end if;
 select * into s from public.npc_industry_engagement_snapshots
 where category='protected_partial_v2' and captured_at between statement_timestamp()-interval '2 hours' and statement_timestamp()
 order by captured_at desc limit 1;
 if not found then return jsonb_build_object('status','fresh_v2_snapshot_required'); end if;
 a:=greatest(s.combined_24h,ceil(s.combined_7d/7.0)::integer);
 direct_a:=greatest(s.direct_24h,ceil(s.direct_7d/7.0)::integer);
 m:=case when a<=10 then 1 when a<=25 then .85 when a<=50 then .65 when a<=100 then .4 when a<=250 then .2 else .1 end;
 direct_m:=case when direct_a<=10 then 1 when direct_a<=25 then .85 when direct_a<=50 then .65 when direct_a<=100 then .4 when direct_a<=250 then .2 else .1 end;
 w:=date_trunc('week',statement_timestamp() at time zone 'UTC') at time zone 'UTC';
 select jsonb_build_object('gigs',count(*) filter(where kind='gig'),'singles',count(*) filter(where kind='single'),'tours',count(*) filter(where kind='tour'),'albums',count(*) filter(where kind='album')) into committed from public.npc_industry_plans where scheduled_at>=w and scheduled_at<w+interval '7 days' and status in ('proposed','committed','completed');
 return jsonb_build_object('status','diagnostic_only','snapshot_at',s.captured_at,'coverage',s.category,'direct_activity_estimate',direct_a,'combined_activity_estimate',a,'direct_multiplier',direct_m,'combined_multiplier',m,'weekly_ceiling',jsonb_build_object('gigs',round(c.weekly_gigs*m),'singles',round(c.weekly_singles*m),'tours',round(c.weekly_tours*m),'albums',round(c.weekly_albums*m)),'remaining_budget',jsonb_build_object('gigs',greatest(0,round(c.weekly_gigs*m)-(committed->>'gigs')::integer),'singles',greatest(0,round(c.weekly_singles*m)-(committed->>'singles')::integer),'tours',greatest(0,round(c.weekly_tours*m)-(committed->>'tours')::integer),'albums',greatest(0,round(c.weekly_albums*m)-(committed->>'albums')::integer)),'live_authorized',false);
end;
$$;
revoke all on function public.preview_npc_industry_engagement_budget() from public,anon,authenticated;
grant execute on function public.preview_npc_industry_engagement_budget() to service_role;
comment on function public.preview_npc_industry_engagement_budget() is 'Read-only diagnostic comparison of direct and combined partial engagement. Not a verified activity source or executable plan. Requires fresh V2 coverage and dry-run mode.';
