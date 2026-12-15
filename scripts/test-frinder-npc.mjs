// Generate rollback-only SQL for a PostgreSQL instance with the RockMundo schema.
import {readFileSync} from "node:fs";
const source=readFileSync("supabase/migrations/20261215195500_frinder_npc_dates.sql","utf8");
const fixture=`begin;
create temp table profiles(id uuid,user_id uuid,age int,is_active boolean,deleted_at timestamptz);
create temp table romantic_relationships(like public.romantic_relationships including defaults including constraints including indexes);
-- function
do $test$
declare a uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); j jsonb;
begin
 insert into pg_temp.profiles values(a,u,24,true,null);
 perform set_config('test.actor',u::text,true);
 assert pg_temp.frinder_npc(a,'Eli','Live gig','like')->>'declined'='true';
 assert pg_temp.frinder_npc(a,'Maya','Live gig','like')->>'stage'='flirting';
 j:=pg_temp.frinder_npc(a,'Maya','Walk','date','Live gig');
 assert j->>'score'='90' and j->>'stage'='dating' and j->>'commitment'='20';
 begin
   perform pg_temp.frinder_npc(a,'Maya','Walk','date','Walk');
   raise exception 'cooldown failed';
 exception when raise_exception then if sqlerrm<>'Date unavailable' then raise; end if; end;
 update pg_temp.romantic_relationships set last_date_at=now()-interval '25 hours';
 assert pg_temp.frinder_npc(a,'Maya','Walk','date','Coffee')->>'commitment'='25';
 assert pg_temp.frinder_npc(a,'Maya','Walk','end')->>'stage'='ended';
 update pg_temp.profiles set age=17;
 begin
   perform pg_temp.frinder_npc(a,'Alex','Walk','like');
   raise exception 'age check failed';
 exception when raise_exception then if sqlerrm<>'An active adult character is required' then raise; end if; end;
end $test$;
rollback;`;
console.log(fixture.replace("-- function",()=>source.split("revoke all")[0]
  .replaceAll("public.","pg_temp.").replaceAll("auth.uid()", "current_setting('test.actor')::uuid")));
