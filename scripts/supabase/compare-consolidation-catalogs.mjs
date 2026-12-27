#!/usr/bin/env node
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
export function canonical(value){
 if(Array.isArray(value))return "["+value.map(canonical).join(",")+"]";
 if(value!==null&&typeof value==="object")return "{"+Object.keys(value).sort().map(k=>JSON.stringify(k)+":"+canonical(value[k])).join(",")+"}";
 return JSON.stringify(value);
}
const digest=value=>createHash("sha256").update(canonical(value)).digest("hex");
const key=(kind,identity)=>JSON.stringify([kind,identity]);
function index(rows){
 if(!Array.isArray(rows)||rows.length===0)throw Error("Catalogue must be a nonempty array");
 const result=new Map();
 for(const row of rows){
  if(typeof row?.kind!=="string"||typeof row?.identity!=="string"||!row.kind||!row.identity||!row.detail||typeof row.detail!=="object"||Array.isArray(row.detail))throw Error("Invalid catalogue entry");
  const k=key(row.kind,row.identity);
  if(result.has(k))throw Error("Duplicate catalogue identity: "+k);
  result.set(k,{kind:row.kind,identity:row.identity,hash:digest(row.detail)});
 }
 return result;
}
export function compareCatalogues(source,target,exceptions=[]){
 const a=index(source),b=index(target),diff=[];
 if(!Array.isArray(exceptions))throw Error("Exceptions must be an array");
 const approvals=new Map();
 for(const e of exceptions){
  if(typeof e?.kind!=="string"||typeof e?.identity!=="string"||typeof e?.reason!=="string"||!e.reason.trim()||typeof e?.review!=="string"||!e.review.trim()||![e.source_hash,e.target_hash].every(h=>h===null||typeof h==="string"&&/^[a-f0-9]{64}$/.test(h))||e.source_hash===e.target_hash)throw Error("Invalid exact exception");
  const k=key(e.kind,e.identity);if(approvals.has(k))throw Error("Duplicate exception: "+k);approvals.set(k,e);
 }
 for(const k of [...new Set([...a.keys(),...b.keys()])].sort()){
  const s=a.get(k),t=b.get(k),source_hash=s?.hash??null,target_hash=t?.hash??null;
  if(source_hash===target_hash)continue;
  const e=approvals.get(k), approved=!!e&&e.source_hash===source_hash&&e.target_hash===target_hash;
  if(approved)approvals.delete(k);
  diff.push({kind:(s??t).kind,identity:(s??t).identity,status:!s?"extra":!t?"missing":"changed",source_hash,target_hash,approved});
 }
 const unresolved=diff.filter(x=>!x.approved).length;
 const unused_exceptions=[...approvals.values()].map(e=>({kind:e.kind,identity:e.identity}));
 return {source_objects:a.size,target_objects:b.size,matched:a.size-diff.filter(x=>x.source_hash!==null).length,approved:diff.length-unresolved,unresolved,unused_exceptions,pass:unresolved===0&&unused_exceptions.length===0,differences:diff};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [source,target,out,exceptions,...extra]=process.argv.slice(2);
 if(!source||!target||!out||extra.length)throw Error("Usage: compare-consolidation-catalogs.mjs source.json target.json report.json [reviewed-exceptions.json]");
 const read=p=>JSON.parse(readFileSync(p,"utf8"));
 const result=compareCatalogues(read(source),read(target),exceptions?read(exceptions):[]);
 writeFileSync(out,JSON.stringify(result,null,2)+"\n",{flag:"wx",mode:0o600});
 console.log(JSON.stringify({source:result.source_objects,target:result.target_objects,matched:result.matched,approved:result.approved,unresolved:result.unresolved,unused_exceptions:result.unused_exceptions.length,pass:result.pass}));
 if(!result.pass)process.exitCode=1;
}
