create function public.execute_npc_industry_release(p_plan_id uuid,p_title text,p_tracks jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare
 v_plan public.npc_industry_plans%rowtype;
 v_artist public.npc_industry_artists%rowtype;
 v_release uuid;
 v_track uuid;
 v_item jsonb;
 v_pos integer:=0;
 v_quality integer;
 v_count integer;
begin
 -- Match retirement sweep lock order; serialize NPC plan writers.
 lock table public.npc_industry_plans in share row exclusive mode;
 select * into v_plan from public.npc_industry_plans where id=p_plan_id for update;
 if not found then raise exception 'NPC plan not found'; end if;
 select id into v_release from public.npc_industry_releases where plan_id=p_plan_id;
 if found then return v_release; end if;
 if not exists(select 1 from public.npc_industry_config where singleton and enabled and not dry_run for update) then raise exception 'NPC simulation disabled or dry-run'; end if;
 if v_plan.status<>'committed' or v_plan.kind not in ('single','album') or v_plan.scheduled_at>statement_timestamp() then raise exception 'NPC release plan not due'; end if;
 select * into strict v_artist from public.npc_industry_artists where id=v_plan.artist_id for update;
 if not v_artist.enabled or v_artist.rights_status<>'approved' or v_artist.retired_at is not null
 or v_plan.scheduled_at<v_artist.career_started_at
 or v_plan.scheduled_at>=v_artist.career_started_at+v_artist.max_career_days*interval '24 hours' then raise exception 'NPC artist ineligible'; end if;
 if p_title is null or length(trim(p_title)) not between 1 and 160 or jsonb_typeof(p_tracks) is distinct from 'array' then raise exception 'Invalid release payload'; end if;
 v_count:=jsonb_array_length(p_tracks);
 if (v_plan.kind='single' and v_count<>1) or (v_plan.kind='album' and v_count not between 8 and 12) then raise exception 'Invalid track count'; end if;
 insert into public.npc_industry_releases(artist_id,plan_id,title,kind,scheduled_at,released_at)
 values(v_artist.id,v_plan.id,trim(p_title),v_plan.kind,v_plan.scheduled_at,statement_timestamp()) returning id into v_release;
 for v_item in select value from jsonb_array_elements(p_tracks) loop
  v_pos:=v_pos+1;
  v_quality:=(v_item->>'quality')::integer;
  if v_quality is null or v_quality<0 or v_quality>least(v_artist.max_skill,v_artist.current_skill+7) then raise exception 'Invalid track quality'; end if;
  insert into public.npc_industry_tracks(artist_id,track_key,title,quality)
  values(v_artist.id,v_plan.id::text||':track:'||v_pos,trim(v_item->>'title'),v_quality) returning id into v_track;
  insert into public.npc_industry_release_tracks(release_id,artist_id,track_id,position)
  values(v_release,v_artist.id,v_track,v_pos);
 end loop;
 update public.npc_industry_plans set status='completed' where id=v_plan.id;
 return v_release;
end;
$$;
revoke all on function public.execute_npc_industry_release(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.execute_npc_industry_release(uuid,text,jsonb) to service_role;
comment on function public.execute_npc_industry_release(uuid,text,jsonb) is 'Atomic internal simulated release execution; existing committed plans may finish after career expiry if scheduled before it. No canonical charts, finance, audio or cron.';
