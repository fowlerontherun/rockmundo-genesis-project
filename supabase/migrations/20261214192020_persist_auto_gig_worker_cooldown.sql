alter table public.gigs add column if not exists auto_worker_next_at timestamptz, add column if not exists auto_worker_failures integer not null default 0, add column if not exists auto_worker_last_at timestamptz;
create or replace function public.claim_gig_auto_worker(p_gig_id uuid) returns boolean language plpgsql security invoker set search_path=pg_catalog,public as $$
declare n int;
begin
update public.gigs set auto_worker_last_at=now(),auto_worker_next_at=now()+interval '5 minutes' where id=p_gig_id and status='in_progress' and (auto_worker_next_at is null or auto_worker_next_at<=now()) and (completion_claimed_at is null or completion_claimed_at<=now()-interval '5 minutes');
get diagnostics n=row_count;
return n=1;
end $$;
create or replace function public.finish_gig_auto_worker(p_gig_id uuid,p_failed boolean) returns void language sql security invoker set search_path=pg_catalog,public as $$
update public.gigs set auto_worker_failures=case when p_failed then least(auto_worker_failures+1,10) else 0 end,auto_worker_next_at=case when p_failed then now()+make_interval(mins=>least(120,15*power(2,least(auto_worker_failures,3))::int)) else null end where id=p_gig_id;
$$;
revoke all on function public.claim_gig_auto_worker(uuid),public.finish_gig_auto_worker(uuid,boolean) from public,anon,authenticated;
grant execute on function public.claim_gig_auto_worker(uuid),public.finish_gig_auto_worker(uuid,boolean) to service_role;
