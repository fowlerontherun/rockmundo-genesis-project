-- Planning only. No money, fame, legal marriage state or calendar reservation.
create table public.frinder_npc_wedding_plans (
 romance_id uuid primary key references public.romantic_relationships(id) on delete cascade,
 tier text not null check(tier in ('courthouse','small','medium','grand','legendary')),
 guest_count integer not null check(guest_count between 0 and 500),
 estimated_cost_cents bigint not null check(estimated_cost_cents>=0),
 ceremony_at timestamptz not null,
 updated_at timestamptz not null default now()
);
alter table public.frinder_npc_wedding_plans enable row level security;
revoke all on public.frinder_npc_wedding_plans from public,anon,authenticated;
create function public.frinder_npc_wedding_plan(p_actor uuid,p_name text,p_action text default 'read',p_tier text default null,p_guests integer default null,p_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare bond public.romantic_relationships%rowtype; plan public.frinder_npc_wedding_plans%rowtype; base bigint;
begin
 if auth.uid() is null or p_name is null or p_name not in ('Maya','Eli','June','Sam','Alex','Nia') then raise exception 'Unavailable'; end if;
 perform 1 from public.profiles where id=p_actor and user_id=auth.uid() and age>=18 and is_active and deleted_at is null for update;
 if not found then raise exception 'Character unavailable'; end if;
 select * into bond from public.romantic_relationships where partner_a_id=p_actor and partner_a_type='player'
 and partner_b_id=md5('rockmundo:frinder:v1:'||p_name)::uuid and partner_b_type='npc'
 and metadata->>'source'='frinder' and stage='engaged' and is_active for update;
 if not found then raise exception 'Active engagement required'; end if;
 if p_action='save' then
 if exists(select 1 from public.marriages where status in ('proposed','accepted','active','separated')
 and p_actor in (partner_a_id,partner_b_id)) then raise exception 'Resolve existing marriage commitments first'; end if;
 if exists(select 1 from public.romantic_relationships r where r.id<>bond.id and r.is_active
 and r.stage in ('exclusive','public_relationship','engaged','married')
 and ((r.partner_a_type='player' and r.partner_a_id=p_actor) or (r.partner_b_type='player' and r.partner_b_id=p_actor)))
 then raise exception 'Resolve existing romantic commitments first'; end if;
 base:=case p_tier when 'courthouse' then 50000 when 'small' then 500000 when 'medium' then 2500000 when 'grand' then 10000000 when 'legendary' then 50000000 end;
 if base is null or p_guests is null or p_guests not between 0 and 500 or p_at is null or not isfinite(p_at)
 or p_at<now()+interval '1 hour' or p_at>now()+interval '90 days' then raise exception 'Invalid ceremony plan'; end if;
 insert into public.frinder_npc_wedding_plans(romance_id,tier,guest_count,estimated_cost_cents,ceremony_at)
 values(bond.id,p_tier,p_guests,base+(base/1000)*p_guests,p_at)
 on conflict(romance_id) do update set tier=excluded.tier,guest_count=excluded.guest_count,
 estimated_cost_cents=excluded.estimated_cost_cents,ceremony_at=excluded.ceremony_at,updated_at=now();
 elsif p_action='cancel' then delete from public.frinder_npc_wedding_plans where romance_id=bond.id;
 elsif p_action is distinct from 'read' then raise exception 'Unknown action'; end if;
 select * into plan from public.frinder_npc_wedding_plans where romance_id=bond.id;
 return jsonb_build_object('plan',case when plan.romance_id is null then null else to_jsonb(plan) end,'planning_only',true);
end $$;
revoke all on function public.frinder_npc_wedding_plan(uuid,text,text,text,integer,timestamptz) from public,anon;
grant execute on function public.frinder_npc_wedding_plan(uuid,text,text,text,integer,timestamptz) to authenticated;
create function public.frinder_clear_ended_wedding_plan() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not new.is_active or new.stage<>'engaged' then
 delete from public.frinder_npc_wedding_plans where romance_id=new.id;
 end if;
 return new;
end $$;
revoke all on function public.frinder_clear_ended_wedding_plan() from public,anon,authenticated;
create trigger frinder_clear_ended_wedding_plan after update of stage,is_active on public.romantic_relationships
for each row execute function public.frinder_clear_ended_wedding_plan();
