import { describe,it,expect,vi } from 'vitest';
import { loadSharedArrangement,saveSharedArrangement,decodeSharedArrangement } from './arrangementPersistence';
import { defaultArrangement } from './arrangementDraft';
const scope={profileId:'p',songId:'s',bandId:'b'};
const draft=defaultArrangement('s','live',[{id:'m',profile_id:'p',instrument_role:'Electric Guitar'}]);
const saved={revision:1,draft,updatedAt:'2026-12-23T08:00:00Z'};
describe('Stagecraft shared arrangements',()=>{
  it('loads empty arrangements with revision zero',async()=>{
    const rpc=vi.fn().mockResolvedValue({data:{revision:0,draft:null,updatedAt:null},error:null});
    expect(await loadSharedArrangement(rpc,scope,'live')).toEqual({revision:0,draft:null,updatedAt:null});
    expect(rpc).toHaveBeenCalledWith('get_stagecraft_arrangement',{p_song_id:'s',p_variant:'live'});
  });
  it('sends expected revision but never trusts client ownership identifiers',async()=>{
    const rpc=vi.fn().mockResolvedValue({data:saved,error:null});
    expect(await saveSharedArrangement(rpc,scope,draft,0)).toEqual(saved);
    expect(rpc).toHaveBeenCalledWith('save_stagecraft_arrangement',{p_song_id:'s',p_variant:'live',p_expected_revision:0,p_draft:draft});
  });
  it.each([['40001','conflict'],['42501','forbidden'],['PGRST202','not_deployed'],['42883','not_deployed']])('classifies %s without silently saving locally',async(code,kind)=>{
    const rpc=vi.fn().mockResolvedValue({data:null,error:{code}});
    await expect(saveSharedArrangement(rpc,scope,draft,0)).rejects.toMatchObject({kind});
  });
  it('rejects incorrect song, variant, equipment and revision in response',()=>{
    for(const bad of [{...saved,revision:-1},{...saved,revision:0},{...saved,updatedAt:'bad'},{...saved,draft:{...draft,variant:'studio'}},{...saved,draft:{...draft,plan:{...draft.plan,songId:'wrong'}}},{...saved,draft:{...draft,plan:{...draft.plan,parts:[{...draft.plan.parts[0],equipment:{source:'catalog_inventory',id:'x'}}]}}}]) {
      expect(()=>decodeSharedArrangement(bad,scope,'live')).toThrow();
    }
  });
  it('rejects stale response after write and does not retry automatically',async()=>{
    const rpc=vi.fn().mockResolvedValue({data:saved,error:null});
    await expect(saveSharedArrangement(rpc,scope,draft,1)).rejects.toMatchObject({kind:'invalid_response'});
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
