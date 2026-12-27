import {test} from "node:test";
import assert from "node:assert/strict";
import {assemble,sha256} from "./assemble-database-creation.mjs";
const kinds=["prerequisites","pre_data","reference_data","post_data","managed_overlays"];
const data=new Map(kinds.map(k=>[k+".sql",Buffer.from("-- reviewed "+k+"\n")]));
const make=()=>({format:1,purpose:"isolated-clean-install",parts:kinds.map(k=>({kind:k,path:k+".sql",sha256:sha256(data.get(k+".sql"))}))});
test("all five reviewed components are assembled in dependency order",()=>{
 const sql=assemble(make(),p=>data.get(p));let last=-1;
 for(const k of kinds){const i=sql.indexOf("-- BEGIN "+k);assert.ok(i>last);last=i;}
});
test("missing component and digest mismatch fail closed",()=>{
 const m=make();m.parts.pop();assert.throws(()=>assemble(m,p=>data.get(p)));
 const n=make();n.parts[0].sha256="0".repeat(64);assert.throws(()=>assemble(n,p=>data.get(p)));
});
test("rejects external psql include",()=>{
 const m=make();const b=Buffer.from("\\i elsewhere.sql\n");m.parts[0].sha256=sha256(b);
 assert.throws(()=>assemble(m,p=>p==="prerequisites.sql"?b:data.get(p)),/External psql/);
});
