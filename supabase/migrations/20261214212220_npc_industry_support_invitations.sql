create table public.npc_industry_support_invitations (
 plan_id uuid primary key references public.npc_industry_gig_proposals(plan_id),
 band_id uuid not null references public.bands(id),
 invited_at timestamptz not null default statement_timestamp(),
 expires_at timestamptz not null check(expires_at>invited_at),
 status text not null default 'pending' check(status in ('pending','expired','cancelled'))
);
alter table public.npc_industry_support_invitations enable row level security;
revoke all on public.npc_industry_support_invitations from public,anon,authenticated,service_role;
grant select,insert,update on public.npc_industry_support_invitations to service_role;
create function public.stage_npc_industry_support_invitation(p_plan uuid,p_band uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare p public.npc_industry_plans%rowtype;
begin
 lock table public.npc_industry_plans in share row exclusive mode;
 select * into p from public.npc_industry_plans where id=p_plan for update;
 if not found or p.kind<>'gig' or p.status<>'committed' then return false; end if;
 if not exists(select 1 from public.npc_industry_config where singleton and enabled and not dry_run for update) then return false; end if;
 if exists(select 1 from public.npc_industry_support_invitations where plan_id=p.id) then
 return exists(select 1 from public.npc_industry_support_invitations where plan_id=p.id and band_id=p_band and status='pending' and expires_at>statement_timestamp());
 end if;
 if not exists(select 1 from public.find_npc_industry_support_candidates(p.id) c where c.band_id=p_band) then return false; end if;
 if exists(select 1 from public.npc_industry_support_invitations i join public.npc_industry_plans gp on gp.id=i.plan_id where i.band_id=p_band and i.status='pending' and i.expires_at>statement_timestamp() and abs(extract(epoch from gp.scheduled_at-p.scheduled_at))<86400) then return false; end if;
 insert into public.npc_industry_support_invitations(plan_id,band_id,expires_at)
 values(p.id,p_band,least(statement_timestamp()+interval '48 hours',p.scheduled_at-interval '24 hours'));
 return true;
end;
$$;
create function public.expire_npc_industry_support_invitations()
returns integer language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 lock table public.npc_industry_plans in share row exclusive mode;
 update public.npc_industry_support_invitations i set status=case when p.status<>'committed' then 'cancelled' else 'expired' end
 from public.npc_industry_plans p where p.id=i.plan_id and i.status='pending' and (i.expires_at<=statement_timestamp() or p.status<>'committed');
 get diagnostics n=row_count;return n;
end;
$$;
revoke all on function public.stage_npc_industry_support_invitation(uuid,uuid),public.expire_npc_industry_support_invitations() from public,anon,authenticated;
grant execute on function public.stage_npc_industry_support_invitation(uuid,uuid),public.expire_npc_industry_support_invitations() to service_role;
comment on table public.npc_industry_support_invitations is 'Internal pending drafts only. No notification, consent, player booking or acceptance until authoritative integration exists. One invitation per gig initially.';
