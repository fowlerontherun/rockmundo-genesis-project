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
