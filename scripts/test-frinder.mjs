// Pipe the generated SQL into a disposable PostgreSQL database with Supabase roles.
import {readFileSync} from 'node:fs';
const migration=readFileSync('supabase/migrations/20261215193500_frinder_discovery.sql','utf8');
const fixture=`do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); j jsonb;
begin
 insert into public.profiles(id,user_id,age,is_active) values(a,u,25,true),(b,v,27,true);
 perform set_config('request.jwt.claim.sub',u::text,true);
 perform public.frinder_session(a,'join_adult',null,'Gigs');
 perform set_config('request.jwt.claim.sub',v::text,true);
 perform public.frinder_session(b,'join_adult',null,'Travel');
 j:=public.frinder_session(b,'like',a);
 assert j#>>'{cards,0,matched}'='false';
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert public.frinder_session(a)#>>'{cards,0,choice}' is null;
 assert public.frinder_session(a,'like',b)#>>'{cards,0,matched}'='true';
 perform public.frinder_session(a,'date',b,'Coffee');
 perform set_config('request.jwt.claim.sub',v::text,true);
 assert public.frinder_session(b,'date',a,'Coffee')#>>'{cards,0,theirs}'='Coffee';
 insert into public.player_blocks(blocker_id,blocked_id) values(a,b);
 assert public.frinder_session(b)->'cards'='[]'::jsonb;
 delete from public.player_blocks;
 perform public.frinder_session(b,'hide',a);
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert public.frinder_session(a)->'cards'='[]'::jsonb;
 begin
   perform public.frinder_session(b,'leave');
   raise exception 'ownership test failed';
 exception when raise_exception then
   if sqlerrm <> 'Character unavailable' then raise; end if;
 end;
 update public.profiles set age=17 where id=a;
 assert public.frinder_session(a)->>'unavailable'='true';
 perform public.frinder_session(a,'leave');
 assert not exists(select 1 from public.frinder_choices);
end $test$;`;
console.log("begin; create temp table profiles(id uuid primary key,user_id uuid, age integer,is_active boolean,deleted_at timestamptz,display_name text); create temp table player_blocks(blocker_id uuid,blocked_id uuid,removed_at timestamptz); "+(migration.split('revoke all on function')[0]+fixture).replaceAll('public.','pg_temp.').replaceAll('create table pg_temp.', 'create temporary table pg_temp.').replaceAll('auth.uid()', "current_setting('request.jwt.claim.sub')::uuid")+" rollback;");
