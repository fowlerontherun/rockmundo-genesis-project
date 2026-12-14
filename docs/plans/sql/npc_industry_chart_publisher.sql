create table public.npc_industry_chart_countries(country_code text primary key check(country_code ~ '^[A-Z]{2}$'),country text not null unique);
alter table public.npc_industry_chart_countries enable row level security;
revoke all on public.npc_industry_chart_countries from public,anon,authenticated;
grant select,insert,update on public.npc_industry_chart_countries to service_role;
insert into public.npc_industry_chart_countries(country_code,country)
select v.code,v.country from (values ('GB','United Kingdom'),('US','USA'),('AU','Australia'),('NZ','New Zealand'),('DE','Germany'),('FR','France'),('JP','Japan'),('CA','Canada'),('IE','Ireland'),('BR','Brazil'),('KR','South Korea'),('ES','Spain'),('IT','Italy'),('IN','India'),('MX','Mexico'),('SE','Sweden'),('NL','Netherlands')) v(code,country) where exists(select 1 from public.cities c where c.country=v.country);
create function public.preview_npc_industry_mixed_charts(p_day date)
returns integer language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 if p_day is null or p_day>=(statement_timestamp() at time zone 'UTC')::date then raise exception 'Completed UTC chart date required'; end if;
 if not exists(select 1 from public.npc_industry_config where singleton and enabled and not dry_run for update) then return 0; end if;
 if exists(select 1 from public.npc_industry_mixed_chart_entries where chart_date=p_day) then return 0; end if;
 WITH countries AS (SELECT DISTINCT country FROM public.cities WHERE country IS NOT NULL),
 tracks AS (
 SELECT DISTINCT rs.release_id,rs.song_id FROM public.release_songs rs WHERE NOT coalesce(rs.is_b_side,false)
 ), counts AS (SELECT release_id,count(*) n FROM tracks GROUP BY 1),
 sales AS (
 SELECT t.song_id,rs.country,r.release_type,sum(rs.quantity_sold::numeric/c.n) units,0::numeric streams
 FROM public.release_sales rs JOIN public.release_formats f ON f.id=rs.release_format_id
 JOIN public.releases r ON r.id=f.release_id JOIN tracks t ON t.release_id=r.id JOIN counts c ON c.release_id=r.id
 JOIN countries k ON k.country=rs.country
 WHERE rs.sale_date>=p_day-6 AND rs.sale_date<p_day+1 AND f.format_type IN ('digital','cd','vinyl','cassette')
 GROUP BY 1,2,3
 ), stream AS (
 SELECT sr.song_id,k.country,r.release_type,0::numeric units,sum((a->>'daily_streams')::numeric) streams
 FROM public.streaming_release_day_claims c JOIN public.song_releases sr ON sr.id=c.song_release_id
 LEFT JOIN public.releases r ON r.id=sr.release_id
 CROSS JOIN LATERAL jsonb_array_elements(c.region_breakdown) a
 JOIN countries k ON k.country=a->>'listener_region'
 WHERE c.status='completed' AND c.run_date BETWEEN p_day-6 AND p_day
 AND NOT EXISTS (SELECT 1 FROM public.release_songs b WHERE b.release_id=sr.release_id AND b.song_id=sr.song_id AND b.is_b_side)
 GROUP BY 1,2,3
 ), npc_activity AS (
 select rt.track_id song_id,cm.country,r.kind release_type,
 ds.units_sold::numeric/q.n units,(ds.streams/q.n+case when rt.position<=ds.streams%q.n then 1 else 0 end)::numeric streams
 from public.npc_industry_daily_sales ds join public.npc_industry_releases r on r.id=ds.release_id
 join public.npc_industry_artists a on a.id=r.artist_id
 join public.npc_industry_chart_countries cm on cm.country_code=ds.country_code
 join countries k on k.country=cm.country
 join public.npc_industry_release_tracks rt on rt.release_id=r.id
 join lateral (select count(*) n from public.npc_industry_release_tracks z where z.release_id=r.id) q on q.n>0
 where ds.sales_date between p_day-6 and p_day and a.rights_status='approved'
 and r.released_at is not null and (r.released_at at time zone 'UTC')::date<=ds.sales_date
 ), activity as (
 select 'player' source,* from sales union all select 'player',* from stream union all select 'npc',* from npc_activity
 ), totals as (
 select source,song_id,country,scope,sum(units) units,sum(streams) streams from activity
 cross join lateral (values ('all'),(case when release_type='single' then 'single' end)) x(scope)
 where scope is not null group by 1,2,3,4
 ), scored as (
 select t.*,round(units+floor(streams/150))::bigint score,
 case when scope='single' then k.kind||'_single' else k.kind end chart_type,
 case when k.kind='streaming' then streams else round(units+floor(streams/150)) end metric
 from totals t cross join (values ('streaming'),('combined')) k(kind)
 where source='npc' or exists(select 1 from public.songs s where s.id=t.song_id and s.status='recorded' and not coalesce(s.archived,false))
 ), ranked as (
 select *,row_number() over(partition by country,chart_type order by metric desc,song_id,source) pos from scored where metric>0
 )
 insert into public.npc_industry_mixed_chart_entries(chart_date,country,chart_type,rank,player_song_id,npc_track_id,streams,combined_score)
 select p_day,country,chart_type,pos::integer,case when source='player' then song_id end,case when source='npc' then song_id end,streams::bigint,score from ranked where pos<=100;
 get diagnostics n=row_count; return n;
end;
$$;
revoke all on function public.preview_npc_industry_mixed_charts(date) from public,anon,authenticated;
grant execute on function public.preview_npc_industry_mixed_charts(date) to service_role;
