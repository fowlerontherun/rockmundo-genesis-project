#!/usr/bin/env bash
# Read-only target parity check. Does NOT install a baseline or invoke jobs.
set -euo pipefail
umask 077
if [[ $# != 2 || -z "${PGSERVICE:-}" ]]; then
  echo "Usage: PGSERVICE=rockmundo-disposable bash scripts/supabase/verify-consolidation-restore.sh /secure/source-catalog.json /secure/new-report-dir" >&2
  exit 2
fi
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
source="$(realpath -- "$1")"
out="$(realpath -m -- "$2")"
case "$out/" in "$root/"*) echo "Keep reports outside the checkout" >&2; exit 2;; esac
mkdir -m 700 -- "$out"
export PGOPTIONS="-c default_transaction_read_only=on -c statement_timeout=120000 -c lock_timeout=5000 -c search_path=pg_catalog"
# pg_catalog path makes definition deparsing stable between sessions.
psql -X -w -v ON_ERROR_STOP=1 -At -f "$root/scripts/supabase/consolidation-catalog.sql" > "$out/target-catalog.json"
args=("$source" "$out/target-catalog.json" "$out/parity.json")
if [[ -n "${REVIEWED_CATALOG_EXCEPTIONS:-}" ]]; then args+=("$REVIEWED_CATALOG_EXCEPTIONS"); fi
node "$root/scripts/supabase/compare-consolidation-catalogs.mjs" "${args[@]}"
