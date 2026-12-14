alter table public.npc_industry_genre_trends add column source text not null default 'manual' check(source in ('manual','weekly_v1'));
create function public.process_npc_industry_weekly_trends()
returns integer language plpgsql security invoker set search_path='' as $$
declare w date:=date_trunc('week',statement_timestamp() at time zone 'UTC')::date; n integer;
begin
 if not exists(select 1 from public.npc_industry_config where singleton and enabled and not dry_run for update) then return 0; end if;
 lock table public.npc_industry_genre_trends in share row exclusive mode;
 with markets as (
 select distinct m.country_code,lower(trim(a.genre)) genre
 from public.npc_industry_markets m join public.npc_industry_artists a on a.id=m.artist_id
 where a.enabled and a.rights_status='approved' and length(trim(a.genre))>0
 ), prior as (
 select m.*,coalesce((select t.multiplier from public.npc_industry_genre_trends t where t.country_code=m.country_code and t.genre=m.genre and t.effective_from<w and t.effective_until>=w order by t.effective_from desc limit 1),1) as previous,
 (('x'||substr(md5(m.country_code||':'||m.genre||':'||w::text),1,8))::bit(32)::bigint::numeric/4294967295-0.5)*0.16 as shock
 from markets m
 where not exists(select 1 from public.npc_industry_genre_trends t where t.country_code=m.country_code and t.genre=m.genre and t.effective_from<w+7 and t.effective_until>w)
 )
 insert into public.npc_industry_genre_trends(country_code,genre,effective_from,effective_until,multiplier,source)
 select country_code,genre,w,w+7,round(greatest(0.5,least(1.5,previous+greatest(-0.1,least(0.1,(1-previous)*0.12+shock)))),3),'weekly_v1'
 from prior on conflict(country_code,genre,effective_from) do nothing;
 get diagnostics n=row_count; return n;
end;
$$;
revoke all on function public.process_npc_industry_weekly_trends() from public,anon,authenticated;
grant execute on function public.process_npc_industry_weekly_trends() to service_role;
comment on function public.process_npc_industry_weekly_trends() is 'Current UTC week only; no backfill. Existing overlapping manual or generated trends preserved. SQL MD5 seed differs from TypeScript preview FNV seed; database authoritative.';
