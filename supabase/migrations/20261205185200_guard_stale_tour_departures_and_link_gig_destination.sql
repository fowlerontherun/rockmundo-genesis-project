-- Start booked tour journeys from the character's actual city.
-- Ordinary travel completion owns arrival and its existing side effects.
CREATE OR REPLACE FUNCTION public.start_due_tour_travel()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE r record; n integer := 0; changed integer;
BEGIN
  FOR r IN
    SELECT h.id, h.profile_id, h.user_id, h.from_city_id, h.arrival_time,
           COALESCE(h.scheduled_departure_time,h.departure_time) AS departure
    FROM public.player_travel_history h
    JOIN public.profiles p ON p.id=h.profile_id AND p.user_id=h.user_id
    JOIN public.tour_travel_legs l ON l.id=h.tour_leg_id
    JOIN public.tours t ON t.id=l.tour_id
    WHERE h.status='scheduled' AND l.status IS DISTINCT FROM 'cancelled'
      AND t.status IN ('scheduled','active','in_progress') AND NOT COALESCE(t.cancelled,false)
      AND COALESCE(h.scheduled_departure_time,h.departure_time)<=now()
      AND h.arrival_time>COALESCE(h.scheduled_departure_time,h.departure_time)
      AND h.arrival_time>=now()-interval '12 hours'
      AND p.died_at IS NULL AND p.deleted_at IS NULL AND p.is_active
      AND p.current_city_id=h.from_city_id AND NOT COALESCE(p.is_traveling,false)
    ORDER BY COALESCE(h.scheduled_departure_time,h.departure_time),h.id
    LIMIT 100
    FOR UPDATE OF p SKIP LOCKED
  LOOP
    BEGIN
      -- Re-check after each transition: one active trip per character.
      IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=r.profile_id
          AND p.current_city_id=r.from_city_id AND NOT COALESCE(p.is_traveling,false))
         OR EXISTS (SELECT 1 FROM public.player_travel_history h
                    WHERE h.profile_id=r.profile_id AND h.status='in_progress')
      THEN CONTINUE; END IF;
      UPDATE public.player_travel_history SET status='in_progress'
        WHERE id=r.id AND status='scheduled';
      GET DIAGNOSTICS changed=ROW_COUNT;
      IF changed=0 THEN CONTINUE; END IF;
      UPDATE public.profiles SET is_traveling=true,travel_arrives_at=r.arrival_time
        WHERE id=r.profile_id AND user_id=r.user_id;
      UPDATE public.player_scheduled_activities SET status='in_progress'
        WHERE profile_id=r.profile_id AND activity_type='travel' AND status='scheduled'
          AND metadata->>'travel_history_id'=r.id::text;
      n:=n+1;
    EXCEPTION WHEN OTHERS THEN
      RAISE LOG 'tour departure % failed: %',r.id,SQLERRM;
    END;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.start_due_tour_travel() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.start_due_tour_travel() TO service_role;

-- Warn each active human performer at 72h, 24h and 2h if no plausible
-- arrival is booked. Never debit a fare or change a gig from this worker.
CREATE OR REPLACE FUNCTION public.remind_unbooked_gig_travel()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE n integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('rockmundo:remind-unbooked-gig-travel'));
  WITH candidates AS (
    SELECT DISTINCT p.id AS profile_id,p.user_id,g.id AS gig_id,b.name AS band_name,
      v.name AS venue_name,c.name AS city_name,c.id AS city_id,g.scheduled_date,
      CASE WHEN g.scheduled_date<=now()+interval '2 hours' THEN '2h'
           WHEN g.scheduled_date<=now()+interval '24 hours' THEN '24h' ELSE '72h' END AS stage,
      EXISTS(SELECT 1 FROM public.vip_subscriptions vs WHERE vs.user_id=p.user_id
        AND vs.status='active' AND vs.expires_at>=now()) AS vip
    FROM public.gigs g JOIN public.venues v ON v.id=g.venue_id
      JOIN public.cities c ON c.id=v.city_id JOIN public.bands b ON b.id=g.band_id
      JOIN public.band_members bm ON bm.band_id=b.id
      JOIN public.profiles p ON p.id=bm.profile_id
    WHERE g.status='scheduled' AND g.scheduled_date>now()
      AND g.scheduled_date<=now()+interval '72 hours'
      AND COALESCE(bm.member_status,'active')='active' AND p.is_active
      AND p.died_at IS NULL AND p.deleted_at IS NULL
      AND p.current_city_id IS DISTINCT FROM v.city_id
      AND NOT EXISTS (
        SELECT 1 FROM public.player_travel_history h
        WHERE h.profile_id=p.id AND h.to_city_id=v.city_id
          AND h.status IN ('scheduled','in_progress')
          AND h.arrival_time BETWEEN now() AND g.scheduled_date
          AND (h.status='in_progress' OR
               (COALESCE(h.scheduled_departure_time,h.departure_time)>=now()
                 AND (h.from_city_id=p.current_city_id OR EXISTS (
                   SELECT 1 FROM public.player_travel_history prior
                   WHERE prior.profile_id=p.id AND prior.to_city_id=h.from_city_id
                     AND prior.status IN ('scheduled','in_progress')
                     AND prior.arrival_time BETWEEN now() AND COALESCE(h.scheduled_departure_time,h.departure_time)
                     AND (prior.status='in_progress' OR prior.from_city_id=p.current_city_id)
                 ))))
      )
  ), inserted AS (
    INSERT INTO public.notifications(user_id,profile_id,category,type,title,message,action_path,metadata)
    SELECT c.user_id,c.profile_id,'travel','warning',
      'Gig travel needs attention — '||c.band_name,
      'Your show at '||c.venue_name||' in '||c.city_name||' is on '||
      to_char(c.scheduled_date AT TIME ZONE 'UTC','DD Mon HH24:MI')||' UTC. '||
      CASE WHEN c.vip THEN 'VIP Concierge will attempt to arrange free transport; check for blocked or conflicting journeys.'
           ELSE 'No suitable arrival is booked. Open Travel to choose your transport and confirm the fare before departure.' END,
      '/travel?destination='||c.city_id::text,
      jsonb_build_object('kind','gig_travel_missing','gig_id',c.gig_id,'destination_city_id',c.city_id,'stage',c.stage,'vip',c.vip)
    FROM candidates c
    WHERE NOT EXISTS (SELECT 1 FROM public.notifications n WHERE n.profile_id=c.profile_id
      AND n.metadata @> jsonb_build_object('kind','gig_travel_missing','gig_id',c.gig_id,'stage',c.stage))
    RETURNING id
  ) SELECT count(*) INTO n FROM inserted;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.remind_unbooked_gig_travel() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.remind_unbooked_gig_travel() TO service_role;


-- Upgrade existing reminder deep links too.
UPDATE public.notifications SET action_path='/travel?destination='||(metadata->>'destination_city_id') WHERE metadata->>'kind'='gig_travel_missing' AND action_path='/travel' AND metadata->>'destination_city_id' IS NOT NULL;
