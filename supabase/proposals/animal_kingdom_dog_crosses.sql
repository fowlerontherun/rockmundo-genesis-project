-- Fictional first-generation previews only. Never grants breeding eligibility.
create table animal_kingdom.dog_crosses (
  shape_id text not null references public.pet_breeds(id),
  coat_id text not null references public.pet_breeds(id),
  display_name text not null unique,
  check(shape_id like 'dog:%' and coat_id like 'dog:%' and shape_id<>coat_id
    and shape_id<>'dog:mixed' and coat_id<>'dog:mixed')
);
create unique index dog_cross_pair on animal_kingdom.dog_crosses
  (least(shape_id,coat_id),greatest(shape_id,coat_id));
alter table animal_kingdom.dog_crosses enable row level security;
revoke all on animal_kingdom.dog_crosses from public,anon,authenticated,service_role;
insert into animal_kingdom.dog_crosses(shape_id,coat_id,display_name) values
  ('dog:poodle','dog:labrador','Labradoodle'),
  ('dog:poodle','dog:golden-retriever','Goldendoodle'),
  ('dog:poodle','dog:cocker-spaniel','Cockapoo'),
  ('dog:poodle','dog:springer-spaniel','Springerdoodle'),
  ('dog:poodle','dog:border-collie','Bordoodle'),
  ('dog:poodle','dog:bernese','Bernedoodle'),
  ('dog:poodle','dog:bichon','Bichpoo'),
  ('dog:poodle','dog:german-shepherd','Shepadoodle'),
  ('dog:poodle','dog:dalmatian','Dalmadoodle'),
  ('dog:poodle','dog:beagle','Poogle'),
  ('dog:golden-retriever','dog:labrador','Goldador'),
  ('dog:border-collie','dog:labrador','Borador'),
  ('dog:golden-retriever','dog:border-collie','Golden Collie'),
  ('dog:german-shepherd','dog:labrador','Sheprador'),
  ('dog:golden-retriever','dog:german-shepherd','Golden Shepherd'),
  ('dog:bernese','dog:golden-retriever','Golden Mountain Dog'),
  ('dog:bernese','dog:labrador','Labernese'),
  ('dog:springer-spaniel','dog:cocker-spaniel','Sprocker'),
  ('dog:jack-russell','dog:beagle','Jackabee'),
  ('dog:cocker-spaniel','dog:beagle','Bocker'),
  ('dog:bichon','dog:cocker-spaniel','Cockachon'),
  ('dog:papillon','dog:bichon','Papichon'),
  ('dog:papillon','dog:chihuahua','Chion'),
  ('dog:jack-russell','dog:chihuahua','Jack Chi'),
  ('dog:papillon','dog:jack-russell','Papijack'),
  ('dog:shetland-sheepdog','dog:border-collie','Border Sheepdog'),
  ('dog:whippet','dog:greyhound','Longdog'),
  ('dog:labrador','dog:dalmatian','Dalmador'),
  ('dog:border-collie','dog:german-shepherd','Shollie'),
  ('dog:springer-spaniel','dog:beagle','Spreagle'),
  ('dog:samoyed','dog:golden-retriever','Golden Sammy'),
  ('dog:german-shepherd','dog:bernese','Euro Mountain Sheparnese');

-- The portrait key stays stable when the caller reverses parent order.
create function animal_kingdom.dog_cross_preview(p_a text,p_b text)
returns table(shape_id text,coat_id text,display_name text)
language sql stable strict security invoker set search_path=pg_catalog as $$
  select d.shape_id,d.coat_id,d.display_name from animal_kingdom.dog_crosses d
  where least(d.shape_id,d.coat_id)=least(p_a,p_b)
    and greatest(d.shape_id,d.coat_id)=greatest(p_a,p_b);
$$;
revoke all on function animal_kingdom.dog_cross_preview(text,text) from public,anon,authenticated,service_role;

-- Private fictional F1 calculator. A future pregnancy transaction must supply
-- server snapshots and persist the results. This grants no breeding permission.
create function animal_kingdom.dog_puppy_v1(
  litter uuid, sibling integer, maternal text, paternal text, mother_trait text, father_trait text
) returns table(puppy_id uuid,cross_name text,shape_id text,coat_id text,sex text,
                trait text,lifespan_game_days integer)
