alter table public.npc_industry_releases add column season text not null default 'none' check(season in ('none','christmas','summer','halloween'));
create table public.npc_industry_market_seasons (
 country_code text primary key check(country_code ~ '^[A-Z]{2}$'),
 enabled boolean not null default false,
 summer_months integer[] not null default '{}' check(summer_months <@ array[1,2,3,4,5,6,7,8,9,10,11,12] and array_position(summer_months,null) is null)
);
create table public.npc_industry_genre_trends (
 country_code text not null check(country_code ~ '^[A-Z]{2}$'),
 genre text not null check(genre=lower(trim(genre)) and length(genre)>0),
 effective_from date not null,
 effective_until date not null check(effective_until>effective_from),
 multiplier numeric not null check(multiplier between 0.5 and 1.5),
 primary key(country_code,genre,effective_from)
);
alter table public.npc_industry_market_seasons enable row level security;
alter table public.npc_industry_genre_trends enable row level security;
revoke all on public.npc_industry_market_seasons,public.npc_industry_genre_trends from public,anon,authenticated,service_role;
grant select,insert,update on public.npc_industry_market_seasons,public.npc_industry_genre_trends to service_role;
create function public.npc_industry_market_factor(p_country text,p_genre text,p_season text,p_date date)
returns numeric language sql stable security invoker set search_path='' as $$
 select least(1.5,coalesce((
 select case when not s.enabled then 1
 when p_season='christmas' then case extract(month from p_date) when 12 then 1.5 when 11 then 1.15 else 0.25 end
 when p_season='halloween' then case when extract(month from p_date)=10 then 1.5 else 0.4 end
 when p_season='summer' then case when extract(month from p_date)::integer=any(s.summer_months) then 1.25 else 0.8 end
 else 1 end from public.npc_industry_market_seasons s where s.country_code=p_country
 ),1)*coalesce((select t.multiplier from public.npc_industry_genre_trends t where t.country_code=p_country and t.genre=lower(trim(p_genre)) and p_date>=t.effective_from and p_date<t.effective_until order by t.effective_from desc limit 1),1));
$$;
revoke all on function public.npc_industry_market_factor(text,text,text,date) from public,anon,authenticated;
grant execute on function public.npc_industry_market_factor(text,text,text,date) to service_role;
create or replace function public.process_npc_industry_daily_sales()
returns integer language plpgsql security invoker set search_path='' as $$
declare d date := (statement_timestamp() at time zone 'UTC')::date-1; n integer;
begin
 if not exists(select 1 from public.npc_industry_config where singleton and enabled and not dry_run for update) then return 0; end if;
 with demand as (
 select r.id,r.kind,m.country_code,
 m.fans::numeric*m.popularity*(0.2+0.8*q.quality/100)*
 (0.025+0.975*power(0.5::numeric,(d-(r.released_at at time zone 'UTC')::date)::numeric/21))*
 case when a.retired_at is not null then 0.55 else 1 end *
 public.npc_industry_market_factor(m.country_code,a.genre,r.season,d) as amount
 from public.npc_industry_releases r
 join public.npc_industry_artists a on a.id=r.artist_id
 join public.npc_industry_markets m on m.artist_id=a.id
 join lateral (select avg(t.quality) quality from public.npc_industry_release_tracks rt join public.npc_industry_tracks t on t.id=rt.track_id where rt.release_id=r.id) q on q.quality is not null
 where r.released_at is not null and (r.released_at at time zone 'UTC')::date<=d
 and a.rights_status='approved' and (a.enabled or a.retired_at is not null)
 )
 insert into public.npc_industry_daily_sales(release_id,country_code,sales_date,units_sold,streams,policy_revision)
 select id,country_code,d,least(1000000,floor(amount*case when kind='album' then 0.008 else 0.015 end))::integer,
 least(10000000,floor(amount*case when kind='album' then 0.2 else 0.12 end))::integer,'regional-v2-seasonal'
 from demand on conflict(release_id,country_code,sales_date) do nothing;
 get diagnostics n=row_count; return n;
end;
$$;
