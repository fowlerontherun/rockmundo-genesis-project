-- Read-only presence checks for explicitly reviewed repository migration effects.
-- A missing marker is a review lead, not proof that no equivalent logic exists.
WITH expected(file,kind,identity,relation_name,member,marker) AS (VALUES
 ('20291220092000','column','festival_sponsor_contracts.festival_sponsor_role','public.festival_sponsor_contracts','festival_sponsor_role',NULL),
 ('20291220092000','routine','public.festival_enforce_sponsor_slots()',NULL,NULL,NULL),
 ('20291220092000','trigger','festival_enforce_sponsor_slots_trigger','public.festival_sponsor_contracts','festival_enforce_sponsor_slots_trigger',NULL),
 ('20291220093000','view','public.festival_sponsor_slot_readiness','public.festival_sponsor_slot_readiness',NULL,NULL),
 ('20291220094000','routine','public.get_festival_canonical_brand_candidates(uuid,text,integer)',NULL,NULL,NULL),
 ('20291220095000','routine','public.festival_require_main_sponsor_at_launch()',NULL,NULL,NULL),
 ('20291220095000','trigger','festival_require_main_sponsor_at_launch_trigger','public.festival_launches','festival_require_main_sponsor_at_launch_trigger',NULL),
 ('20291220096000','routine','public.add_festival_canonical_brand_prospect(uuid,uuid)',NULL,NULL,NULL),
 ('20291220097000','routine','public.festival_require_main_sponsor_at_launch()',NULL,NULL,NULL),
 ('20291220104000','marker','public._simplified_festival_run_readiness(uuid,uuid)',NULL,NULL,'festival_final_results_not_due'),
 ('20291220104100','marker','public.get_public_festival_edition_history(uuid)',NULL,NULL,'v_edition.ends_on IS NOT NULL'),
 ('20291220104100','marker','public.get_public_festival_edition_history(uuid)',NULL,NULL,'v_simplified.completed_at::date < v_edition.ends_on'),
 ('20291220104200','marker','public.run_simplified_festival_edition(uuid,uuid,integer,uuid)',NULL,NULL,E'1 grp,\n      f.n ord,'),
 ('20291220104200','marker','public.run_simplified_festival_edition(uuid,uuid,integer,uuid)',NULL,NULL,E'0,\n      b.bill_rank * 100000 + b.rn,'),
 ('20291220104300','table','public.festival_simplified_artist_payouts','public.festival_simplified_artist_payouts',NULL,NULL),
 ('20291220104300','routine','public._pay_simplified_festival_artist_bookings(uuid)',NULL,NULL,NULL),
 ('20291220104400','table','public.festival_simplified_rerun_archives','public.festival_simplified_rerun_archives',NULL,NULL),
 ('20291220104400','routine','public.prepare_premature_simplified_festival_rerun(uuid,uuid,uuid,text,text)',NULL,NULL,NULL),
 ('20291220104500','marker','public.get_festival_edition_results(uuid,uuid)',NULL,NULL,'artistPayouts'),
 ('20291220104500','marker','public.get_festival_edition_results(uuid,uuid)',NULL,NULL,'artistFeesMinor'),
 ('20291220110100','routine','public.get_my_band_festival_appearances()',NULL,NULL,NULL),
 ('20291220112000','routine','public._festival_reject_late_ticket_sale()',NULL,NULL,NULL),
 ('20291220112000','trigger','festival_reject_late_ticket_sale','public.festival_ticket_sales','festival_reject_late_ticket_sale',NULL),
 ('20291220112100','routine','public.close_expired_festival_ticket_sales()',NULL,NULL,NULL),
 ('20291220112200','routine','public.get_festival_player_ticket_sales_breakdown(uuid)',NULL,NULL,NULL),
 ('20291221100000','routine','public._festival_plan_edition(uuid,text,text)',NULL,NULL,NULL),
 ('20291221100000','routine','public.update_festival_booking_billing(uuid,text)',NULL,NULL,NULL),
 ('20291221100000','routine','public.recent_festival_band_announcements(integer)',NULL,NULL,NULL),
 ('20300101010100','table','public.player_engagement_days','public.player_engagement_days',NULL,NULL),
 ('20300101010100','routine','public.record_player_open()',NULL,NULL,NULL),
 ('20300101010100','routine','public.admin_get_player_retention_analytics()',NULL,NULL,NULL),
 ('20260722102540','column','bank_accounts.profile_id','public.bank_accounts','profile_id',NULL),
 ('20260722102540','index','public.idx_bank_accounts_profile','public.idx_bank_accounts_profile',NULL,NULL)
), checked AS (
 SELECT file,kind,identity,marker,CASE kind
 WHEN 'routine' THEN to_regprocedure(identity) IS NOT NULL
 WHEN 'marker' THEN coalesce((SELECT position(marker in p.prosrc)>0 FROM pg_proc p WHERE p.oid=to_regprocedure(identity)),false)
 WHEN 'column' THEN EXISTS(SELECT 1 FROM pg_attribute a WHERE a.attrelid=to_regclass(relation_name) AND a.attname=member AND a.attnum>0 AND NOT a.attisdropped)
 WHEN 'trigger' THEN EXISTS(SELECT 1 FROM pg_trigger t WHERE t.tgrelid=to_regclass(relation_name) AND t.tgname=member AND NOT t.tgisinternal AND t.tgenabled<>'D')
 WHEN 'table' THEN EXISTS(SELECT 1 FROM pg_class c WHERE c.oid=to_regclass(relation_name) AND c.relkind IN ('r','p'))
 WHEN 'view' THEN EXISTS(SELECT 1 FROM pg_class c WHERE c.oid=to_regclass(relation_name) AND c.relkind='v')
 WHEN 'index' THEN EXISTS(SELECT 1 FROM pg_index i WHERE i.indexrelid=to_regclass(relation_name) AND i.indisvalid)
 ELSE false END AS present
 FROM expected
)
SELECT file,kind,identity,marker,present FROM checked ORDER BY file,kind,identity,marker;
