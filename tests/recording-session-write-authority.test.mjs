import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const sql=readFileSync(new URL("../supabase/migrations/20261201203825_recording_session_write_authority.sql",import.meta.url),"utf8");
const checks=[
  [
    "revoke raw mutations",
    "REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER"
  ],
  [
    "applies to public roles",
    "ON TABLE public.recording_sessions FROM PUBLIC, anon, authenticated"
  ],
  [
    "both browser roles",
    "ARRAY['anon','authenticated']"
  ],
  [
    "column insert",
    "has_any_column_privilege(v_role,'public.recording_sessions','INSERT')"
  ],
  [
    "column update",
    "has_any_column_privilege(v_role,'public.recording_sessions','UPDATE')"
  ],
  [
    "delete",
    "has_table_privilege(v_role,'public.recording_sessions','DELETE')"
  ],
  [
    "truncate",
    "has_table_privilege(v_role,'public.recording_sessions','TRUNCATE')"
  ],
  [
    "references",
    "has_any_column_privilege(v_role,'public.recording_sessions','REFERENCES')"
  ],
  [
    "triggers",
    "has_table_privilege(v_role,'public.recording_sessions','TRIGGER')"
  ],
  [
    "read retained",
    "has_table_privilege('authenticated','public.recording_sessions','SELECT')"
  ],
  [
    "service insert",
    "has_table_privilege('service_role','public.recording_sessions','INSERT')"
  ],
  [
    "service update",
    "has_table_privilege('service_role','public.recording_sessions','UPDATE')"
  ],
  [
    "RLS retained",
    "AND relrowsecurity"
  ]
];
for (const [name,needle] of checks) test(name,()=>assert.ok(sql.includes(needle)));
test("no historical recording rewrite",()=>assert.doesNotMatch(sql,/\b(?:INSERT INTO|UPDATE public\.recording_sessions SET|DELETE FROM)\b/i));
