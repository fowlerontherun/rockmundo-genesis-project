#!/usr/bin/env node
// Assemble one clean-install SQL file from individually reviewed components.
// No database connection, no execution, no production history mutation.
import { readFileSync, writeFileSync, realpathSync } from "node:fs";
import { resolve, dirname, relative, isAbsolute } from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
const ORDER=["prerequisites","pre_data","reference_data","post_data","managed_overlays"];
export const sha256=(bytes)=>createHash("sha256").update(bytes).digest("hex");
export function assemble(manifest,read){
 if(manifest?.format!==1||manifest?.purpose!=="isolated-clean-install"||!Array.isArray(manifest.parts)) throw Error("Invalid clean-install manifest");
 if(manifest.parts.length!==ORDER.length) throw Error("Every reviewed component is required");
 const chunks=["-- RockMundo database creation candidate; isolated fresh installation only.\n-- Never run on production or an existing application database.\n"];
 const used=new Set();
 for(let i=0;i<ORDER.length;i++){
  const p=manifest.parts[i];
  if(p.kind!==ORDER[i]||typeof p.path!=="string"||!p.path||used.has(p.path)||!/^([a-f0-9]{64})$/.test(p.sha256??""))throw Error("Invalid or out-of-order component: "+ORDER[i]);
  used.add(p.path);
  const bytes=read(p.path);
  if(sha256(bytes)!==p.sha256)throw Error("Component hash mismatch: "+p.kind);
  const sql=Buffer.from(bytes).toString("utf8");
  if(!sql.trim())throw Error("Empty component: use an explicit reviewed SQL comment when not required");
  // This is a sanity check, not a SQL security scanner. Only reviewed sources allowed.
  if(/^\s*\\(?:connect|c|i|ir|include|include_relative|!|gexec)(?:\s|$)/im.test(sql))throw Error("External psql command in component: "+p.kind);
  chunks.push("\n-- BEGIN "+p.kind+"\n"+sql.trimEnd()+"\n-- END "+p.kind+"\n");
 }
 return chunks.join("");
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [manifestPath,out,...rest]=process.argv.slice(2);
 if(!manifestPath||!out||rest.length)throw Error("Usage: assemble-database-creation.mjs reviewed-manifest.json /secure/database-creation.sql");
 const base=dirname(realpathSync(manifestPath));
 const manifest=JSON.parse(readFileSync(manifestPath,"utf8"));
 const read=(p)=>{
  const full=realpathSync(resolve(base,p)), rel=relative(base,full);
  if(isAbsolute(rel)||rel===".."||rel.startsWith("../")||rel.startsWith("..\\"))throw Error("Component outside manifest directory");
  return readFileSync(full);
 };
 const sql=assemble(manifest,read);
 writeFileSync(resolve(out),sql,{flag:"wx",mode:0o600});
 console.log("Candidate SHA-256: "+sha256(sql));
}
