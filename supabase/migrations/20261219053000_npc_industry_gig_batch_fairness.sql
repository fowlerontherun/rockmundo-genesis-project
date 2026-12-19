-- Rotate retries so the oldest 50 deferred NPC gigs cannot starve the queue.
-- Match the tour runner: keep the attempt outside the per-item rollback boundary,
-- while keeping completion, growth and finance atomic. No scheduler is changed.
alter table public.npc_industry_plans add column gig_settlement_attempted_at timestamptz;
create or replace function public.process_npc_industry_due_gigs()
returns jsonb language plpgsql security invoker set search_path='' as $$
declare item record; settled integer:=0; deferred integer:=0; errors integer:=0;
begin
 lock table public.npc_industry_plans in share row exclusive mode;
 perform 1 from public.npc_industry_config where singleton and enabled and not dry_run for update;
 if not found then return jsonb_build_object('status','paused','settled',0); end if;
 for item in
 select p.id from public.npc_industry_plans p
 where p.kind='gig' and p.scheduled_at+interval '2 hours'<=statement_timestamp()
 and (p.status='committed' or (p.status='completed' and
 (not exists(select 1 from public.npc_industry_gig_finance f where f.plan_id=p.id)
 or not exists(select 1 from public.npc_industry_gig_growth_awards g where g.plan_id=p.id))))
 order by p.gig_settlement_attempted_at asc nulls first,p.scheduled_at,p.id limit 50
 loop
 update public.npc_industry_plans set gig_settlement_attempted_at=statement_timestamp() where id=item.id;
 begin
 if not public.complete_npc_industry_gig(item.id) then
 deferred:=deferred+1; continue;
 end if;
 if not public.apply_npc_industry_gig_growth(item.id) then raise exception 'Growth unavailable' using errcode='P0002'; end if;
 if not public.settle_npc_industry_gig_finance(item.id) then raise exception 'Finance unavailable' using errcode='P0002'; end if;
 settled:=settled+1;
 exception when sqlstate 'P0002' then deferred:=deferred+1;
 when others then errors:=errors+1; raise warning 'NPC gig settlement failed for %, SQLSTATE %',item.id,sqlstate;
 end;
 end loop;
 return jsonb_build_object('status','processed','settled',settled,'deferred',deferred,'errors',errors);
end;
$$;
revoke all on function public.process_npc_industry_due_gigs() from public,anon,authenticated;
grant execute on function public.process_npc_industry_due_gigs() to service_role;
comment on function public.process_npc_industry_due_gigs() is 'Bounded atomic per-gig settlement. Existing idempotent ledgers prevent duplicate rewards. Deferred gigs rotate behind unattempted gigs; no cancellation or player balance changes.';
