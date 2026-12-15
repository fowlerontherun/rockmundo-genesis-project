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
