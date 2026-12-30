import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { calculateLiveSetup, combineBandAndMemberEquipment, resolveGigStageEquipment } from '../_shared/live-setup.ts';
import { scoreAssignedShowCrew } from '../_shared/crew-score.ts';
import { assessStageTourArrival } from '../_shared/stage-tour-arrival.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) throw new Error('Authentication required');

    const token = authHeader.replace(/^Bearer\s+/i, '');
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    );

    const { data: authData, error: authError } = await supabase.auth.getUser(token);
    if (authError || !authData.user) throw new Error('Authentication required');

    const { gigId } = await req.json();
    if (!gigId) throw new Error('gigId is required');

    const { data: gig, error: gigError } = await supabase
      .from('gigs')
      .select('id,band_id,tour_id,venues!gigs_venue_id_fkey(capacity,city_id)')
      .eq('id', gigId)
      .maybeSingle();

    if (gigError) throw gigError;
    if (!gig?.band_id) throw new Error('Gig not found');

    const { data: membership, error: membershipError } = await supabase
      .from('band_members')
      .select('id')
      .eq('band_id', gig.band_id)
      .eq('user_id', authData.user.id)
      .maybeSingle();

    if (membershipError) throw membershipError;
    if (!membership) throw new Error('You are not a member of this band');

    const [equipmentRes, loadoutRes, memberInstrumentRes, crewRes, assignmentsRes] = await Promise.all([
      supabase
        .from('band_stage_equipment')
        .select('id,equipment_name,equipment_type,quality_rating,condition_rating,is_active')
        .eq('band_id', gig.band_id),
      supabase
        .from('gig_equipment_loadouts')
        .select('band_stage_equipment_id,is_primary,is_spare')
        .eq('gig_id', gigId),
      supabase
        .from('gig_equipment_loadouts')
        .select('quality_score,condition_score,reliability_score,is_primary,is_spare')
        .eq('gig_id', gigId)
        .eq('source_type', 'member_owned')
        .not('luthiery_snapshot', 'is', null),
      supabase
        .from('band_crew_members')
        .select('id,crew_type,skill_level,cohesion_rating')
        .eq('band_id', gig.band_id),
      supabase
        .from('gig_crew_assignments')
        .select('band_crew_member_id,crew_role,assignment_status')
        .eq('gig_id', gigId),
    ]);

    if (equipmentRes.error) throw equipmentRes.error;
    if (loadoutRes.error) throw loadoutRes.error;
    if (memberInstrumentRes.error) throw memberInstrumentRes.error;
    if (crewRes.error) throw crewRes.error;
    if (assignmentsRes.error) throw assignmentsRes.error;

    const rawVenueCapacity = (gig.venues as { capacity?: number | null } | null)?.capacity ?? null;
    const bandEquipmentResolution = resolveGigStageEquipment(equipmentRes.data || [], loadoutRes.data || [], rawVenueCapacity);
    // Advisory only: the manager-editable manifest is not a delivery receipt.
    // Scope the linked tour to the authenticated gig's band before reading it.
    let equipmentTransport: ReturnType<typeof assessStageTourArrival> | null = null;
    let equipmentTransportUnavailable = false;
    if (gig.tour_id) {
      const tour = await supabase.from('tours').select('id')
        .eq('id', gig.tour_id).eq('band_id', gig.band_id).maybeSingle();
      if (tour.error || !tour.data) {
        equipmentTransportUnavailable = true;
      } else {
        const manifest = await supabase.from('tour_equipment_manifest')
          .select('equipment_id,equipment_source,is_spare,in_transit,current_city_id')
          .eq('tour_id', tour.data.id);
        if (manifest.error) {
          equipmentTransportUnavailable = true;
        } else {
          const selectedIds = new Set(bandEquipmentResolution.selectedIds);
          equipmentTransport = assessStageTourArrival(
            (equipmentRes.data || []).filter(item => selectedIds.has(item.id)),
            manifest.data || [],
            (gig.venues as { city_id?: string | null } | null)?.city_id,
          );
        }
      }
    }
    const equipmentResolution = combineBandAndMemberEquipment(
      bandEquipmentResolution,
      memberInstrumentRes.data || [],
    );
    const assignedCrew = scoreAssignedShowCrew(crewRes.data || [], assignmentsRes.data || []);
    const crewSkill = assignedCrew.score;

    const venueCapacity = Number(rawVenueCapacity || 0);
    const result = calculateLiveSetup({
      equipmentQuality: bandEquipmentResolution.score,
      crewSkill,
      venueCapacity,
    });

    return new Response(
      JSON.stringify({
        ...result,
        equipmentCount: equipmentResolution.selectedCount,
        ownedEquipmentCount: equipmentResolution.ownedCount,
        equipmentSelectionMode: equipmentResolution.selectionMode,
        selectedEquipmentIds: equipmentResolution.selectedIds,
        bandEquipmentScore: equipmentResolution.bandEquipmentScore,
        equipmentDepartmentScores: bandEquipmentResolution.departmentScores,
        equipmentPower: bandEquipmentResolution.power,
        equipmentTransport,
        equipmentTransportUnavailable,
        coveredEquipmentDepartments: bandEquipmentResolution.coveredDepartments,
        memberInstrumentScore: equipmentResolution.memberInstrumentScore,
        memberInstrumentCount: equipmentResolution.memberInstrumentCount,
        showCrewCount: assignedCrew.filledRoles,
        attendingCrewCount: assignedCrew.assignedCount,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not calculate Live Setup';
    const status = message === 'Authentication required' ? 401 : message.includes('not a member') ? 403 : 400;
    return new Response(
      JSON.stringify({ error: message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status },
    );
  }
});
