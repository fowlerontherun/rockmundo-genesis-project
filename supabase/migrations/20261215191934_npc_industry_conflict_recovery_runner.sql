-- Bounded operator-only orchestration; no automatic schedule until fixture validation.
create function public.process_npc_industry_conflict_recovery()
returns jsonb language plpgsql security invoker set search_path='' as $$
declare item record; candidate record; new_start timestamptz; offset_days integer;
 moved integer:=0; rescheduled integer:=0; cancelled integer:=0; deferred integer:=0; errors integer:=0; recovered boolean;
begin
 lock table public.npc_industry_plans in share row exclusive mode;
 perform 1 from public.npc_industry_config where singleton and enabled and not dry_run for update;
 if not found then return jsonb_build_object('status','paused','relocated',0,'rescheduled',0,'cancelled',0); end if;
 -- Do not hold up an existing player booking transaction.
 lock table public.gigs in share mode nowait;
 perform public.detect_npc_industry_venue_conflicts();
 for item in
 select p.id,p.scheduled_at from public.npc_industry_venue_conflicts x
 join public.npc_industry_plans p on p.id=x.plan_id
 where x.resolved_at is null and p.status in ('proposed','committed')
 order by x.last_detected_at,p.scheduled_at,p.id limit 10
 loop
 begin
 recovered:=false;
 if item.scheduled_at>=statement_timestamp()+interval '48 hours' then
 for candidate in select * from public.find_npc_industry_alternative_venues(item.id) loop
 if public.relocate_npc_industry_gig(item.id,candidate.venue_id) then
 moved:=moved+1; recovered:=true; exit;
 end if;
 end loop;
 if not recovered then
 for offset_days in 1..6 loop
 new_start:=item.scheduled_at+offset_days*interval '24 hours';
 exit when date_trunc('week',new_start at time zone 'UTC')<>date_trunc('week',item.scheduled_at at time zone 'UTC');
 if public.reschedule_npc_industry_gig(item.id,new_start) then
 rescheduled:=rescheduled+1; recovered:=true; exit;
 end if;
 end loop;
 end if;
 elsif public.cancel_conflicted_npc_industry_gig(item.id) then
 cancelled:=cancelled+1; recovered:=true;
 end if;
 if not recovered then deferred:=deferred+1; end if;
 exception when others then
 errors:=errors+1; raise warning 'NPC conflict recovery failed for %, SQLSTATE %',item.id,sqlstate;
 end;
 end loop;
 return jsonb_build_object('status','processed','relocated',moved,'rescheduled',rescheduled,'cancelled',cancelled,'deferred',deferred,'errors',errors);
exception when lock_not_available then return jsonb_build_object('status','booking_busy','relocated',0,'rescheduled',0,'cancelled',0);
end;
$$;
revoke all on function public.process_npc_industry_conflict_recovery() from public,anon,authenticated,service_role;
comment on function public.process_npc_industry_conflict_recovery() is 'Operator-only bounded recovery. At least 48h: same-city relocation then same-week reschedule; otherwise eligible standalone cancellation/refund. Existing helper restrictions remain authoritative. No cron until active fixtures and concurrency validation.';
