begin;
do $$
begin
  if has_table_privilege('authenticated','animal_kingdom.dog_crosses','SELECT')
    or has_function_privilege('authenticated','animal_kingdom.dog_cross_preview(text,text)','EXECUTE')
    or (select count(*) from animal_kingdom.dog_crosses)<>32
    or exists(select 1 from animal_kingdom.dog_crosses d where not exists(
      select 1 from animal_kingdom.dog_cross_preview(d.coat_id,d.shape_id) x
      where (x.shape_id,x.coat_id,x.display_name)=(d.shape_id,d.coat_id,d.display_name)))
    or exists(select 1 from animal_kingdom.dog_cross_preview('dog:poodle','cat:siamese'))
    or exists(select 1 from animal_kingdom.dog_cross_preview('dog:poodle','dog:poodle'))
    or exists(select 1 from animal_kingdom.dog_cross_preview('dog:mixed','dog:labrador'))
    then raise exception 'dog_cross_preview_invalid'; end if;
  begin
    insert into animal_kingdom.dog_crosses values('dog:labrador','dog:poodle','Reversed');
    raise exception 'duplicate_pair_allowed';
  exception when unique_violation then null;
  end;
end $$;

do $$
declare
  seed constant uuid:='a2000000-0000-0000-0000-000000000001';
  d record;
  n integer;
  variants integer;
  identities integer;
begin
  if has_function_privilege('authenticated','animal_kingdom.dog_puppy_v1(uuid,integer,text,text,text,text)','EXECUTE')
    or exists(select 1 from animal_kingdom.dog_puppy_v1(seed,0,'dog:poodle','dog:labrador','calm','shy'))
    or exists(select 1 from animal_kingdom.dog_puppy_v1(seed,1,'dog:poodle','dog:labrador','invalid','shy'))
    or exists(select 1 from animal_kingdom.dog_puppy_v1(seed,1,'dog:poodle','cat:siamese','calm','shy'))
    then raise exception 'invalid_puppy_request'; end if;
  for d in select c.*, (a.lifespan_min_years+b.lifespan_min_years)*180 as lo,
      (a.lifespan_max_years+b.lifespan_max_years)*180 as hi
      from animal_kingdom.dog_crosses c join public.pet_breeds a on a.id=c.shape_id
      join public.pet_breeds b on b.id=c.coat_id loop
    select count(*),count(distinct x.puppy_id),count(distinct x.shape_id) into n,identities,variants
      from generate_series(1,32) i
      cross join lateral animal_kingdom.dog_puppy_v1(seed,i,d.shape_id,d.coat_id,'calm','shy') x
      cross join lateral animal_kingdom.dog_puppy_v1(seed,i,d.shape_id,d.coat_id,'calm','shy') y
      where x=y and x.cross_name=d.display_name and x.trait is not null
        and x.lifespan_game_days between d.lo and d.hi and x.sex in ('male','female')
        and x.shape_id<>x.coat_id and x.shape_id in(d.shape_id,d.coat_id)
        and x.coat_id in(d.shape_id,d.coat_id);
    if n<>32 or identities<>32 or variants<>2 then raise exception 'dog_inheritance_invalid %',d.display_name; end if;
  end loop;
end $$;
rollback;
