-- #4237 production-safe smoke: all fixture rows and vote-counter
-- effects are rolled back, and no real ceremony ballot is changed.
BEGIN;
DO $checks$
DECLARE actor uuid; chr uuid; band uuid; band_name text; foreign_chr uuid; show_id uuid;
 ids uuid[]:=ARRAY[]::uuid[]; nominee_id uuid; vote public.award_votes%rowtype;
 n integer;
BEGIN
 SELECT p.user_id,p.id,b.id,b.name INTO actor,chr,band,band_name
 FROM public.profiles p JOIN auth.users a ON a.id=p.user_id
 JOIN public.bands b ON b.leader_id=p.id
 WHERE COALESCE(p.is_active,true) AND p.died_at IS NULL
   AND b.status='active' LIMIT 1;
 IF actor IS NULL THEN RAISE EXCEPTION 'no_band_leader_fixture'; END IF;
 SELECT id INTO foreign_chr FROM public.profiles WHERE user_id<>actor LIMIT 1;

 -- Use real player-owned band nominations and configured categories. The
 -- separate nomination-submission authority rejects fabricated player IDs,
 -- unknown categories and client-preselected shortlists. Honor those rules
 -- before advancing the *fixture* to the voting phase as the test administrator.
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 INSERT INTO public.award_shows(show_name,year,status,ceremony_date,categories)
 VALUES('Rollback-only ballot security check',2026,'nominations_open',now()+interval '1 day',
   (SELECT jsonb_agg(jsonb_build_object('name','Rollback category '||i))
      FROM generate_series(1,5) AS i))
 RETURNING id INTO show_id;
 FOR n IN 1..5 LOOP
  INSERT INTO public.award_nominations
    (award_show_id,category_name,nominee_type,nominee_id,nominee_name,user_id,status,band_id)
  VALUES(show_id,'Rollback category '||n,'band',band::text,band_name,actor,'pending',band)
  RETURNING id INTO nominee_id;
  ids:=array_append(ids,nominee_id);
 END LOOP;
 UPDATE public.award_nominations SET status='shortlisted' WHERE award_show_id=show_id;
 UPDATE public.award_shows SET status='voting_open' WHERE id=show_id;

 IF has_table_privilege('authenticated','public.award_votes','insert')
   OR has_table_privilege('anon','public.award_votes','insert')
   OR has_table_privilege('authenticated','public.award_votes','truncate')
   OR has_table_privilege('anon','public.award_votes','truncate')
   OR has_table_privilege('authenticated','public.award_votes','trigger')
   OR has_column_privilege('authenticated','public.award_votes','voter_account_id','select')
   OR NOT has_column_privilege('authenticated','public.award_votes','nomination_id','select')
   OR has_function_privilege('anon','public.cast_award_vote(uuid,uuid,text,uuid,uuid)','execute')
   OR NOT has_function_privilege('authenticated','public.cast_award_vote(uuid,uuid,text,uuid,uuid)','execute')
 THEN RAISE EXCEPTION 'ballot_grants_expose_direct_vote'; END IF;

 EXECUTE 'SET LOCAL ROLE authenticated';
 BEGIN
  INSERT INTO public.award_votes(nomination_id,voter_type,voter_id,weight)
  VALUES(ids[1],'jury',chr,10000);
  RAISE EXCEPTION 'unsafe_direct_vote_allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 BEGIN
  PERFORM public.cast_award_vote(ids[1],show_id,'jury',chr,NULL);
  RAISE EXCEPTION 'jury_identity_spoof_allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 BEGIN
  PERFORM public.cast_award_vote(ids[1],show_id,'player',foreign_chr,NULL);
  RAISE EXCEPTION 'cross_account_identity_allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 vote:=public.cast_award_vote(ids[1],show_id,'player',chr,NULL);
 IF vote.weight<>1 OR vote.voter_account_id<>actor OR vote.voter_type<>'player'
 THEN RAISE EXCEPTION 'server_voter_identity_or_weight_wrong'; END IF;
 BEGIN
  PERFORM public.cast_award_vote(ids[1],show_id,'band',chr,band);
  RAISE EXCEPTION 'same_nomination_via_band_accepted';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
 vote:=public.cast_award_vote(ids[2],show_id,'band',chr,band);
 IF vote.weight<>1 OR vote.voter_id<>band OR vote.voter_account_id<>actor
 THEN RAISE EXCEPTION 'band_vote_not_owned_by_account'; END IF;
 PERFORM public.cast_award_vote(ids[3],show_id,'player',chr,NULL);
 IF public.award_show_account_vote_count(show_id)<>3 THEN
   RAISE EXCEPTION 'private_account_vote_count_rpc_wrong'; END IF;
 BEGIN
  PERFORM public.cast_award_vote(ids[4],show_id,'band',chr,band);
  RAISE EXCEPTION 'fourth_vote_accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 EXECUTE 'RESET ROLE';

 IF (SELECT count(*) FROM public.award_votes WHERE nomination_id=ANY(ids)
    AND voter_account_id=actor)<>3
 THEN RAISE EXCEPTION 'unexpected_account_ballot_total'; END IF;
 IF (SELECT sum(vote_count) FROM public.award_nominations WHERE id=ANY(ids))<>3
 THEN RAISE EXCEPTION 'award_nomination_totals_not_synchronized'; END IF;

 UPDATE public.award_shows SET status='completed' WHERE id=show_id;
 EXECUTE 'SET LOCAL ROLE authenticated';
 BEGIN
  PERFORM public.cast_award_vote(ids[4],show_id,'player',chr,NULL);
  RAISE EXCEPTION 'closed_ballot_accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 EXECUTE 'RESET ROLE';
END $checks$;
ROLLBACK;
SELECT 'award_vote_account_security_passed' result;
