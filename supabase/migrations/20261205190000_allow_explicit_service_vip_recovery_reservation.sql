-- Service-only explicit recovery may reserve a future concierge departure.
CREATE OR REPLACE FUNCTION public.book_vip_gig_concierge_travel(p_profile_id uuid, p_gig_id uuid, p_idempotency_key uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_gig record;
  v_from public.cities%ROWTYPE;
  v_to public.cities%ROWTYPE;
  v_existing jsonb;
  v_distance numeric;
  v_mode text;
  v_service_label text;
  v_duration numeric;
  v_departure timestamptz;
  v_arrival timestamptz;
  v_status text;
  v_history_id uuid;
  v_booking_id uuid := gen_random_uuid();
  v_result jsonb;
BEGIN
  IF p_profile_id IS NULL OR p_gig_id IS NULL OR p_idempotency_key IS NULL THEN
    RAISE EXCEPTION 'vip_concierge_invalid_request' USING ERRCODE='22023';
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles
  WHERE id = p_profile_id
    AND died_at IS NULL
    AND deleted_at IS NULL
  FOR UPDATE;

  IF v_profile.id IS NULL THEN
    RAISE EXCEPTION 'vip_concierge_profile_not_found' USING ERRCODE='P0001';
  END IF;

  -- Active VIP membership is the authoritative concierge entitlement.

  IF NOT EXISTS (
    SELECT 1
    FROM public.vip_subscriptions vs
    WHERE vs.user_id = v_profile.user_id
      AND vs.status = 'active'
      AND vs.expires_at >= now()
  ) THEN
    RAISE EXCEPTION 'vip_concierge_requires_active_vip' USING ERRCODE='42501';
  END IF;

  SELECT result_snapshot INTO v_existing
  FROM public.authoritative_travel_bookings
  WHERE profile_id = v_profile.id
    AND idempotency_key = p_idempotency_key;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing || jsonb_build_object('idempotent', true);
  END IF;

  SELECT g.id, g.band_id, g.scheduled_date, g.status, v.city_id AS venue_city_id
  INTO v_gig
  FROM public.gigs g
  JOIN public.venues v ON v.id = g.venue_id
  WHERE g.id = p_gig_id;

  IF v_gig.id IS NULL OR v_gig.status <> 'scheduled' THEN
    RETURN jsonb_build_object('status','gig_not_eligible','booked',false);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.band_members bm
    WHERE bm.band_id = v_gig.band_id
      AND bm.profile_id = v_profile.id
      AND coalesce(bm.member_status, 'active') = 'active'
  ) THEN
    RAISE EXCEPTION 'vip_concierge_not_gig_performer' USING ERRCODE='42501';
  END IF;

  IF v_profile.current_city_id IS NULL OR v_gig.venue_city_id IS NULL THEN
    RAISE EXCEPTION 'vip_concierge_city_missing' USING ERRCODE='P0001';
  END IF;

  IF v_profile.current_city_id = v_gig.venue_city_id THEN
    RETURN jsonb_build_object('status','already_in_city','booked',false);
  END IF;

  IF coalesce(v_profile.is_traveling, false) OR EXISTS (
    SELECT 1 FROM public.player_travel_history th
    WHERE th.profile_id = v_profile.id
      AND (th.status = 'in_progress' OR
           (th.status = 'scheduled' AND
             (th.tour_leg_id IS NULL OR
              (th.from_city_id = v_profile.current_city_id AND th.arrival_time >= now()))))
  ) THEN
    RETURN jsonb_build_object('status','travel_already_planned','booked',false);
  END IF;

  SELECT * INTO v_from FROM public.cities WHERE id = v_profile.current_city_id;
  SELECT * INTO v_to FROM public.cities WHERE id = v_gig.venue_city_id;

  IF v_from.id IS NULL OR v_to.id IS NULL OR
     v_from.latitude IS NULL OR v_from.longitude IS NULL OR
     v_to.latitude IS NULL OR v_to.longitude IS NULL THEN
    RAISE EXCEPTION 'vip_concierge_city_coordinates_missing' USING ERRCODE='P0001';
  END IF;

  v_distance := 6371 * 2 * asin(sqrt(
    power(sin(radians((v_to.latitude - v_from.latitude) / 2)), 2) +
    cos(radians(v_from.latitude)) * cos(radians(v_to.latitude)) *
    power(sin(radians((v_to.longitude - v_from.longitude) / 2)), 2)
  ));

  IF v_from.country = v_to.country AND v_distance <= 500 THEN
    v_mode := 'vip_limo';
    v_service_label := 'chauffeur-driven limo';
    v_duration := greatest(0.4, round((v_distance / 120.0 + 0.20) * 10) / 10.0);
  ELSE
    v_mode := 'vip_private_jet';
    v_service_label := 'private jet with pilot';
    v_duration := greatest(0.6, round((v_distance / 950.0 + 0.60) * 10) / 10.0);
  END IF;

  v_duration := greatest(0.5, round((v_duration - 0.5) * 10) / 10.0);

  v_departure := v_gig.scheduled_date - make_interval(secs => round((v_duration + 1.5) * 3600)::integer);

  IF v_departure > now() + interval '70 minutes' AND current_setting('rockmundo.vip_recovery_booking',true) IS DISTINCT FROM 'on' THEN
    RETURN jsonb_build_object(
      'status','not_due',
      'booked',false,
      'transportType',v_mode,
      'plannedDeparture',v_departure,
      'estimatedDurationHours',v_duration
    );
  END IF;

  v_departure := greatest(now(), v_departure);
  v_arrival := v_departure + make_interval(secs => round(v_duration * 3600)::integer);
  -- Do not launch a journey that cannot arrive before the no-show grace expires.
  IF v_arrival > v_gig.scheduled_date + interval '12 hours' THEN
    RETURN jsonb_build_object('status','arrival_too_late','booked',false);
  END IF;
  -- A later prebooked tour leg is not a reason to strand the character.
  -- Keep existing usable bookings and refuse real overlaps.
  IF EXISTS (
    SELECT 1 FROM public.player_travel_history th
    WHERE th.profile_id=v_profile.id AND th.status='scheduled'
      AND th.arrival_time>now()
      AND COALESCE(th.scheduled_departure_time,th.departure_time)<v_arrival
      AND th.arrival_time>v_departure
      AND NOT (th.tour_leg_id IS NOT NULL AND th.from_city_id IS DISTINCT FROM v_profile.current_city_id
               AND th.to_city_id=v_to.id)
  ) THEN
    RETURN jsonb_build_object('status','travel_conflict','booked',false);
  END IF;
  v_status := CASE WHEN v_departure <= now() + interval '1 minute' THEN 'in_progress' ELSE 'scheduled' END;

  INSERT INTO public.player_travel_history(
    user_id, profile_id, from_city_id, to_city_id, transport_type,
    cost_paid, travel_duration_hours, departure_time, scheduled_departure_time,
    arrival_time, status
  ) VALUES (
    v_profile.user_id, v_profile.id, v_from.id, v_to.id, v_mode,
    0, v_duration, v_departure, v_departure,
    v_arrival, v_status
  ) RETURNING id INTO v_history_id;

  INSERT INTO public.player_scheduled_activities(
    user_id, profile_id, activity_type, status, scheduled_start, scheduled_end,
    title, description, location, metadata
  ) VALUES (
    v_profile.user_id, v_profile.id, 'travel', v_status, v_departure, v_arrival,
    'VIP Gig Concierge: ' || v_from.name || ' → ' || v_to.name,
    initcap(replace(v_mode, '_', ' ')) || ' arranged automatically for your gig',
    v_to.name || ', ' || v_to.country,
    jsonb_build_object(
      'travel_history_id', v_history_id,
      'authoritative_travel_booking_id', v_booking_id,
      'gig_id', v_gig.id,
      'from_city_id', v_from.id,
      'to_city_id', v_to.id,
      'transport_type', v_mode,
      'vip_concierge', true,
      'service', v_service_label,
      'included_with_vip', true,
      'fare', 0,
      'travel_tax', 0,
      'total_cost', 0
    )
  );

  IF v_status = 'in_progress' THEN
    UPDATE public.profiles
    SET is_traveling = true,
        travel_arrives_at = v_arrival
    WHERE id = v_profile.id;
  END IF;

  v_result := jsonb_build_object(
    'bookingId', v_booking_id,
    'travelHistoryId', v_history_id,
    'profileId', v_profile.id,
    'gigId', v_gig.id,
    'fromCityId', v_from.id,
    'fromCityName', v_from.name,
    'toCityId', v_to.id,
    'toCityName', v_to.name,
    'transportType', v_mode,
    'service', v_service_label,
    'fare', 0,
    'travelTax', 0,
    'totalCost', 0,
    'durationHours', v_duration,
    'scheduledDepartureTime', v_departure,
    'arrivalTime', v_arrival,
    'status', v_status,
    'includedWithVip', true,
    'idempotent', false
  );

  INSERT INTO public.authoritative_travel_bookings(
    id, user_id, profile_id, from_city_id, to_city_id, transport_type,
    raw_fare, adjusted_fare, travel_tax, total_cost,
    raw_duration_hours, adjusted_duration_hours, average_transport_rating,
    transport_cost_multiplier, transport_duration_multiplier,
    scheduled_departure_time, arrival_time, travel_history_id,
    fare_transaction_id, tax_transaction_id, idempotency_key,
    quote_snapshot, result_snapshot
  ) VALUES (
    v_booking_id, v_profile.user_id, v_profile.id, v_from.id, v_to.id, v_mode,
    0, 0, 0, 0,
    v_duration, v_duration, 100,
    1, 1,
    v_departure, v_arrival, v_history_id,
    NULL, NULL, p_idempotency_key,
    jsonb_build_object(
      'formulaVersion','vip-gig-concierge-v2',
      'vipConcierge',true,
      'gigId',v_gig.id,
      'distanceKm',round(v_distance),
      'service',v_service_label,
      'includedWithVip',true
    ),
    v_result
  );

  BEGIN
    INSERT INTO public.activity_feed(user_id, profile_id, activity_type, message, metadata)
    VALUES (
      v_profile.user_id,
      v_profile.id,
      'travel',
      'VIP Gig Concierge arranged a ' || v_service_label || ' from ' || v_from.name || ' to ' || v_to.name,
      jsonb_build_object('gig_id',v_gig.id,'vip_concierge',true,'travel_history_id',v_history_id,'transport_type',v_mode)
    );
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  BEGIN
    INSERT INTO public.player_inbox(user_id, category, title, message, metadata)
    VALUES (
      v_profile.user_id,
      'travel',
      'VIP Gig Concierge arranged',
      'Your ' || v_service_label || ' to ' || v_to.name || ' has been arranged automatically for your upcoming show.',
      jsonb_build_object('profile_id',v_profile.id,'gig_id',v_gig.id,'vip_concierge',true,'travel_history_id',v_history_id,'transport_type',v_mode,'arrival_time',v_arrival)
    );
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  RETURN v_result;
END;
$function$;
REVOKE ALL ON FUNCTION public.book_vip_gig_concierge_travel(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.book_vip_gig_concierge_travel(uuid,uuid,uuid) TO service_role;
