-- Read-only definition inventory. Hash function and job command text rather
-- than exposing possible embedded secrets in the catalogue JSON.
WITH app AS (
 SELECT oid,nspname FROM pg_namespace WHERE nspname IN
 ('public','private','career_resume_private','chat_internal','community_goal_private','cooking_internal')
), rel AS (
 SELECT c.*,n.nspname FROM pg_class c JOIN app n ON n.oid=c.relnamespace
 WHERE c.relkind IN ('r','p','v','m','S')
), entries AS (
 SELECT 'relation' AS kind, format('%I.%I',nspname,relname) AS identity,
 jsonb_build_object('kind',relkind,'owner',pg_get_userbyid(relowner),'rls',relrowsecurity,'force_rls',relforcerowsecurity,'acl',relacl::text,'options',reloptions,'view_hash',CASE WHEN relkind IN ('v','m') THEN md5(pg_get_viewdef(oid,true)) END) AS detail FROM rel
 UNION ALL SELECT 'column',format('%I.%I.%I',r.nspname,r.relname,a.attname),
 jsonb_build_object('position',a.attnum,'type',format_type(a.atttypid,a.atttypmod),'notnull',a.attnotnull,'identity',a.attidentity,'generated',a.attgenerated,'acl',a.attacl::text,'default_hash',md5(pg_get_expr(d.adbin,d.adrelid))) FROM rel r JOIN pg_attribute a ON a.attrelid=r.oid LEFT JOIN pg_attrdef d ON d.adrelid=r.oid AND d.adnum=a.attnum WHERE a.attnum>0 AND NOT a.attisdropped
 UNION ALL SELECT 'constraint',format('%I.%I.%I',r.nspname,r.relname,c.conname),jsonb_build_object('hash',md5(pg_get_constraintdef(c.oid,true)),'validated',c.convalidated) FROM pg_constraint c JOIN rel r ON r.oid=c.conrelid
 UNION ALL SELECT 'index',format('%I.%I',n.nspname,c.relname),jsonb_build_object('hash',md5(pg_get_indexdef(c.oid)),'valid',i.indisvalid) FROM pg_index i JOIN pg_class c ON c.oid=i.indexrelid JOIN app n ON n.oid=c.relnamespace
 UNION ALL SELECT 'routine',format('%I.%I(%s)',n.nspname,p.proname,pg_get_function_identity_arguments(p.oid)),jsonb_build_object('kind',p.prokind,'owner',pg_get_userbyid(p.proowner),'acl',p.proacl::text,'security_definer',p.prosecdef,'config_hash',md5(p.proconfig::text),'definition_hash',CASE WHEN p.prokind <> 'a' THEN md5(pg_get_functiondef(p.oid)) END) FROM pg_proc p JOIN app n ON n.oid=p.pronamespace
 UNION ALL SELECT 'policy',format('%I.%I.%I',schemaname,tablename,policyname),jsonb_build_object('roles',roles,'command',cmd,'permissive',permissive,'using_hash',md5(qual),'check_hash',md5(with_check)) FROM pg_policies WHERE schemaname IN ('public','private','career_resume_private','chat_internal','community_goal_private','cooking_internal','auth','storage','realtime')
 UNION ALL SELECT 'trigger',format('%I.%I.%I',n.nspname,c.relname,t.tgname),jsonb_build_object('hash',md5(pg_get_triggerdef(t.oid,true)),'enabled',t.tgenabled) FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE NOT t.tgisinternal AND n.nspname IN ('public','private','career_resume_private','chat_internal','community_goal_private','cooking_internal','auth','storage','realtime')
 UNION ALL SELECT 'extension',e.extname,jsonb_build_object('version',e.extversion,'schema',n.nspname) FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace
 UNION ALL SELECT 'schema',nspname,jsonb_build_object('owner',pg_get_userbyid(nspowner),'acl',nspacl::text) FROM pg_namespace WHERE nspname NOT LIKE 'pg_%' AND nspname<>'information_schema'
 UNION ALL SELECT 'publication_table',format('%I.%I.%I',pubname,schemaname,tablename),jsonb_build_object('columns',attnames,'row_filter_hash',md5(rowfilter)) FROM pg_publication_tables
 UNION ALL SELECT 'bucket',id,jsonb_build_object('public',public,'file_size_limit',file_size_limit,'allowed_mime_types',allowed_mime_types) FROM storage.buckets
 UNION ALL SELECT 'cron',coalesce(jobname,jobid::text),jsonb_build_object('schedule',schedule,'active',active,'command_hash',md5(command),'database',database,'username',username) FROM cron.job
 UNION ALL SELECT 'default_acl',format('%s/%s/%s',pg_get_userbyid(d.defaclrole),coalesce(n.nspname,'<global>'),d.defaclobjtype),jsonb_build_object('acl',d.defaclacl::text) FROM pg_default_acl d LEFT JOIN pg_namespace n ON n.oid=d.defaclnamespace
)
SELECT coalesce(jsonb_agg(jsonb_build_object('kind',kind,'identity',identity,'detail',detail) ORDER BY kind,identity,detail::text),'[]'::jsonb) FROM entries;
