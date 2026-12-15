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
