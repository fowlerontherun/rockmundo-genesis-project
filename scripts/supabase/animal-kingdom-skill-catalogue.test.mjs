import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

const plan=readFileSync(new URL("../../src/features/pets/animalSkillPlan.ts",import.meta.url),"utf8");
const sql=readFileSync(new URL("../../supabase/proposals/animal_kingdom_skill_catalogue.sql",import.meta.url),"utf8");
test("canonical animal skill candidate matches the preview skill graph exactly",()=>{
  const rows=[...plan.matchAll(/\{slug:"([^"]+)",name:"([^"]+)",stage:"([^"]+)",description:"([^"]+)",prerequisites:\[(.*?)\],routes:\[(.*?)\]\}/g)];
  assert.equal(rows.length,16);
  const definitions=[...sql.matchAll(/^  \('(animal_[a-z_]+)','([^']+)','([^']+)','([^']+)','(?:basic|professional)','(?:foundation|specialist)',\d+\)/gm)];
  assert.deepEqual(definitions.map(m=>[m[1],m[2],m[4],m[3]]),rows.map(m=>[m[1],m[2],m[3],m[4]]));
  const planned=rows.flatMap(m=>[...m[5].matchAll(/\{slug:"([^"]+)",level:(\d+)\}/g)].map(p=>[m[1],p[1],Number(p[2])]));
  const actual=[...sql.matchAll(/^  \('(animal_[a-z_]+)','(animal_[a-z_]+)',(\d+)\)/gm)].map(m=>[m[1],m[2],Number(m[3])]);
  assert.equal(planned.length,23);
  assert.deepEqual(actual,planned);
  assert.match(sql,/false,true,false,false,20,'standard_skill'/);
  assert.match(sql,/canonical_skill_schema_required/);
  assert.match(sql,/animal_skill_slug_already_exists/);
  assert.doesNotMatch(sql,/insert into public\.(skill_progress|skill_unlock_routes)|update public\.skill_definitions/i);
});
