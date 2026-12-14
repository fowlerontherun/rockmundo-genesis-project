-- Full-schema integration fixture, only for a freshly reset local Supabase database.
-- Use the real signup trigger, profile policies and active character resolver.
insert into auth.users(id,email,role,aud,raw_user_meta_data)
values
('a1100000-0000-4000-8000-000000000001','animal-ci-one@example.test','authenticated','authenticated','{"username":"animal_ci_one","display_name":"Animal CI One"}'),
('a1100000-0000-4000-8000-000000000002','animal-ci-two@example.test','authenticated','authenticated','{"username":"animal_ci_two","display_name":"Animal CI Two"}');

-- Some signup versions create a profile lazily. Only fill missing fixture profiles.
insert into public.profiles(user_id,username,display_name,is_active)
select u.id,u.raw_user_meta_data->>'username',u.raw_user_meta_data->>'display_name',true
from auth.users u
where u.id in ('a1100000-0000-4000-8000-000000000001','a1100000-0000-4000-8000-000000000002')
and not exists (select 1 from public.profiles p where p.user_id=u.id);

update public.profiles set is_active=true
where user_id in ('a1100000-0000-4000-8000-000000000001','a1100000-0000-4000-8000-000000000002')
and died_at is null and deleted_at is null;

do $$
begin
  if (select count(*) from public.profiles where user_id in
    ('a1100000-0000-4000-8000-000000000001','a1100000-0000-4000-8000-000000000002')
    and is_active and died_at is null and deleted_at is null) <> 2 then
    raise exception 'animal_kingdom_full_schema_fixture_invalid';
  end if;
end $$;
