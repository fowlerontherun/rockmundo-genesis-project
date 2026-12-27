#!/usr/bin/env bash
# Read-only extraction. This is a candidate, not an installable baseline.
set -euo pipefail
umask 077
if [[ $# != 1 || -z "${PGSERVICE:-}" ]]; then
  echo "Usage: PGSERVICE=rockmundo-readonly bash scripts/supabase/export-consolidation-candidate.sh /secure/new-directory" >&2
  exit 2
fi
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
out="$(realpath -m -- "$1")"
case "$out/" in "$root/"*) echo "Output must be outside the repository" >&2; exit 2;; esac
for cmd in pg_dump pg_restore psql node git sha256sum; do command -v "$cmd" >/dev/null; done
mkdir -m 700 -- "$out"
export PGOPTIONS="-c default_transaction_read_only=on -c statement_timeout=120000 -c lock_timeout=5000"
psql_read() { psql -X -w -v ON_ERROR_STOP=1 -At "$@"; }
psql_read -c "select current_setting('server_version')" > "$out/server-version.txt"
git -C "$root" rev-parse HEAD > "$out/source-commit.txt"
psql_read -c "select version from supabase_migrations.schema_migrations order by version" > "$out/history.txt"
psql_read -c "select jsonb_build_object(
 'tables',(select coalesce(jsonb_agg(distinct lower(table_name)),'[]'::jsonb) from information_schema.tables where table_type = 'BASE TABLE' and table_schema in ('public','private','career_resume_private','chat_internal','community_goal_private','cooking_internal')),
 'views',(select coalesce(jsonb_agg(distinct lower(c.relname)),'[]'::jsonb) from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind in ('v','m') and n.nspname in ('public','private','career_resume_private','chat_internal','community_goal_private','cooking_internal')),
 'functions',(select coalesce(jsonb_agg(distinct lower(p.proname)),'[]'::jsonb) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private','career_resume_private','chat_internal','community_goal_private','cooking_internal')),
 'policies',(select coalesce(jsonb_agg(distinct tablename||'|'||policyname),'[]'::jsonb) from pg_policies where schemaname in ('public','private','storage','auth','realtime')),
 'triggers',(select coalesce(jsonb_agg(distinct lower(t.tgname)),'[]'::jsonb) from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where not t.tgisinternal and n.nspname in ('public','private','storage','auth','realtime'))
)" > "$out/live-snapshot.json"
(cd "$root" && node scripts/supabase/classify-migrations-against-live.mjs --snapshot "$out/live-snapshot.json" --history "$out/history.txt" --output "$out/migration-classification.json")
psql_read -f "$root/scripts/supabase/ledger-content-fingerprints.sql" > "$out/ledger-content-fingerprints.json"
(cd "$root" && node scripts/supabase/migration-content-evidence.mjs "$out/ledger-content-fingerprints.json" "$out/migration-content-evidence.json")
psql_read -f "$root/scripts/supabase/consolidation-known-gaps.sql" > "$out/known-gap-observations.txt"
PGOPTIONS="$PGOPTIONS -c search_path=pg_catalog" psql_read -f "$root/scripts/supabase/consolidation-catalog.sql" > "$out/catalog-before.json"
# Native pg_dump preserves dependency order, routine overloads, owners and ACLs.
# Managed schemas are deliberately excluded; overlay review is required.
pg_dump --no-password --schema-only --format=custom --lock-wait-timeout=5000 \
  --schema=public --schema=private --schema=career_resume_private \
  --schema=chat_internal --schema=community_goal_private --schema=cooking_internal \
  --file="$out/schema.candidate.dump"
# Keep the archive and its dependency-ordered SQL sections private for review.
pg_restore --list "$out/schema.candidate.dump" > "$out/schema.toc.txt"
pg_restore --section=pre-data --file="$out/pre-data.candidate.sql" "$out/schema.candidate.dump"
pg_restore --section=post-data --file="$out/post-data.candidate.sql" "$out/schema.candidate.dump"
PGOPTIONS="$PGOPTIONS -c search_path=pg_catalog" psql_read -f "$root/scripts/supabase/consolidation-catalog.sql" > "$out/catalog-after.json"
cmp "$out/catalog-before.json" "$out/catalog-after.json" || {
  echo "Schema/catalog changed during export: reject this candidate." >&2; exit 1;
}
# Never automatically commit or apply this SQL. It may contain environment-specific
# references, hard-coded secrets, ownership clauses or managed dependencies.
(cd "$out" && sha256sum schema.candidate.dump schema.toc.txt pre-data.candidate.sql post-data.candidate.sql catalog-before.json migration-classification.json migration-content-evidence.json known-gap-observations.txt > SHA256SUMS)
echo "Read-only candidate and audit generated. Managed overlays, approved seed data, secret scan and isolated restore remain mandatory."
