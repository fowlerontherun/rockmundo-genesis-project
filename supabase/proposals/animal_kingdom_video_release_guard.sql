-- Undeployed full-schema candidate. The current PooTube catalogue has no
-- inactive flag; do not insert animal resources until the release is certified.
-- Protect future animal resources and explicit animal skill claims across
-- historical UUID/text video_id variants. This grants no XP or access.
create function animal_kingdom.guard_animal_video_release()
returns trigger language plpgsql security definer set search_path=pg_catalog as $guard$
begin
  if left(lower(btrim(coalesce(new.skill_slug,''))),7)='animal_'
    or exists(select 1 from public.education_youtube_resources v
      where v.id::text=new.video_id::text and left(coalesce(v.skill_slug,''),7)='animal_') then
    raise exception 'animal_video_release_locked' using errcode='42501';
  end if;
  if tg_op='UPDATE' then
    if left(lower(btrim(coalesce(old.skill_slug,''))),7)='animal_'
      or exists(select 1 from public.education_youtube_resources v
        where v.id::text=old.video_id::text and left(coalesce(v.skill_slug,''),7)='animal_') then
      raise exception 'animal_video_release_locked' using errcode='42501';
    end if;
  end if;
  return new;
end $guard$;
revoke all on function animal_kingdom.guard_animal_video_release() from public,anon,authenticated,service_role;
create trigger animal_video_claim_release_guard before insert or update on public.education_video_reward_claims
for each row execute function animal_kingdom.guard_animal_video_release();
