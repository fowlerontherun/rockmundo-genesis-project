import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
const page=readFileSync('src/pages/Relationships.tsx','utf8');
const inCircle=Function(stripTypeScriptTypes(page.slice(page.indexOf('function inCircle'),page.indexOf('const FILTER_CATEGORIES'))) + 'return inCircle')();
for (const [tag,scene,personal] of [['friend',false,true],['best_friend',false,true],['mentor',true,false],['partner',false,false],['collaborator',true,false],['close_friend',false,true]]) {
  test(tag,()=>{
    const rel={relationship_types:[tag]};
    assert.equal(inCircle(rel,'scene'),scene);
    assert.equal(inCircle(rel,'personal'),personal);
    assert.equal(inCircle(rel,'all'),true);
  });
}
test('bandmate and friend',()=>{
  const rel={relationship_types:['bandmate','friend']};
  assert.ok(inCircle(rel,'scene') && inCircle(rel,'personal'));
});
const source=readFileSync('src/hooks/useMarriage.ts','utf8');
const code=stripTypeScriptTypes(source.replace(/^import .*$/gm,'').replace(/^export /gm,''));
for (const accept of [true,false]) test('proposal response '+accept,async()=>{
  const filters={};
  let patch;
  const db={from(){return this},update(value){patch=value;return this},eq(k,v){filters[k]=v;return this},select(){return this},single(){return {error:null}}};
  const hook=Function('useQueryClient','useActiveProfile','useMutation','supabase','asAny',code+';return useRespondToProposal')(()=>({}),()=>({profileId:'recipient'}),x=>x,db,x=>x);
  await hook().mutationFn({marriageId:'pair',accept});
  assert.deepEqual(filters,{id:'pair',partner_b_id:'recipient',status:'proposed'});
  assert.equal(patch.status,accept?'accepted':'declined');
  assert.equal(patch.started_at,undefined);
});
const reminders=Function(stripTypeScriptTypes(page.slice(page.indexOf('function inCircle'),page.indexOf('const FILTER_CATEGORIES'))) + 'return contactReminders')();
const now=Date.parse('2026-12-15T12:00:00Z');
const contact=(days,...tags)=>({relationship_types:tags,created_at:new Date(now-30*86400000).toISOString(),last_interaction_at:new Date(now-days*86400000).toISOString()});
test('seven full days and oldest first',()=>{
  assert.deepEqual(reminders([contact(6.99,'friend'),contact(7,'mentor'),contact(12,'friend','bandmate')],now).map(x=>x.days),[12,7]);
});
test('no reminder for rival, ex or unrelated contact',()=>{
  assert.equal(reminders([contact(8,'friend','ex_partner'),contact(9,'mentor','rival'),contact(10,'acquaintance')],now).length,0);
});
test('use meeting date before first interaction and ignore invalid dates',()=>{
  const rel=contact(10,'friend');
  assert.equal(reminders([{...rel,last_interaction_at:null}],now)[0].days,30);
  assert.equal(reminders([{...rel,last_interaction_at:'invalid'}],now).length,0);
});
