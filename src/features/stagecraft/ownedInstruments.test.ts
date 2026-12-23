import { describe, it, expect } from 'vitest';
import { projectOwnedInstruments, compatibleOwnedInstruments, suggestOwnedInstrument, type InventoryCandidate } from './ownedInstruments';

const row = (overrides: Partial<InventoryCandidate> = {}): InventoryCandidate => ({
  id:'owned-a',profile_id:'p1',equipment_id:'model-a',inventory_source:'catalog',condition:90,is_equipped:false,
  equipment:{name:'Telecaster',category:'instrument',subcategory:'electric_guitar',quality_rating:80}, ...overrides,
});
const craft = (overrides: Partial<InventoryCandidate> = {}): InventoryCandidate => row({
  id:'craft-a',inventory_source:'luthiery',equipment:{name:'Custom bass',category:'bass',subcategory:'custom_luthiery',quality_rating:95},
  luthiery:{instrument_kind:'electric_bass',colour:'#ff0000',shape_id:'shape',finish_id:'gloss',final_quality:95},...overrides,
});
describe('stagecraft owned instrument projection',()=>{
  it('keeps separate owned copies of the same catalogue model',()=>{
    const items=projectOwnedInstruments('p1',[row(),row({id:'owned-b'})]);
    expect(items.map(i=>i.ref.id)).toEqual(['owned-a','owned-b']);
    expect(items.every(i=>i.catalogId==='model-a')).toBe(true);
  });
  it('preserves crafted bass type and appearance',()=>{
    const [item]=projectOwnedInstruments('p1',[craft()]);
    expect(item).toMatchObject({instrumentId:'bass_guitar',ref:{source:'luthiery',id:'craft-a'},appearance:{colour:'#ff0000',shapeId:'shape'}});
  });
  it('does not confuse a crafted bass with a guitar',()=>{
    const items=projectOwnedInstruments('p1',[craft(),row()]);
    expect(compatibleOwnedInstruments('p1','Electric Guitar',items).map(i=>i.ref.id)).toEqual(['owned-a']);
    expect(compatibleOwnedInstruments('p1','Bass Guitar',items).map(i=>i.ref.id)).toEqual(['craft-a']);
  });
  it('excludes other profiles, accessories, unknown types and unverified sources',()=>{
    expect(projectOwnedInstruments('p1',[row({profile_id:'p2'}),row({inventory_source:undefined}),row({equipment:{name:'Amp',category:'amplifier',subcategory:'electric_guitar',quality_rating:80}}),row({equipment:{name:'Mystery',category:'instrument',subcategory:'unknown',quality_rating:80}})])).toEqual([]);
  });
  it('deduplicates exact rows but quarantines conflicting physical IDs',()=>{
    expect(projectOwnedInstruments('p1',[row(),row()])).toHaveLength(1);
    expect(projectOwnedInstruments('p1',[row(),row({condition:10})])).toEqual([]);
  });
  it('does not collapse distinct sources even with matching row IDs',()=>{
    expect(projectOwnedInstruments('p1',[row(),craft({id:'owned-a'})])).toHaveLength(2);
  });
  it('prefers an equipped usable instrument to an unequipped one',()=>{
    const items=projectOwnedInstruments('p1',[row({id:'a',condition:100}),row({id:'b',is_equipped:true,condition:50})]);
    expect(suggestOwnedInstrument('p1','Electric Guitar',items)).toMatchObject({status:'equipped_default',item:{ref:{id:'b'}}});
  });
  it('honours an exact preference supplied by an authorised caller',()=>{
    const items=projectOwnedInstruments('p1',[row({id:'a',is_equipped:true}),row({id:'b'})]);
    expect(suggestOwnedInstrument('p1','Electric Guitar',items,{source:'catalog_inventory',id:'b'})).toMatchObject({status:'preferred',item:{ref:{id:'b'}}});
  });
  it('falls back after a sold or broken preference without reusing it',()=>{
    const items=projectOwnedInstruments('p1',[row({id:'a',condition:0}),row({id:'b'})]);
    for(const id of ['a','sold']) expect(suggestOwnedInstrument('p1','Electric Guitar',items,{source:'catalog_inventory',id})).toMatchObject({status:'owned_fallback',preferenceUnavailable:true,item:{ref:{id:'b'}}});
  });
  it('returns a provision requirement instead of inventing a physical item',()=>{
    const items=projectOwnedInstruments('p1',[row({condition:null}),craft()]);
    expect(suggestOwnedInstrument('p1','Electric Guitar',items)).toEqual({status:'provided_required',item:null,preferenceUnavailable:false});
  });
  it('preserves specialist roles while allowing generic rhythm guitar choices',()=>{
    const items=projectOwnedInstruments('p1',[row(),row({id:'acoustic',equipment:{name:'Acoustic',category:'instrument',subcategory:'acoustic_guitar',quality_rating:75}})]);
    expect(compatibleOwnedInstruments('p1','Rhythm Guitar',items)).toHaveLength(2);
    expect(compatibleOwnedInstruments('p1','Acoustic Guitar',items).map(i=>i.ref.id)).toEqual(['acoustic']);
    expect(compatibleOwnedInstruments('p1','Lead Vocals',items)).toEqual([]);
  });
});
