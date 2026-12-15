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

do $$
declare
  l uuid:=gen_random_uuid();
  m uuid:=gen_random_uuid();
  f uuid:=gen_random_uuid();
  bad uuid:=gen_random_uuid();
  saved jsonb;
begin
  if has_table_privilege('authenticated','animal_kingdom.puppy_plans','SELECT')
    or has_table_privilege('anon','animal_kingdom.dog_litter_plans','SELECT')
    or has_function_privilege('authenticated','animal_kingdom.save_dog_litter_v1(uuid,uuid,uuid,text,text,text,text,integer)','EXECUTE')
    then raise exception 'dog_plan_access_leak'; end if;
  begin
    perform animal_kingdom.save_dog_litter_v1(bad,m,f,'dog:poodle','cat:siamese','calm','shy',4);
    raise exception 'invalid_litter_saved';
  exception when raise_exception then if sqlerrm<>'dog_litter_incomplete' then raise; end if;
  end;
  if exists(select 1 from animal_kingdom.dog_litter_plans where litter_id=bad) then raise exception 'partial_litter'; end if;
  perform animal_kingdom.save_dog_litter_v1(l,m,f,'dog:poodle','dog:labrador','calm','shy',4);
  select jsonb_agg(to_jsonb(p) order by ordinal) into saved from animal_kingdom.puppy_plans p where litter_id=l;
  if jsonb_array_length(saved) is distinct from 4 then raise exception 'wrong_puppy_count'; end if;
  update public.pet_breeds set lifespan_min_years=24,lifespan_max_years=26 where id='dog:poodle';
  perform animal_kingdom.save_dog_litter_v1(l,m,f,'dog:poodle','dog:labrador','calm','shy',4);
  if (select jsonb_agg(to_jsonb(p) order by ordinal) from animal_kingdom.puppy_plans p where litter_id=l)
    is distinct from saved then raise exception 'puppies_rerolled'; end if;
  begin
    perform animal_kingdom.save_dog_litter_v1(l,m,f,'dog:poodle','dog:labrador','calm','shy',5);
    raise exception 'size_change_allowed';
  exception when raise_exception then if sqlerrm<>'dog_litter_conflict' then raise; end if;
  end;
  begin
    update animal_kingdom.puppy_plans set lifespan_game_days=1 where litter_id=l;
    raise exception 'puppy_change_allowed';
  exception when raise_exception then if sqlerrm<>'dog_plan_immutable' then raise; end if;
  end;
  begin
    delete from animal_kingdom.puppy_plans where litter_id=l;
    raise exception 'puppy_delete_allowed';
  exception when raise_exception then if sqlerrm<>'dog_plan_immutable' then raise; end if;
  end;
end $$;
rollback;
