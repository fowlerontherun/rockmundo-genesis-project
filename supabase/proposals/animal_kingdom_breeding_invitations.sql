-- Undeployed consent candidate. No exposed RPC, discovery, notification,
-- capacity reservation, mating, pregnancy, or change to breeding blockers.
create table animal_kingdom.breeding_invitation_control (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false
);
insert into animal_kingdom.breeding_invitation_control(singleton) values(true);
alter table animal_kingdom.breeding_invitation_control enable row level security;
revoke all on animal_kingdom.breeding_invitation_control from public,anon,authenticated,service_role;

create table animal_kingdom.breeding_invitations (
  id uuid primary key default gen_random_uuid(),
  sender_profile_id uuid not null references public.profiles(id) on delete cascade,
  recipient_profile_id uuid not null references public.profiles(id) on delete cascade,
  sender_pet_id uuid not null references public.player_pets(id) on delete cascade,
  recipient_pet_id uuid not null references public.player_pets(id) on delete cascade,
  request_id uuid not null,
  created_at timestamptz not null,
  expires_at timestamptz not null,
  state text not null default 'pending' check(state in ('pending','accepted','declined','withdrawn','expired')),
  responded_at timestamptz,
  check(sender_profile_id<>recipient_profile_id and sender_pet_id<>recipient_pet_id),
  check(expires_at=created_at+interval '72 hours'),
  check((state='pending')=(responded_at is null)),
  unique(sender_profile_id,request_id)
);
alter table animal_kingdom.breeding_invitations enable row level security;
revoke all on animal_kingdom.breeding_invitations from public,anon,authenticated,service_role;
create unique index breeding_invitation_open_pair on animal_kingdom.breeding_invitations
  (least(sender_pet_id,recipient_pet_id),greatest(sender_pet_id,recipient_pet_id))
  where state in ('pending','accepted');

-- All internal functions are invoker-only and inaccessible to client roles.
-- The authenticated identity is still checked for eventual trusted wrappers.
create function animal_kingdom.invitation_actor(p_profile uuid)
returns boolean language sql stable security invoker set search_path=pg_catalog as $actor$
  select coalesce(auth.uid() is not null and p_profile=public.current_active_player_profile_id()
    and exists(select 1 from public.profiles p where p.id=p_profile and p.user_id=auth.uid()
      and p.is_active is true and p.deleted_at is null and p.died_at is null),false);
$actor$;
revoke all on function animal_kingdom.invitation_actor(uuid) from public,anon,authenticated,service_role;

-- Remain closed until the private dog review module is installed.
create function animal_kingdom.reviewed_dog_pair(uuid,uuid,uuid,uuid)
returns boolean language sql security invoker set search_path=pg_catalog as $$ select false $$;
revoke all on function animal_kingdom.reviewed_dog_pair(uuid,uuid,uuid,uuid) from public,anon,authenticated,service_role;

-- Shared lock order for both parties and pets. Recheck current ownership,
-- availability and basic model compatibility; this is NOT breeding eligibility.
create function animal_kingdom.invitation_pair_current(p_sender uuid,p_recipient uuid,p_a uuid,p_b uuid)
returns boolean language plpgsql security invoker set search_path=pg_catalog as $pair$
begin
  perform 1 from public.profiles where id in(p_sender,p_recipient) order by id for update;
  perform 1 from public.player_pets where id in(p_a,p_b) order by id for update;
  return p_sender<>p_recipient and p_a<>p_b
    and (select count(*) from public.profiles where id in(p_sender,p_recipient)
      and is_active is true and deleted_at is null and died_at is null)=2
    and (animal_kingdom.reviewed_dog_pair(p_sender,p_recipient,p_a,p_b) or (exists(select 1 from public.player_pets a
      join public.player_pets b on b.id=p_b
      join animal_kingdom.pet_genomes ga on ga.pet_id=a.id
      join animal_kingdom.pet_genomes gb on gb.pet_id=b.id
      where a.id=p_a and a.profile_id=p_sender and b.profile_id=p_recipient
        and a.breed_id='hamster:syrian' and b.breed_id='hamster:syrian'
        and a.memorialized_at is null and b.memorialized_at is null and ga.sex<>gb.sex)
    and animal_kingdom.pet_relatedness(p_a,p_b)='unrelated_in_model'));
end $pair$;
revoke all on function animal_kingdom.invitation_pair_current(uuid,uuid,uuid,uuid) from public,anon,authenticated,service_role;

create function animal_kingdom.create_breeding_invitation(p_sender uuid,p_recipient uuid,p_a uuid,p_b uuid,p_request uuid)
returns uuid language plpgsql security invoker set search_path=pg_catalog as $invite$
declare
  v animal_kingdom.breeding_invitations;
  v_now timestamptz;
