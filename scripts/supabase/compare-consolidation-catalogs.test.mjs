import {test} from "node:test";
import assert from "node:assert/strict";
import {compareCatalogues} from "./compare-consolidation-catalogs.mjs";
const row=(identity,detail)=>({kind:"column",identity,detail});
const a=row("public.t.a",{type:"text",notnull:true});
test("object key ordering is irrelevant but nested array ordering is significant",()=>{
 assert.equal(compareCatalogues([a],[row(a.identity,{notnull:true,type:"text"})]).pass,true);
 assert.equal(compareCatalogues([row("x",{labels:["a","b"]})],[row("x",{labels:["b","a"]})]).pass,false);
});
test("all missing, extra and changed objects are reported",()=>{
 const result=compareCatalogues([a,row("b",{x:1})],[row(a.identity,{type:"uuid"}),row("c",{x:1})]);
 assert.deepEqual(result.differences.map(x=>x.status).sort(),["changed","extra","missing"]);assert.equal(result.unresolved,3);
});
test("exceptions require an exact reviewed hash pair and expire on drift",()=>{
 const b=row(a.identity,{type:"uuid"}),diff=compareCatalogues([a],[b]).differences[0];
 const exception={...diff,reason:"reviewed target difference",review:"PR-123"};
 assert.equal(compareCatalogues([a],[b],[exception]).pass,true);
 assert.equal(compareCatalogues([a],[row(a.identity,{type:"integer"})],[exception]).pass,false);
 assert.equal(compareCatalogues([a],[a],[exception]).pass,false);
});
test("empty and duplicate snapshots cannot pass",()=>{
 assert.throws(()=>compareCatalogues([],[]));assert.throws(()=>compareCatalogues([a,a],[a]));
});
