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
rollback;
