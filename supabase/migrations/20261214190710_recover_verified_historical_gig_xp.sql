create or replace function public.recover_verified_gig_xp(p_gig_id uuid) returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare g public.gigs%rowtype; o public.gig_outcomes%rowtype; n int; v_xp int; v_count int; v_total int;
begin
select * into g from public.gigs where id=p_gig_id for update;
if not found or g.status<>'completed' or g.result_ready_at is null then return jsonb_build_object('status','not_ready'); end if;
if exists(select 1 from public.experience_ledger e where e.activity_type='gig_performance' and e.metadata->>'gig_id'=g.id::text) then return jsonb_build_object('status','existing_xp'); end if;
select * into o from public.gig_outcomes where gig_id=g.id;
if not found or o.completed_at is null or o.fame_gained is null or not exists(select 1 from public.gig_financial_settlements where gig_id=g.id) or not exists(select 1 from public.gig_lineup_state where gig_id=g.id and status='finalised') then return jsonb_build_object('status','missing_evidence'); end if;
select count(*) into n from public.gig_performers where gig_id=g.id;
if n=0 or exists(select 1 from public.gig_performers gp where gp.gig_id=g.id and (gp.lineup_status is distinct from 'performed' or gp.performed_at is null or not exists(select 1 from public.band_members bm join public.profiles pr on pr.id=bm.profile_id where bm.band_id=g.band_id and bm.profile_id=gp.profile_id and bm.joined_at<=g.started_at and not coalesce(bm.is_touring_member,false) and pr.user_id is not null))) then return jsonb_build_object('status','unverified_lineup'); end if;
v_xp=greatest(0,floor(floor(o.fame_gained*1.5)/n)::int);
insert into public.experience_ledger(user_id,profile_id,activity_type,xp_amount,metadata)
select pr.user_id,gp.profile_id,'gig_performance',v_xp,jsonb_build_object('gig_id',g.id,'band_id',g.band_id,'transaction_ref','gig-xp-recovery:'||g.id::text,'recovery_source','verified_historical_lineup','rating',o.overall_rating,'attendance',o.actual_attendance)
from public.gig_performers gp join public.profiles pr on pr.id=gp.profile_id where gp.gig_id=g.id;
get diagnostics v_count=row_count;
v_total=v_count*v_xp;
update public.gig_outcomes set total_xp_awarded=v_total where gig_id=g.id;
return jsonb_build_object('status','recovered','performers',v_count,'xp',v_total);
end $$;
revoke all on function public.recover_verified_gig_xp(uuid) from public,anon,authenticated;
grant execute on function public.recover_verified_gig_xp(uuid) to service_role;
