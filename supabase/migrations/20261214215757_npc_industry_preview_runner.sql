create function public.run_npc_industry_weekly_preview()
returns uuid language plpgsql security invoker set search_path='' as $$
declare
 c public.npc_industry_config%rowtype;
 s public.npc_industry_activity_snapshots%rowtype;
 a public.npc_industry_artists%rowtype;
 wk date := date_trunc('week',statement_timestamp() at time zone 'UTC')::date;
 start_at timestamptz := wk::timestamp at time zone 'UTC';
 finish_at timestamptz := (wk+7)::timestamp at time zone 'UTC';
 active_count integer; multiplier numeric; k text; target integer; remaining integer;
 proposed jsonb := '[]'::jsonb; used uuid[] := '{}'::uuid[];
 scheduled timestamptz; result_id uuid; age_fraction numeric; cooldown integer;
begin
 lock table public.npc_industry_plans in share row exclusive mode;
 select * into c from public.npc_industry_config where singleton for update;
 if not found or not c.dry_run then return null; end if;
 select * into s from public.npc_industry_activity_snapshots where captured_at<=statement_timestamp() and captured_at>=statement_timestamp()-interval '24 hours' order by captured_at desc limit 1;
 if not found or s.source<>'verified_explicit_actions_v1' then return null; end if;
 select id into result_id from public.npc_industry_preview_runs where week_start=wk and snapshot_at=s.captured_at and policy_revision='sql-preview-v1';
 if found then return result_id; end if;
 active_count:=greatest(s.active_24h,ceil(s.active_7d::numeric/7)::integer);
 multiplier:=case when active_count<=10 then 1 when active_count<=25 then .85 when active_count<=50 then .65 when active_count<=100 then .4 when active_count<=250 then .2 else .1 end;
 foreach k in array array['tour','album','single','gig'] loop
 target:=case k when 'tour' then c.weekly_tours when 'album' then c.weekly_albums when 'single' then c.weekly_singles else c.weekly_gigs end;
 select greatest(0,round(target*multiplier)::integer-count(*)::integer) into remaining from public.npc_industry_plans p where p.kind=k and p.status in ('proposed','committed','completed') and p.scheduled_at>=start_at and p.scheduled_at<finish_at;
 for a in select ar.* from public.npc_industry_artists ar where ar.enabled and ar.rights_status='approved' and ar.retired_at is null and (ar.identity_type<>'real' or ar.activity_classification='active') and not exists(select 1 from public.npc_industry_plans p where p.artist_id=ar.id and (p.status='committed' or (p.status in ('proposed','completed') and p.scheduled_at>=start_at and p.scheduled_at<finish_at))) and not exists(select 1 from public.npc_industry_farewell_tours f where f.artist_id=ar.id) order by ar.id loop
 exit when remaining<=0 or jsonb_array_length(proposed)>=200;
 if a.id=any(used) then continue; end if;
 if not (case k when 'tour' then a.career_state in ('promoting','touring') when 'gig' then a.career_state in ('promoting','touring') when 'album' then a.career_state='recording' else a.career_state in ('recording','promoting') end) then continue; end if;
 scheduled:=greatest(statement_timestamp()+case when k in ('tour','gig') then interval '48 hours' else interval '0' end,coalesce(a.next_activity_at,statement_timestamp()),start_at+((jsonb_array_length(proposed)%7)*interval '24 hours'));
 if scheduled>=finish_at or scheduled<a.career_started_at or scheduled>=a.career_started_at+a.max_career_days*interval '24 hours' then continue; end if;
 age_fraction:=extract(epoch from scheduled-a.career_started_at)/(86400*a.max_career_days::numeric);
 cooldown:=a.tour_frequency_days*case when age_fraction>=.9 then 4 when age_fraction>=.75 then 3 when age_fraction>=.5 then 2 else 1 end;
 if k='tour' and a.last_tour_at is not null and scheduled<a.last_tour_at+cooldown*interval '24 hours' then continue; end if;
 proposed:=proposed||jsonb_build_array(jsonb_build_object('artistId',a.id,'kind',k,'scheduledAt',scheduled,'key','npc:'||wk::text||':'||a.id::text||':'||k));
 used:=array_append(used,a.id);remaining:=remaining-1;
 end loop;
 end loop;
 insert into public.npc_industry_preview_runs(week_start,snapshot_at,policy_revision,proposals) values(wk,s.captured_at,'sql-preview-v1',proposed) returning id into result_id;
 return result_id;
end;
$$;
revoke all on function public.run_npc_industry_weekly_preview() from public,anon,authenticated;
grant execute on function public.run_npc_industry_weekly_preview() to service_role;
comment on function public.run_npc_industry_weekly_preview() is 'Manual dry-run only. Requires explicitly verified fresh telemetry; does not create plans or reserve venues. SQL preview uses singular database activity kinds and 48-hour gig/tour notice.';
