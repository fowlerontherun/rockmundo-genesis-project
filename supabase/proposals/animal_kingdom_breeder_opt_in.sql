-- Undeployed opt-in discovery; private only. No reproduction or public search.
create table animal_kingdom.breeder_opt_ins (
  pet_id uuid primary key references public.player_pets(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  opted_in_at timestamptz not null default clock_timestamp()
);
alter table animal_kingdom.breeder_opt_ins enable row level security;
revoke all on animal_kingdom.breeder_opt_ins from public,anon,authenticated,service_role;
create index breeder_opt_ins_profile_idx on animal_kingdom.breeder_opt_ins(profile_id);

-- Missing row means no consent to receive or send invitations.
create function animal_kingdom.set_breeder_opt_in(p_profile uuid,p_pet uuid,p_enabled boolean)
returns boolean language plpgsql security invoker set search_path=pg_catalog as $opt$
declare
  v_now timestamptz;
begin
  if p_enabled is null or not animal_kingdom.invitation_actor(p_profile) then
    raise exception 'breeder_actor_required' using errcode='42501';
  end if;
  perform 1 from animal_kingdom.breeding_invitation_control where singleton for share;
  perform 1 from public.profiles where id=p_profile for update;
  if not animal_kingdom.invitation_actor(p_profile) then raise exception 'breeder_actor_required' using errcode='42501'; end if;
  perform 1 from public.player_pets where id=p_pet and profile_id=p_profile for update;
  if not found then raise exception 'breeder_pet_unavailable' using errcode='42501'; end if;
  if not p_enabled then
    delete from animal_kingdom.breeder_opt_ins where pet_id=p_pet and profile_id=p_profile;
    v_now:=clock_timestamp();
    update animal_kingdom.breeding_invitations
      set state=case when expires_at<=v_now then 'expired' else 'withdrawn' end,responded_at=v_now
      where (sender_pet_id=p_pet or recipient_pet_id=p_pet) and state in ('pending','accepted');
    return false;
  end if;
  if not exists(select 1 from animal_kingdom.breeding_invitation_control where singleton and enabled) then
    raise exception 'breeding_invitations_disabled';
  end if;
  if not exists(select 1 from public.player_pets pp join animal_kingdom.pet_genomes g on g.pet_id=pp.id
    join animal_kingdom.pet_parentage l on l.pet_id=pp.id
    where pp.id=p_pet and pp.profile_id=p_profile and pp.breed_id='hamster:syrian' and pp.memorialized_at is null)
    and not exists(select 1 from public.player_pets d join public.pet_breeds b on b.id=d.breed_id
      join public.pet_species_care_rules r on r.species=b.species
      where d.id=p_pet and d.profile_id=p_profile and d.memorialized_at is null
        and b.species='dog' and b.id<>'dog:mixed' and r.pilot_enabled) then
    raise exception 'breeder_pet_unavailable';
  end if;
  insert into animal_kingdom.breeder_opt_ins(pet_id,profile_id) values(p_pet,p_profile)
    on conflict(pet_id) do update set profile_id=excluded.profile_id
    where animal_kingdom.breeder_opt_ins.profile_id<>excluded.profile_id;
  return true;
end $opt$;
revoke all on function animal_kingdom.set_breeder_opt_in(uuid,uuid,boolean) from public,anon,authenticated,service_role;

-- Enforce at the invitation write boundary, including internal callers.
-- Existing invitation helpers hold ordered profile/pet locks.
-- Per-profile daily limits: 3 sent / 5 received, including closed invitations.
create function animal_kingdom.guard_breeding_opt_in()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $guard$
begin
  if tg_op='UPDATE' then
    if new.state<>'accepted' or old.state='accepted' then return new; end if;
  end if;
  if not exists(select 1 from animal_kingdom.breeder_opt_ins o where o.pet_id=new.sender_pet_id and o.profile_id=new.sender_profile_id)
    or not exists(select 1 from animal_kingdom.breeder_opt_ins o where o.pet_id=new.recipient_pet_id and o.profile_id=new.recipient_profile_id) then
    raise exception 'breeder_pair_not_opted_in';
  end if;
  if tg_op='INSERT' then
    if (select count(*) from animal_kingdom.breeding_invitations where sender_profile_id=new.sender_profile_id and created_at>clock_timestamp()-interval '24 hours')>=3
      or (select count(*) from animal_kingdom.breeding_invitations where recipient_profile_id=new.recipient_profile_id and created_at>clock_timestamp()-interval '24 hours')>=5 then
      raise exception 'breeder_invitation_limit';
    end if;
  end if;
  return new;
end $guard$;
revoke all on function animal_kingdom.guard_breeding_opt_in() from public,anon,authenticated,service_role;
create trigger guard_breeding_opt_in before insert or update of state on animal_kingdom.breeding_invitations
for each row execute function animal_kingdom.guard_breeding_opt_in();

-- Only returns opted-in compatible potential matches. This is not eligibility.
-- Bounded, cursor-based private search; no owner account IDs or hidden genes.
create function animal_kingdom.discover_breeders(p_profile uuid,p_pet uuid,p_after uuid default null,p_limit integer default 20)
returns table(pet_id uuid,profile_id uuid,pet_name text,breed_id text)
language plpgsql stable security invoker set search_path=pg_catalog as $discover$
begin
  if not animal_kingdom.invitation_actor(p_profile) then raise exception 'breeder_actor_required' using errcode='42501'; end if;
  if p_limit is null or p_limit not between 1 and 50 then raise exception 'invalid_discovery_limit'; end if;
  if not exists(select 1 from animal_kingdom.breeding_invitation_control where singleton and enabled) then return; end if;
  return query
  select b.id,b.profile_id,b.name,b.breed_id
  from public.player_pets a
  join animal_kingdom.breeder_opt_ins oa on oa.pet_id=a.id and oa.profile_id=a.profile_id
  join animal_kingdom.pet_genomes ga on ga.pet_id=a.id
  join public.player_pets b on b.breed_id=a.breed_id and b.profile_id<>a.profile_id
  join animal_kingdom.breeder_opt_ins ob on ob.pet_id=b.id and ob.profile_id=b.profile_id
  join animal_kingdom.pet_genomes gb on gb.pet_id=b.id
  join public.profiles pb on pb.id=b.profile_id
  where a.id=p_pet and a.profile_id=p_profile and a.breed_id='hamster:syrian'
    and a.memorialized_at is null and b.memorialized_at is null and ga.sex<>gb.sex
    and pb.is_active is true and pb.deleted_at is null and pb.died_at is null
    and (p_after is null or b.id>p_after)
    and animal_kingdom.pet_relatedness(a.id,b.id)='unrelated_in_model'
  order by b.id limit p_limit;
end $discover$;
revoke all on function animal_kingdom.discover_breeders(uuid,uuid,uuid,integer) from public,anon,authenticated,service_role;
