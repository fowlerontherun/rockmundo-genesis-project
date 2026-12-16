import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const sql=readFileSync(new URL('../supabase/migrations/20261216150000_frinder_mutual_romance.sql',import.meta.url),'utf8');
test('requires mutual likes and matching date before consent',()=>{
 assert.match(sql,/a\.choice is distinct from 'like' or b\.choice is distinct from 'like'/);
 assert.match(sql,/p_consent and \(a\.outing is null or a\.outing is distinct from b\.outing\)/);
 assert.match(sql,/if p_consent and b\.romance_consent then/);
});
test('serializes match mutations and checks both relationship orientations',()=>{
 assert.match(sql,/order by id for update/);
 assert.match(sql,/partner_a_id=p_actor and partner_b_id=p_target\) or \(partner_a_id=p_target and partner_b_id=p_actor/);
});
test('date and choice changes invalidate both consents',()=>{
 assert.match(sql,/new\.romance_consent:=false/);
 assert.match(sql,/set romance_consent=false where actor=old\.target and target=old\.actor/);
});
test('authenticated direct writes are restricted',()=>{
 for(const action of ['insert','update','delete']) assert.match(sql,new RegExp('as restrictive for '+action+' to authenticated'));
 assert.match(sql,/revoke all on function public\.frinder_start_romance\(uuid,uuid,boolean\) from public,anon/);
});
