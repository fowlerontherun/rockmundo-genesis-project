create function public.process_npc_industry_due_tours()
returns jsonb language plpgsql security invoker set search_path='' as $$
declare item record; settled integer:=0; partial integer:=0; cancelled integer:=0; deferred integer:=0; errors integer:=0; ok boolean; final_status text;
begin
 lock table public.npc_industry_plans in share row exclusive mode;
 if not exists(select 1 from public.npc_industry_config where singleton and enabled and not dry_run for update) then
 return jsonb_build_object('status','paused','settled',0,'partial',0,'cancelled',0,'deferred',0,'errors',0);
 end if;
 for item in
 select p.id,exists(select 1 from public.npc_industry_tour_dates td join public.npc_industry_plans gp on gp.id=td.gig_plan_id where td.tour_plan_id=p.id and gp.status='cancelled') has_cancelled
 from public.npc_industry_plans p join public.npc_industry_tours t on t.plan_id=p.id
 where p.kind='tour' and p.status='committed' and t.ends_at<=statement_timestamp()
 order by t.ends_at,p.id limit 20
 loop
 begin
 if item.has_cancelled then ok:=public.settle_partial_npc_industry_tour(item.id);
 else ok:=public.complete_npc_industry_tour(item.id); end if;
 if not ok then deferred:=deferred+1; continue; end if;
 select status into final_status from public.npc_industry_plans where id=item.id;
 if final_status='cancelled' then cancelled:=cancelled+1;
 elsif final_status='completed' then
 if item.has_cancelled then partial:=partial+1; else settled:=settled+1; end if;
 else raise exception 'Unexpected terminal status'; end if;
 exception when others then
 errors:=errors+1;
 raise warning 'NPC tour settlement failed for % (SQLSTATE %)',item.id,sqlstate;
 end;
 end loop;
 return jsonb_build_object('status','processed','settled',settled,'partial',partial,'cancelled',cancelled,'deferred',deferred,'errors',errors);
end;
$$;
revoke all on function public.process_npc_industry_due_tours() from public,anon,authenticated,service_role;
comment on function public.process_npc_industry_due_tours() is 'Operator-only bounded settlement of due tours, including cancelled dates. No schedule or player balance changes.';
