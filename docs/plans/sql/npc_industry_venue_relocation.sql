create table public.npc_industry_venue_relocations (
 plan_id uuid primary key references public.npc_industry_gig_proposals(plan_id),
 old_venue_id uuid not null,
 new_venue_id uuid not null,
 relocated_at timestamptz not null default statement_timestamp(),
 check(old_venue_id<>new_venue_id)
);
alter table public.npc_industry_venue_relocations enable row level security;
revoke all on public.npc_industry_venue_relocations from public,anon,authenticated,service_role;
grant select on public.npc_industry_venue_relocations to service_role;
create function public.relocate_npc_industry_gig(p_plan uuid,p_venue uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare q public.npc_industry_gig_proposals%rowtype; prior uuid;
begin
 if p_plan is null or p_venue is null then return false; end if;
 lock table public.npc_industry_plans in share row exclusive mode;
 perform 1 from public.npc_industry_config where singleton and enabled and not dry_run for update;
 if not found then return false; end if;
 select new_venue_id into prior from public.npc_industry_venue_relocations where plan_id=p_plan;
 if found then return prior=p_venue; end if;
 select * into q from public.npc_industry_gig_proposals where plan_id=p_plan for update;
 if not found then return false; end if;
 -- Fail quickly rather than blocking ongoing player booking writes.
 lock table public.gigs in share mode nowait;
 perform 1 from public.venues where id in (q.venue_id,p_venue) order by id for update nowait;
 if not exists(select 1 from public.npc_industry_plans p join public.venues v on v.id=q.venue_id
 where p.id=p_plan and p.status in ('proposed','committed') and
 (v.capacity is distinct from q.capacity or exists(select 1 from public.gigs g where g.venue_id=q.venue_id and (g.scheduled_date at time zone 'UTC')::date=(q.starts_at at time zone 'UTC')::date and g.status is distinct from 'cancelled'))) then return false; end if;
 if not exists(select 1 from public.find_npc_industry_alternative_venues(p_plan) v where v.venue_id=p_venue) then return false; end if;
 -- Existing support invitations may be venue-specific; defer those gigs for review.
 if exists(select 1 from public.npc_industry_support_invitations where plan_id=p_plan and status='pending') then return false; end if;
 update public.npc_industry_gig_proposals set venue_id=p_venue where plan_id=p_plan;
 insert into public.npc_industry_venue_relocations(plan_id,old_venue_id,new_venue_id) values(p_plan,q.venue_id,p_venue);
 update public.npc_industry_venue_conflicts set resolved_at=statement_timestamp() where plan_id=p_plan;
 return true;
exception when lock_not_available or unique_violation then return false;
end;
$$;
revoke all on function public.relocate_npc_industry_gig(uuid,uuid) from public,anon,authenticated,service_role;
comment on function public.relocate_npc_industry_gig(uuid,uuid) is 'Operator-only one-time same-city same-capacity relocation, with transactional availability recheck. No player booking, ticket or travel changes. Pending support invitations defer relocation.';
