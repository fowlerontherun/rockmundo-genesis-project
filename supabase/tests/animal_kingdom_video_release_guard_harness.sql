-- Disposable full-schema only; all fixture writes roll back.
begin;
do $test$
declare
  p uuid;
  v uuid;
begin
  select id into strict p from public.profiles where user_id='a1100000-0000-4000-8000-000000000001' and is_active and deleted_at is null and died_at is null;
  if exists(select 1 from public.education_youtube_resources where left(skill_slug,7)='animal_') then raise exception 'animal_resources_released'; end if;
  insert into public.education_youtube_resources(title,description,video_url,category,difficulty_level,duration_minutes,tags,skill_slug,channel_name,is_featured)
  values('CI animal release test','Rollback fixture','pooutube://lesson/animal_basic_care/test','PooTube Originals',1,10,ARRAY['test']::text[],'animal_basic_care','Rockmundo Academy',false) returning id into v;
  begin
    insert into public.education_video_reward_claims(profile_id,video_id,skill_slug) values(p,v,'animal_basic_care');
    raise exception 'animal_video_claim_allowed';
  exception when insufficient_privilege then
    if sqlerrm<>'animal_video_release_locked' then raise; end if;
  end;
  begin
    insert into public.education_video_reward_claims(profile_id,video_id,skill_slug) values(p,v,null);
    raise exception 'omitted_skill_bypassed_release';
  exception when insufficient_privilege then
    if sqlerrm<>'animal_video_release_locked' then raise; end if;
  end;
  if exists(select 1 from public.education_video_reward_claims where video_id::text=v::text) then raise exception 'animal_claim_persisted'; end if;
end $test$;
rollback;
