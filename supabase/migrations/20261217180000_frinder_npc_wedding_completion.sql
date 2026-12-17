-- Charge only at ceremony completion, not when saving a draft.
create table public.frinder_npc_marriage_receipts (
 romance_id uuid primary key references public.romantic_relationships(id) on delete cascade,
 profile_id uuid not null references public.profiles(id),
 npc_id uuid not null, ceremony_at timestamptz not null, completed_at timestamptz not null default now(),
 tier text not null, guest_count integer not null, cost_cents bigint not null,
 transaction_id uuid not null unique references public.financial_transactions(id)
);
alter table public.frinder_npc_marriage_receipts enable row level security;
revoke all on public.frinder_npc_marriage_receipts from public,anon,authenticated;
create function public.frinder_complete_npc_wedding(p_actor uuid,p_name text,p_expected_updated_at timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare bond public.romantic_relationships%rowtype; plan public.frinder_npc_wedding_plans%rowtype;
 receipt public.frinder_npc_marriage_receipts%rowtype; payment jsonb; tx uuid;
begin
 if auth.uid() is null or p_name is null or p_name not in ('Maya','Eli','June','Sam','Alex','Nia') then raise exception 'Unavailable'; end if;
 perform 1 from public.profiles where id=p_actor and user_id=auth.uid() and age>=18 and is_active and deleted_at is null for update;
 if not found then raise exception 'Character unavailable'; end if;
 select * into bond from public.romantic_relationships where partner_a_id=p_actor and partner_a_type='player'
 and partner_b_id=md5('rockmundo:frinder:v1:'||p_name)::uuid and partner_b_type='npc'
 and metadata->>'source'='frinder' for update;
 if not found then raise exception 'Relationship unavailable'; end if;
 select * into receipt from public.frinder_npc_marriage_receipts where romance_id=bond.id;
 if found then return to_jsonb(receipt); end if;
 if not bond.is_active or bond.stage<>'engaged' then raise exception 'Active engagement required'; end if;
 select * into plan from public.frinder_npc_wedding_plans where romance_id=bond.id for update;
 if not found or p_expected_updated_at is distinct from plan.updated_at or plan.ceremony_at>now() then raise exception 'Ceremony not due or plan changed'; end if;
 if exists(select 1 from public.marriages where status in ('proposed','accepted','active','separated') and p_actor in (partner_a_id,partner_b_id))
 or exists(select 1 from public.romantic_relationships r where r.id<>bond.id and r.is_active
 and r.stage in ('exclusive','public_relationship','engaged','married')
 and ((r.partner_a_type='player' and r.partner_a_id=p_actor) or (r.partner_b_type='player' and r.partner_b_id=p_actor)))
 then raise exception 'Resolve existing commitments first'; end if;
 if bond.commitment_score<80 or bond.tension_score>25 then raise exception 'Relationship not ready for ceremony'; end if;
 if not exists(select 1 from public.financial_accounts where owner_type='player' and owner_id=p_actor
 and is_primary and account_status='active' and default_currency_code='USD' and available_balance_minor>=plan.estimated_cost_cents)
 then raise exception 'Insufficient USD wallet funds'; end if;
 payment:=public.finance_debit_player_personal_cash(p_actor,plan.estimated_cost_cents,'system_fee',
 'NPC wedding ceremony','frinder-wedding:'||bond.id::text,jsonb_build_object('romance_id',bond.id));
 tx:=(payment->>'transactionId')::uuid;
 if tx is null then raise exception 'Payment not confirmed'; end if;
 insert into public.frinder_npc_marriage_receipts(romance_id,profile_id,npc_id,ceremony_at,tier,guest_count,cost_cents,transaction_id)
 values(bond.id,p_actor,bond.partner_b_id,plan.ceremony_at,plan.tier,plan.guest_count,plan.estimated_cost_cents,tx)
 returning * into receipt;
 update public.romantic_relationships set stage='married',stage_changed_at=now(),updated_at=now()
 where id=bond.id;
 insert into public.romantic_events(romance_id,event_type,old_stage,new_stage,description)
 values(bond.id,'stage_advance','engaged','married','NPC wedding ceremony completed.');
 return to_jsonb(receipt);
end $$;
revoke all on function public.frinder_complete_npc_wedding(uuid,text,timestamptz) from public,anon;
grant execute on function public.frinder_complete_npc_wedding(uuid,text,timestamptz) to authenticated;
