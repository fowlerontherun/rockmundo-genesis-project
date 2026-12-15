create function public.process_npc_industry_career_transitions()
returns integer language plpgsql security invoker set search_path='' as $$
declare n integer; t timestamptz:=statement_timestamp();
begin
 lock table public.npc_industry_plans in share row exclusive mode;
 perform 1 from public.npc_industry_config where singleton and enabled and not dry_run for update;
 if not found then return 0; end if;
 with eligible as (
 select a.id, a.next_activity_at, case when a.next_activity_at is null then a.career_state
 when a.career_state='resting' then 'writing'
 when a.career_state='writing' then 'recording'
 when a.career_state='recording' then 'promoting'
 when a.career_state='promoting' then 'touring'
 else 'resting' end as next_state
 from public.npc_industry_artists a
 where a.enabled and a.rights_status='approved' and a.retired_at is null
 and (a.identity_type='fictional' or a.activity_classification='active')
 and t>=a.career_started_at and t<a.career_started_at+make_interval(days=>a.max_career_days)
 and (a.next_activity_at is null or a.next_activity_at<=t)
 and not exists(select 1 from public.npc_industry_plans p where p.artist_id=a.id and p.status in ('proposed','committed'))
 and not exists(select 1 from public.npc_industry_farewell_tours f where f.artist_id=a.id)
 for update of a
 )
 update public.npc_industry_artists a set career_state=e.next_state,
 next_activity_at=least(a.career_started_at+make_interval(days=>a.max_career_days),
 t+make_interval(days=>case e.next_state when 'resting' then 14 when 'writing' then 21 when 'recording' then 14 when 'promoting' then 21 else 28 end))
 from eligible e where a.id=e.id;
 get diagnostics n=row_count;
 return n;
end;
$$;
revoke all on function public.process_npc_industry_career_transitions() from public,anon,authenticated;
grant execute on function public.process_npc_industry_career_transitions() to service_role;
comment on function public.process_npc_industry_career_transitions() is 'Advance at most one due career phase; initialize null deadlines without skipping the current phase. Never override proposed or committed activity or farewell tours. Live config required.';
do $$
begin
 if not exists(select 1 from cron.job where jobname='npc-industry-career-transitions') then
 perform cron.schedule('npc-industry-career-transitions','37 * * * *','select public.process_npc_industry_career_transitions();');
 end if;
end;
$$;
