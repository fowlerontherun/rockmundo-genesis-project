CREATE INDEX festival_guest_solos_edition_idx ON public.festival_guest_solos(edition_id);
CREATE INDEX festival_guest_solos_guest_band_idx ON public.festival_guest_solos(guest_band_id);
CREATE INDEX festival_guest_solos_guest_profile_idx ON public.festival_guest_solos(guest_profile_id);
CREATE INDEX festival_guest_solos_host_band_idx ON public.festival_guest_solos(host_band_id);
CREATE INDEX festival_guest_solos_host_profile_idx ON public.festival_guest_solos(host_profile_id);
CREATE INDEX festival_guest_solos_session_idx ON public.festival_guest_solos(session_id);
CREATE INDEX festival_guest_solos_twaat_idx ON public.festival_guest_solos(twaat_id);
DO $migration$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('private.festival_guest_solo(uuid,text,uuid,integer,uuid,boolean)'::regprocedure) INTO definition;
 definition:=replace(definition,'AND gm.band_id<>b.band_id ORDER BY gb.id LIMIT 1','AND gm.band_id<>b.band_id AND gb.status IN(''confirmed'',''awaiting_schedule'',''scheduled'') AND NOT coalesce(gm.is_touring_member,false) AND EXISTS(SELECT 1 FROM public.band_touring_friendships f WHERE f.band_low=least(b.band_id,gm.band_id) AND f.band_high=greatest(b.band_id,gm.band_id) AND f.status=''accepted'') ORDER BY gb.id LIMIT 1');
 definition:=replace(definition,'WHERE private.festival_guest_solo_eligible(b.id,gm.profile_id)','WHERE gm.member_status=''active'' AND NOT coalesce(gm.is_touring_member,false) AND private.festival_guest_solo_eligible(b.id,gm.profile_id) AND EXISTS(SELECT 1 FROM public.band_touring_friendships f WHERE f.band_low=least(b.band_id,gm.band_id) AND f.band_high=greatest(b.band_id,gm.band_id) AND f.status=''accepted'')');
 definition:=replace(definition,'UPDATE public.festival_guest_solos SET joined_at=now(),session_id=s.id,version=version+1 WHERE id=i.id;', 'IF public.dj_external_schedule_conflict(actor,s.scheduled_start_at,s.scheduled_end_at) IS NOT NULL THEN RAISE EXCEPTION ''A booked activity overlaps this guest solo''; END IF;
   UPDATE public.festival_guest_solos SET joined_at=now(),session_id=s.id,version=version+1 WHERE id=i.id;');
 EXECUTE definition;
 SELECT pg_get_functiondef('private.festival_guest_solo_completed()'::regprocedure) INTO definition;
 definition:=replace(definition,'g.joined_at IS NOT NULL AND g.rewarded_at IS NULL','g.joined_at IS NOT NULL AND g.joined_at BETWEEN NEW.actual_start_at AND NEW.actual_end_at AND g.rewarded_at IS NULL');
 definition:=replace(definition,'IF i.host_share AND i.guest_share THEN','a:=NULL; post_id:=NULL;
  IF i.host_share AND i.guest_share THEN
   BEGIN');
 definition:=replace(definition,'INSERT INTO public.twaats(account_id,body,visibility) VALUES(a,story,''public'') RETURNING id INTO post_id;', 'INSERT INTO public.twaats(account_id,body,visibility) VALUES(a,story,''public'') RETURNING id INTO post_id;');
 definition:=replace(definition,'END IF;
  END IF;
  UPDATE public.festival_guest_solos', 'END IF;
   EXCEPTION WHEN OTHERS THEN post_id:=NULL; RAISE WARNING ''Guest solo Twaater publication failed for invitation %: %'',i.id,SQLSTATE;
   END;
  END IF;
  UPDATE public.festival_guest_solos');
 EXECUTE definition;
END;
$migration$;