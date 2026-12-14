-- Candidate only. Apply in a single transaction on a disposable full schema.
-- Do not run against legacy production: canonical columns and relations must exist.
-- No activation, unlock routes, player progress, XP awards or changes to existing skills.
create temporary table animal_skill_seed (
  slug text primary key, display_name text not null, description text not null,
  stage text not null,tier text not null,skill_type text not null,display_order integer not null
) on commit drop;
insert into animal_skill_seed values
  ('animal_basic_care','Basic Animal Care','Understand everyday welfare, safe accommodation and responsible companionship.','foundation','basic','foundation',2000),
  ('animal_nutrition','Animal Nutrition','Learn appropriate feeding routines and nutrition for each species.','foundation','basic','foundation',2001),
  ('animal_behaviour','Animal Behaviour','Recognise animal signals and develop positive, patient interactions.','foundation','basic','foundation',2002),
  ('animal_small_animal_care','Small Animal Care','Develop welfare knowledge for hamsters, rabbits and guinea pigs.','specialisation','basic','specialist',2003),
  ('animal_dog_training','Dog Training','Build positive training routines, reliable commands and canine confidence.','specialisation','basic','specialist',2004),
  ('animal_feline_care','Feline Care','Understand feline enrichment, care and handling.','specialisation','basic','specialist',2005),
  ('animal_grooming','Animal Grooming','Maintain coats and learn species-appropriate grooming routines.','specialisation','basic','specialist',2006),
  ('animal_handling','Animal Handling','Learn calm, humane and safe handling for different animals.','specialisation','basic','specialist',2007),
  ('animal_first_aid','Animal First Aid','Recognise simulated welfare concerns and arrange appropriate veterinary care.','specialisation','basic','specialist',2008),
  ('animal_genetics','Animal Genetics','Understand inherited characteristics and responsible pairing constraints.','advanced','professional','specialist',2009),
  ('animal_breeding','Animal Breeding','Plan welfare-first breeding, capacity and recovery requirements.','advanced','professional','specialist',2010),
  ('animal_veterinary_science','Veterinary Science','Develop in-game veterinary knowledge for future professional services.','advanced','professional','specialist',2011),
  ('animal_equine_care','Equine Care','Learn horse welfare and stable management after horses are introduced.','future','basic','specialist',2012),
  ('animal_horse_riding','Horse Riding','Develop riding skills after equine ownership is available.','future','basic','specialist',2013),
  ('animal_exotic_care','Exotic Animal Care','Learn specialised environments and enrichment for future exotic species.','future','basic','specialist',2014),
  ('animal_aquarium_management','Aquarium Management','Learn water quality and aquarium welfare when fish are introduced.','future','basic','specialist',2015);
create temporary table animal_skill_prereq_seed (
  slug text not null references animal_skill_seed(slug),
  prerequisite_slug text not null references animal_skill_seed(slug),
  required_level integer not null check(required_level between 1 and 20),
  primary key(slug,prerequisite_slug)
) on commit drop;
insert into animal_skill_prereq_seed values
  ('animal_nutrition','animal_basic_care',5),
  ('animal_behaviour','animal_basic_care',5),
  ('animal_small_animal_care','animal_basic_care',10),
  ('animal_small_animal_care','animal_nutrition',5),
  ('animal_dog_training','animal_behaviour',10),
  ('animal_feline_care','animal_basic_care',10),
  ('animal_feline_care','animal_behaviour',5),
  ('animal_grooming','animal_basic_care',10),
  ('animal_handling','animal_behaviour',10),
  ('animal_first_aid','animal_basic_care',15),
  ('animal_genetics','animal_behaviour',15),
  ('animal_genetics','animal_nutrition',10),
  ('animal_breeding','animal_genetics',15),
  ('animal_breeding','animal_first_aid',10),
  ('animal_breeding','animal_handling',10),
  ('animal_veterinary_science','animal_first_aid',20),
  ('animal_veterinary_science','animal_nutrition',20),
  ('animal_equine_care','animal_handling',15),
  ('animal_equine_care','animal_nutrition',10),
  ('animal_horse_riding','animal_equine_care',10),
  ('animal_exotic_care','animal_basic_care',15),
  ('animal_exotic_care','animal_nutrition',15),
  ('animal_aquarium_management','animal_basic_care',10);

-- Fail closed on unexpected existing definitions. This is an additive candidate,
-- not a repair that overwrites a player's existing skill definitions or progress.
do $guard$
begin
  if to_regclass('public.skill_catalogue_view') is null
    or to_regclass('public.skill_prerequisites') is null
    or to_regclass('public.skill_unlock_routes') is null then
    raise exception 'canonical_skill_schema_required';
  end if;
  lock table public.skill_definitions in share row exclusive mode;
  if exists(select 1 from public.skill_definitions d join animal_skill_seed s on s.slug=d.slug) then
    raise exception 'animal_skill_slug_already_exists';
  end if;
end $guard$;

insert into public.skill_definitions
(slug,display_name,description,tier_caps,default_unlock_level,category,subcategory,tier,skill_type,
 is_active,is_hidden,is_practiceable,is_foundational,max_level,progression_curve_key,display_order,icon_key)
select slug,display_name,description,'{"max_level":20}'::jsonb,0,'Animal Kingdom',stage,tier,skill_type,
 false,true,false,false,20,'standard_skill',display_order,'paw-print'
from animal_skill_seed;

insert into public.skill_prerequisites(skill_id,prerequisite_skill_id,required_level,prerequisite_type)
select d.id,p.id,s.required_level,'required'
from animal_skill_prereq_seed s join public.skill_definitions d on d.slug=s.slug
join public.skill_definitions p on p.slug=s.prerequisite_slug;

-- The canonical prerequisite graph is descriptive until every unlock/award path
-- enforces it. Older tier checks may support just one parent; do not enable these.
do $verify$
begin
  if (select count(*) from public.skill_definitions d join animal_skill_seed s on s.slug=d.slug
    where not d.is_active and d.is_hidden and not d.is_practiceable and not d.is_foundational and d.max_level=20)<>16
    or (select count(*) from public.skill_prerequisites p join public.skill_definitions d on d.id=p.skill_id
    join animal_skill_seed s on s.slug=d.slug)<>23
    or exists(select 1 from public.skill_catalogue_view v join animal_skill_seed s on s.slug=v.slug)
    or exists(select 1 from public.skill_unlock_routes u join public.skill_definitions d on d.id=u.skill_id join animal_skill_seed s on s.slug=d.slug)
    or exists(select 1 from public.skill_progress p join animal_skill_seed s on s.slug=p.skill_slug) then
    raise exception 'animal_skill_candidate_not_inert';
  end if;
end $verify$;
