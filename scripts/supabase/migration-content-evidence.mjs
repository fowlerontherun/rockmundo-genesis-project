#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { basename, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readMigrationFiles, gitBlobSha } from "./reconcile-migration-history.mjs";
export function compareContent(files,history){
 const index=new Map(),versions=new Set(),seen=new Set(),valid=/^[a-f0-9]{40}$/;
 for(const entry of history){
  if(!/^\d+$/.test(entry.version)||versions.has(entry.version))throw Error("Invalid/duplicate live version");
  versions.add(entry.version);
  if(entry.statement_count!==1)continue;
  for(const kind of ["raw","lf","no_lf"]){
   if(!valid.test(entry[kind]))throw Error("Invalid single-body fingerprint");
   const matches=index.get(entry[kind])??[];
   matches.push({version:entry.version,kind});index.set(entry[kind],matches);
  }
 }
 const rows=files.map(({filename,sha})=>{
  const version=filename.match(/^(\d+)_.+\.sql$/)?.[1];
  if(!version||!valid.test(sha)||seen.has(filename))throw Error("Invalid/duplicate file: "+filename);
  seen.add(filename);
  const candidates=index.get(sha)??[];
  const exact=[...new Set(candidates.filter(x=>x.kind==="raw").map(x=>x.version))].sort();
  const newline=[...new Set(candidates.filter(x=>x.kind!=="raw"&&!exact.includes(x.version)).map(x=>x.version))].sort();
  const status=exact.includes(version)?"exact_same_version":exact.length?"exact_other_version":newline.includes(version)?"trailing_newline_same_version":newline.length?"trailing_newline_other_version":versions.has(version)?"version_only":"no_match";
  return [filename,sha,status,exact,newline,versions.has(version)];
 }).sort((a,b)=>a[0].localeCompare(b[0]));
 const summary={};for(const row of rows)summary[row[2]]=(summary[row[2]]??0)+1;
 return {repository_files:rows.length,live_versions:versions.size,live_single_body_versions:history.filter(x=>x.statement_count===1).length,summary,columns:["filename","git_blob_sha","historical_content_status","exact_versions","newline_variant_versions","version_recorded"],current_schema_status:"unverified for every row",rows};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [historyPath,outputPath,...extra]=process.argv.slice(2);
 if(!historyPath||!outputPath||extra.length)throw Error("Usage: migration-content-evidence.mjs private-fingerprints.json report.json");
 const history=JSON.parse(readFileSync(historyPath,"utf8"));
 if(!Array.isArray(history))throw Error("Expected fingerprint array");
 const files=readMigrationFiles(join(process.cwd(),"supabase","migrations")).map(f=>({filename:basename(f.path),sha:gitBlobSha(f.body)}));
 const report=compareContent(files,history);
 writeFileSync(outputPath,JSON.stringify(report,null,2)+"\n",{flag:"wx",mode:0o600});
 console.log(JSON.stringify({repository_files:report.repository_files,live_versions:report.live_versions,summary:report.summary}));
}
