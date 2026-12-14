create function public.confirm_npc_industry_gig(p_plan uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare p public.npc_industry_plans%rowtype; q public.npc_industry_gig_proposals%rowtype; a public.npc_industry_artists%rowtype; v public.venues%rowtype; w timestamptz; demand numeric; n integer;
begin
 lock table public.npc_industry_plans in share row exclusive mode;
 select * into p from public.npc_industry_plans where id=p_plan for update;
 if not found or p.kind<>'gig' then return false; end if;
 select * into q from public.npc_industry_gig_proposals where plan_id=p.id;
 if not found then return false; end if;
 if not exists(select 1 from public.npc_industry_config where singleton and enabled and not dry_run for update) then return false; end if;
 if p.status not in ('proposed','committed') or p.scheduled_at<>q.starts_at or p.scheduled_at<statement_timestamp()+interval '48 hours' then return false; end if;
 select * into strict a from public.npc_industry_artists where id=p.artist_id for update;
 if not a.enabled or a.rights_status<>'approved' or a.retired_at is not null or p.scheduled_at<a.career_started_at or p.scheduled_at>=a.career_started_at+a.max_career_days*interval '24 hours' then return false; end if;
 select * into v from public.venues where id=q.venue_id;
 if not found or v.capacity is distinct from q.capacity or coalesce(v.slots_per_day,0)<1 then return false; end if;
 select floor(m.fans::numeric*m.popularity*(0.02+0.08*a.fame/10000)) into demand
 from public.npc_industry_markets m join public.npc_industry_chart_countries cm on cm.country_code=m.country_code join public.cities c on c.country=cm.country
 where m.artist_id=a.id and c.id=v.city_id;
 if demand is null or demand<20 or v.capacity<demand*0.5 or v.capacity>demand*1.5 or q.expected_attendance>least(demand,v.capacity) then return false; end if;
 if exists(select 1 from public.gigs g where g.venue_id=v.id and (g.scheduled_date at time zone 'UTC')::date=(p.scheduled_at at time zone 'UTC')::date and g.status is distinct from 'cancelled') then return false; end if;
 w:=date_trunc('week',p.scheduled_at at time zone 'UTC') at time zone 'UTC';
 select count(*) into n from public.npc_industry_gig_proposals other join public.npc_industry_plans op on op.id=other.plan_id where other.plan_id<>p.id and other.venue_id=v.id and other.starts_at>=w and other.starts_at<w+interval '168 hours' and op.status in ('committed','completed');
 if n>=floor(v.slots_per_day::numeric*7*0.2) then return false; end if;
 if exists(select 1 from public.npc_industry_gig_proposals other join public.npc_industry_plans op on op.id=other.plan_id where other.plan_id<>p.id and op.artist_id=a.id and op.status in ('committed','completed') and abs(extract(epoch from other.starts_at-p.scheduled_at))<86400) then return false; end if;
 update public.npc_industry_plans set status='committed' where id=p.id and status='proposed';
 return true;
end;
$$;
revoke all on function public.confirm_npc_industry_gig(uuid) from public,anon,authenticated;
grant execute on function public.confirm_npc_industry_gig(uuid) to service_role;
comment on function public.confirm_npc_industry_gig(uuid) is 'Internal NPC commitment only, not a canonical venue reservation. Player bookings take precedence; execution must recheck conflicts. No player writes.';
