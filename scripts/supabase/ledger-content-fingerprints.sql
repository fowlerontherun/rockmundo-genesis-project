-- Read-only; keep live-only SQL fingerprints private.
WITH source AS (
 SELECT version, cardinality(statements) AS statement_count, statements[1] AS body
 FROM supabase_migrations.schema_migrations
), variants AS (
 SELECT version, statement_count, body,rtrim(body,E'\r\n')||E'\n' AS lf,rtrim(body,E'\r\n') AS no_lf FROM source
), hashes AS (
 SELECT version,statement_count,
 CASE WHEN statement_count=1 THEN encode(extensions.digest(convert_to('blob '||octet_length(body)::text,'UTF8')||decode('00','hex')||convert_to(body,'UTF8'),'sha1'),'hex') END AS raw,
 CASE WHEN statement_count=1 THEN encode(extensions.digest(convert_to('blob '||octet_length(lf)::text,'UTF8')||decode('00','hex')||convert_to(lf,'UTF8'),'sha1'),'hex') END AS lf,
 CASE WHEN statement_count=1 THEN encode(extensions.digest(convert_to('blob '||octet_length(no_lf)::text,'UTF8')||decode('00','hex')||convert_to(no_lf,'UTF8'),'sha1'),'hex') END AS no_lf
 FROM variants
)
SELECT coalesce(jsonb_agg(to_jsonb(hashes) ORDER BY version),'[]'::jsonb) FROM hashes;