language sql stable strict security invoker set search_path=pg_catalog as $$
  with pairing as (
    select d.*,
      mod(animal_kingdom.offspring_draw_v1(litter,sibling,'dog:portrait'),2)=0 as standard,
      ceil((a.lifespan_min_years+b.lifespan_min_years)*180)::integer as lo,
      floor((a.lifespan_max_years+b.lifespan_max_years)*180)::integer as hi,
      animal_kingdom.inherited_personality_v1(mother_trait,father_trait,
        mod(animal_kingdom.offspring_draw_v1(litter,sibling,'dog:trait-source'),100)::integer,
        mod(animal_kingdom.offspring_draw_v1(litter,sibling,'dog:trait'),7)::integer) as personality
    from animal_kingdom.dog_cross_preview(maternal,paternal) d
    join public.pet_breeds a on a.id=maternal and a.species='dog'
    join public.pet_breeds b on b.id=paternal and b.species='dog'
    where sibling between 1 and 32
  )
  select md5('rockmundo:puppy:v1:'||litter::text||':'||sibling::text)::uuid,
    p.display_name,case when standard then p.shape_id else p.coat_id end,
    case when standard then p.coat_id else p.shape_id end,
    case when mod(animal_kingdom.offspring_draw_v1(litter,sibling,'dog:sex'),2)=0
      then 'female' else 'male' end,personality,
    lo+mod(animal_kingdom.offspring_draw_v1(litter,sibling,'dog:lifespan'),hi-lo+1)::integer
  from pairing p where personality is not null and hi>=lo;
$$;
revoke all on function animal_kingdom.dog_puppy_v1(uuid,integer,text,text,text,text)
  from public,anon,authenticated,service_role;

-- Internal snapshots supplied only by a future validated pregnancy transaction.
-- Parent identifiers survive retirement. No public writes or owned pets here.
create table animal_kingdom.dog_litter_plans (
  litter_id uuid primary key,
  mother_id uuid not null,
  father_id uuid not null check(father_id<>mother_id),
  mother_breed text not null,
  father_breed text not null,
  mother_trait text not null,
  father_trait text not null,
  litter_size integer not null check(litter_size between 1 and 32),
  model_version integer not null default 1 check(model_version=1)
);
create table animal_kingdom.puppy_plans (
  litter_id uuid not null references animal_kingdom.dog_litter_plans,
  ordinal integer not null check(ordinal between 1 and 32),
  puppy_id uuid not null unique,
  cross_name text not null,
  shape_id text not null,
  coat_id text not null check(coat_id<>shape_id),
  sex text not null check(sex in ('female','male')),
  trait text not null check(trait in ('playful','curious','shy','affectionate','independent','energetic','calm')),
  lifespan_game_days integer not null check(lifespan_game_days>0),
  primary key(litter_id,ordinal)
);
alter table animal_kingdom.dog_litter_plans enable row level security;
alter table animal_kingdom.puppy_plans enable row level security;
revoke all on animal_kingdom.dog_litter_plans,animal_kingdom.puppy_plans from public,anon,authenticated,service_role;

create function animal_kingdom.reject_dog_plan_change()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
begin
  raise exception 'dog_plan_immutable';
end $$;
revoke all on function animal_kingdom.reject_dog_plan_change() from public,anon,authenticated,service_role;
create trigger lock_litter before update or delete on animal_kingdom.dog_litter_plans
  for each row execute function animal_kingdom.reject_dog_plan_change();
create trigger lock_puppy before update or delete on animal_kingdom.puppy_plans
  for each row execute function animal_kingdom.reject_dog_plan_change();

create function animal_kingdom.save_dog_litter_v1(
  p_id uuid,p_mother uuid,p_father uuid,p_mat text,p_pat text,p_mt text,p_ft text,p_size integer
) returns integer language plpgsql security invoker set search_path=pg_catalog as $$
declare
  h animal_kingdom.dog_litter_plans;
  n integer;
begin
  -- A concurrent retry waits for the original transaction at the unique key.
  insert into animal_kingdom.dog_litter_plans
    (litter_id,mother_id,father_id,mother_breed,father_breed,mother_trait,father_trait,litter_size)
    values(p_id,p_mother,p_father,p_mat,p_pat,p_mt,p_ft,p_size)
    on conflict(litter_id) do nothing;
  if found then
    insert into animal_kingdom.puppy_plans
      (litter_id,ordinal,puppy_id,cross_name,shape_id,coat_id,sex,trait,lifespan_game_days)
      select p_id,i,x.* from generate_series(1,p_size) i
      cross join lateral animal_kingdom.dog_puppy_v1(p_id,i,p_mat,p_pat,p_mt,p_ft) x;
    get diagnostics n=row_count;
  else
    -- Never recalculate from potentially edited breed data.
    select * into strict h from animal_kingdom.dog_litter_plans where litter_id=p_id;
    if (h.mother_id,h.father_id,h.mother_breed,h.father_breed,h.mother_trait,h.father_trait,h.litter_size)
      is distinct from (p_mother,p_father,p_mat,p_pat,p_mt,p_ft,p_size)
      then raise exception 'dog_litter_conflict'; end if;
    select count(*) into n from animal_kingdom.puppy_plans where litter_id=p_id;
  end if;
  if n<>p_size then raise exception 'dog_litter_incomplete'; end if;
  return n;
end $$;
revoke all on function animal_kingdom.save_dog_litter_v1(uuid,uuid,uuid,text,text,text,text,integer)
  from public,anon,authenticated,service_role;
