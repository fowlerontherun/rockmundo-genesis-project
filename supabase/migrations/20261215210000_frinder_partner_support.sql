create table public.frinder_support(profile_id uuid primary key references public.profiles(id) on delete cascade, used_at timestamptz not null);
alter table public.frinder_support enable row level security;
revoke all on public.frinder_support from public,anon,authenticated;

create function public.frinder_partner_support(p_actor uuid,p_name text,p_claim boolean default false,p_song uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 music boolean:=p_name in ('Maya','June','Alex');
 available timestamptz;
 songs jsonb;
 note text;
begin
 perform 1 from public.profiles where id=p_actor and user_id=auth.uid() and age>=18 and is_active and deleted_at is null for update;
 if not found or p_name is null or p_name not in ('Maya','June','Alex','Eli','Sam','Nia') then raise exception 'Unavailable'; end if;
 select used_at+interval '24 hours' into available from public.frinder_support where profile_id=p_actor;
 if available>now() then return jsonb_build_object('next',available,'reason','Daily support used.'); end if;
 perform 1 from public.romantic_relationships where partner_a_id=p_actor and partner_b_id=md5('rockmundo:frinder:v1:'||p_name)::uuid
 and partner_b_type='npc' and metadata->>'source'='frinder' and is_active and stage in ('dating','exclusive')
 and commitment_score>=40 and tension_score<40 and last_date_at between now()-interval '48 hours' and now() for share;
 if not found then return jsonb_build_object('reason','Requires 40 commitment, tension below 40 and a date within 48 hours.'); end if;
 if music then
   select jsonb_agg(jsonb_build_object('id',p.id,'title',p.title)) into songs from public.songwriting_projects p
   where profile_id=p_actor and user_id=auth.uid() and status in ('draft','writing') and song_id is null
   and not coalesce(is_locked,false) and (locked_until is null or locked_until<=now()) and (music_progress<1999 or lyrics_progress<1999)
   and not exists(select 1 from public.songwriting_sessions s where s.project_id=p.id and s.status in ('scheduled','in_progress'));
   if songs is null then return jsonb_build_object('reason','No unlocked songs without scheduled sessions.'); end if;
   if p_claim then
     update public.songwriting_projects p set music_progress=greatest(music_progress,least(1999,music_progress+50)),
      lyrics_progress=greatest(lyrics_progress,least(1999,lyrics_progress+50)),updated_at=now()
     where id=p_song and profile_id=p_actor and user_id=auth.uid() and status in ('draft','writing') and song_id is null
     and not coalesce(is_locked,false) and (locked_until is null or locked_until<=now()) and (music_progress<1999 or lyrics_progress<1999)
     and not exists(select 1 from public.songwriting_sessions s where s.project_id=p.id and s.status in ('scheduled','in_progress'))
     returning format('%s · Music %s, lyrics %s',title,music_progress,lyrics_progress) into note;
     if not found then raise exception 'Song unavailable'; end if;
   end if;
 elsif p_claim then
   update public.profiles set energy=least(100,energy+10),stress=greatest(0,stress-8) where id=p_actor and (energy<100 or stress>0)
   returning format('Energy %s · Stress %s',energy,stress) into note;
   if not found then return jsonb_build_object('reason','Already fully rested.'); end if;
 end if;
 if note is not null then
   insert into public.frinder_support values(p_actor,now()) on conflict(profile_id) do update set used_at=excluded.used_at;
   return jsonb_build_object('reason',note,'next',now()+interval '24 hours');
 end if;
 return jsonb_build_object('songs',songs);
end $$;
revoke all on function public.frinder_partner_support(uuid,text,boolean,uuid) from public,anon;
grant execute on function public.frinder_partner_support(uuid,text,boolean,uuid) to authenticated;
