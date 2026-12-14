create function public.process_npc_industry_daily_sales()
returns integer language plpgsql security invoker set search_path='' as $$
declare d date := (statement_timestamp() at time zone 'UTC')::date-1; n integer;
begin
 if not exists(select 1 from public.npc_industry_config where singleton and enabled and not dry_run for update) then return 0; end if;
 with demand as (
 select r.id,r.kind,m.country_code,
 m.fans::numeric*m.popularity*(0.2+0.8*q.quality/100)*
 (0.025+0.975*power(0.5::numeric,(d-(r.released_at at time zone 'UTC')::date)::numeric/21))*
 case when a.retired_at is not null then 0.55 else 1 end as amount
 from public.npc_industry_releases r
 join public.npc_industry_artists a on a.id=r.artist_id
 join public.npc_industry_markets m on m.artist_id=a.id
 join lateral (select avg(t.quality) quality from public.npc_industry_release_tracks rt join public.npc_industry_tracks t on t.id=rt.track_id where rt.release_id=r.id) q on q.quality is not null
 where r.released_at is not null and (r.released_at at time zone 'UTC')::date<=d
 and a.rights_status='approved' and (a.enabled or a.retired_at is not null)
 )
 insert into public.npc_industry_daily_sales(release_id,country_code,sales_date,units_sold,streams,policy_revision)
 select id,country_code,d,least(1000000,floor(amount*case when kind='album' then 0.008 else 0.015 end))::integer,
 least(10000000,floor(amount*case when kind='album' then 0.2 else 0.12 end))::integer,'regional-v1-full-demand'
 from demand on conflict(release_id,country_code,sales_date) do nothing;
 get diagnostics n=row_count;
 return n;
end;
$$;
revoke all on function public.process_npc_industry_daily_sales() from public,anon,authenticated;
grant execute on function public.process_npc_industry_daily_sales() to service_role;
comment on function public.process_npc_industry_daily_sales() is 'Internal prior UTC day sales only, full demand multiplier for initial calibration. No historical backfill, cron, chart or finance integration.';