begin
  perform 1 from animal_kingdom.breeding_invitation_control where singleton and enabled for share;
  if not found then raise exception 'breeding_invitations_disabled'; end if;
  if not animal_kingdom.invitation_actor(p_sender) then raise exception 'invitation_actor_required' using errcode='42501'; end if;
  if p_request is null or p_recipient is null or p_a is null or p_b is null then raise exception 'invalid_invitation'; end if;
  if animal_kingdom.invitation_pair_current(p_sender,p_recipient,p_a,p_b) is distinct from true
    or not animal_kingdom.invitation_actor(p_sender) then raise exception 'invitation_pair_unavailable'; end if;
  select * into v from animal_kingdom.breeding_invitations where sender_profile_id=p_sender and request_id=p_request;
  if found then
    if v.recipient_profile_id<>p_recipient or v.sender_pet_id<>p_a or v.recipient_pet_id<>p_b then raise exception 'invitation_request_conflict'; end if;
    return v.id;
  end if;
  v_now:=clock_timestamp();
  update animal_kingdom.breeding_invitations set state='expired',responded_at=v_now
    where least(sender_pet_id,recipient_pet_id)=least(p_a,p_b)
      and greatest(sender_pet_id,recipient_pet_id)=greatest(p_a,p_b)
      and state in ('pending','accepted') and expires_at<=v_now;
  if exists(select 1 from animal_kingdom.breeding_invitations
    where least(sender_pet_id,recipient_pet_id)=least(p_a,p_b)
      and greatest(sender_pet_id,recipient_pet_id)=greatest(p_a,p_b)
      and state in ('pending','accepted')) then raise exception 'invitation_already_open'; end if;
  insert into animal_kingdom.breeding_invitations(sender_profile_id,recipient_profile_id,sender_pet_id,recipient_pet_id,request_id,created_at,expires_at)
    values(p_sender,p_recipient,p_a,p_b,p_request,v_now,v_now+interval '72 hours') returning * into v;
  return v.id;
end $invite$;
revoke all on function animal_kingdom.create_breeding_invitation(uuid,uuid,uuid,uuid,uuid) from public,anon,authenticated,service_role;

create function animal_kingdom.respond_breeding_invitation(p_actor uuid,p_id uuid,p_action text)
returns text language plpgsql security invoker set search_path=pg_catalog as $respond$
declare
  v animal_kingdom.breeding_invitations;
  v_now timestamptz;
  v_valid boolean;
  v_enabled boolean;
begin
  select enabled into v_enabled from animal_kingdom.breeding_invitation_control where singleton for share;
  if p_action is null or p_action not in ('accept','decline','withdraw') then raise exception 'invalid_invitation_action'; end if;
  if not animal_kingdom.invitation_actor(p_actor) then raise exception 'invitation_actor_required' using errcode='42501'; end if;
  select * into v from animal_kingdom.breeding_invitations where id=p_id;
  if not found or p_actor not in(v.sender_profile_id,v.recipient_profile_id)
    or (p_action in ('accept','decline') and p_actor<>v.recipient_profile_id) then
    raise exception 'invitation_not_available' using errcode='42501';
  end if;
  v_valid:=animal_kingdom.invitation_pair_current(v.sender_profile_id,v.recipient_profile_id,v.sender_pet_id,v.recipient_pet_id);
  select * into v from animal_kingdom.breeding_invitations where id=p_id for update;
  if not found or not animal_kingdom.invitation_actor(p_actor) then raise exception 'invitation_not_available' using errcode='42501'; end if;
  if v.state not in ('pending','accepted') then return v.state; end if;
  v_now:=clock_timestamp();
  if v.expires_at<=v_now then
    update animal_kingdom.breeding_invitations set state='expired',responded_at=v_now where id=p_id;
    return 'expired';
  end if;
  if p_action='withdraw' then
    update animal_kingdom.breeding_invitations set state='withdrawn',responded_at=v_now where id=p_id;
    return 'withdrawn';
  end if;
  if p_action='decline' then
    if v.state='accepted' then raise exception 'withdraw_accepted_consent'; end if;
    update animal_kingdom.breeding_invitations set state='declined',responded_at=v_now where id=p_id;
    return 'declined';
  end if;
  if v_enabled is distinct from true then raise exception 'breeding_invitations_disabled'; end if;
  if v_valid is distinct from true then raise exception 'invitation_pair_unavailable'; end if;
  if v.state='accepted' then return 'accepted'; end if;
  update animal_kingdom.breeding_invitations set state='accepted',responded_at=v_now where id=p_id;
  return 'accepted';
end $respond$;
revoke all on function animal_kingdom.respond_breeding_invitation(uuid,uuid,text) from public,anon,authenticated,service_role;
