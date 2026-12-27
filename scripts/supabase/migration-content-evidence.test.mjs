import {test} from "node:test";
import assert from "node:assert/strict";
import {compareContent} from "./migration-content-evidence.mjs";
const history=[{"version":"20260101000000","statement_count":1,"raw":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","lf":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","no_lf":"cccccccccccccccccccccccccccccccccccccccc"}];
const files=[{"filename":"20260101000000_a.sql","sha":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"},{"filename":"20260102000000_a.sql","sha":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"},{"filename":"20260101000000_b.sql","sha":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"},{"filename":"20260102000000_b.sql","sha":"cccccccccccccccccccccccccccccccccccccccc"},{"filename":"20260101000000_c.sql","sha":"dddddddddddddddddddddddddddddddddddddddd"},{"filename":"085_legacy.sql","sha":"dddddddddddddddddddddddddddddddddddddddd"}];
test("all six evidence classes, including legacy numeric filename",()=>{
 const report=compareContent(files,history);
 assert.equal(Object.keys(report.summary).length,6);
 assert.ok(Object.values(report.summary).every(n=>n===1));
 assert.match(report.current_schema_status,/unverified/);
});
test("duplicate versions and malformed hashes fail closed",()=>{
 assert.throws(()=>compareContent([], [...history,...history]));
 assert.throws(()=>compareContent([], [{...history[0],raw:"invalid"}]));
});
test("multiple statement bodies cannot assert content equivalence",()=>{
 const r=compareContent([files[0]],[{...history[0],statement_count:2}]);
 assert.equal(r.rows[0][2],"version_only");
});
