-- Simulated game attributes, not biographical facts or assessments of actual musicians.
-- No career age is assumed until artist status and start date are reviewed.
with candidates as (
 select id,source_rank,(('x'||substr(md5(artist_key||':career-v1'),1,8))::bit(32)::bigint) h
 from public.npc_industry_artists
 where identity_type='real' and source_date='2026-12-14' and source_rank between 1 and 200
 and not enabled and rights_status='pending' and retired_at is null
 and fame=0 and current_skill=0 and max_skill=85 and max_career_days=10950 and tour_frequency_days=180
 and not exists(select 1 from public.npc_industry_plans p where p.artist_id=npc_industry_artists.id)
), settings as (
 select id, (3500+(200-source_rank)*25)::integer fame,
 (75+h%26)::integer skill_cap, (45+(h/26)%26)::integer initial_skill,
 (20+(h/676)%26)::integer*365 career_days,
 (120+(h/17576)%241)::integer tour_days
 from candidates
)
update public.npc_industry_artists a set fame=s.fame,max_skill=s.skill_cap,current_skill=least(s.initial_skill,s.skill_cap),max_career_days=s.career_days,tour_frequency_days=s.tour_days
from settings s where a.id=s.id;
