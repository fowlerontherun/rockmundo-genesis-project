create function public.process_npc_industry_retirements()
returns integer language plpgsql security invoker set search_path = '' as $$
declare v_count integer;
begin
 -- Serialize with plan writes; future canonical commitment adapters must use this same authority.
 lock table public.npc_industry_plans in share row exclusive mode;
 if not exists(select 1 from public.npc_industry_config where singleton and enabled and not dry_run for update) then return 0; end if;
 update public.npc_industry_artists a
 set enabled=false, retired_at=statement_timestamp(), career_state='resting', next_activity_at=null
 where a.enabled and a.retired_at is null
 and a.career_started_at + a.max_career_days * interval '24 hours' <= statement_timestamp()
 and not exists(select 1 from public.npc_industry_plans p where p.artist_id=a.id and p.status='committed');
 get diagnostics v_count = row_count;
 return v_count;
end;
$$;
revoke all on function public.process_npc_industry_retirements() from public,anon,authenticated;
grant execute on function public.process_npc_industry_retirements() to service_role;
comment on function public.process_npc_industry_retirements() is 'Manual retirement sweep; no cron installed. Existing committed NPC plans block retirement. Canonical external commitments must be integrated before activation.';
