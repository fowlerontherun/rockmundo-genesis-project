-- Run after complete disposable migration replay, before applying pet candidates.
do $$
begin
  if not exists(select 1 from pg_constraint where conrelid=to_regclass('public.relationship_events') and contype='f' and confrelid=to_regclass('public.character_relationships')) then
    raise exception 'legacy_character_ledger_fk_missing';
  end if;
  if not exists(select 1 from pg_constraint where conrelid=to_regclass('public.band_relationship_events') and contype='f' and confrelid=to_regclass('public.player_relationships')) then
    raise exception 'band_progression_ledger_fk_missing';
  end if;
  if not exists(select 1 from information_schema.columns where table_schema='public' and table_name='relationship_events' and column_name='event_key')
    or not exists(select 1 from information_schema.columns where table_schema='public' and table_name='band_relationship_events' and column_name='occurred_at') then
    raise exception 'relationship_event_contract_missing';
  end if;
  if has_table_privilege('authenticated','public.band_relationship_events','INSERT')
    or has_table_privilege('authenticated','public.band_relationship_events','UPDATE')
    or has_function_privilege('authenticated','public.record_relationship_event(uuid,uuid,text,text,text,uuid,jsonb,jsonb,timestamptz)','EXECUTE') then
    raise exception 'untrusted_band_progression_write';
  end if;
  if position('public.band_relationship_events' in pg_get_functiondef('public.record_relationship_event(uuid,uuid,text,text,text,uuid,jsonb,jsonb,timestamptz)'::regprocedure))=0 then
    raise exception 'band_progression_function_wrong_ledger';
  end if;
end $$;
