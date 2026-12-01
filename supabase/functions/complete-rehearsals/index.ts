import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4'
import {
  completeJobRun,
  failJobRun,
  getErrorMessage,
  safeJson,
  startJobRun,
} from '../_shared/job-logger.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-triggered-by, x-cron-secret',
}

type RehearsalStage = 'unlearned' | 'learning' | 'familiar' | 'well_rehearsed' | 'perfected';

interface CompletedRehearsal {
  rehearsalId: string;
  bandId: string;
  songResults: {
    songId: string;
    songTitle: string;
    previousMinutes: number;
    addedMinutes: number;
    newMinutes: number;
    newStage: RehearsalStage;
  }[];
  chemistryGain: number;
  xpEarned: number;
  durationHours: number;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  const payload = await safeJson<{ triggeredBy?: string; requestId?: string | null; userId?: string }>(req)
  const triggeredBy = payload?.triggeredBy ?? req.headers.get('x-triggered-by') ?? undefined
  let userId = payload?.userId

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const supabase = createClient(supabaseUrl, supabaseKey)

  // The global worker is service/cron-only. A player may request processing
  // only for their own active characters' bands, never for another account.
  const bearer = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim()
  const cronSecret = req.headers.get('x-cron-secret')
  let trusted = Boolean(bearer && supabaseKey && bearer === supabaseKey)
  if (!trusted && cronSecret && cronSecret.length >= 32) {
    const { data, error } = await supabase.rpc('verify_internal_cron_secret', { p_secret: cronSecret })
    trusted = !error && data === true
  }
  if (!trusted) {
    if (!bearer) return new Response(JSON.stringify({ error: 'Authentication required' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    const { data: auth, error } = await supabase.auth.getUser(bearer)
    if (error || !auth.user || auth.user.is_anonymous) return new Response(JSON.stringify({ error: 'Authentication required' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    if (!userId || userId !== auth.user.id) return new Response(JSON.stringify({ error: 'Own account required' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    userId = auth.user.id
  }

  let runId: string | null = null
  const startedAt = Date.now()
  let completedCount = 0
  let errorCount = 0
  let totalXpAwarded = 0
  let totalChemistryGain = 0
  const completedRehearsals: CompletedRehearsal[] = []

  try {
    console.log(`=== Rehearsal Auto-Completion Started at ${new Date().toISOString()} ===`)
    console.log(`[complete-rehearsals] userId: ${userId || 'global cron'}`)

    runId = await startJobRun({
      jobName: 'complete-rehearsals',
      functionName: 'complete-rehearsals',
      supabaseClient: supabase,
      triggeredBy,
      requestPayload: payload ?? null,
      requestId: payload?.requestId ?? null,
    })

    // Build query for rehearsals
    let bandIds: string[] = []
    
    if (userId) {
      // Get user's bands
      const { data: activeProfiles, error: profileError } = await supabase
        .from('profiles').select('id').eq('user_id', userId)
        .eq('is_active', true).is('deleted_at', null).is('died_at', null)
      if (profileError) throw profileError
      const profileIds = (activeProfiles || []).map(p => p.id)
      const { data: bandMemberships, error: bandError } = profileIds.length
        ? await supabase.from('band_members').select('band_id')
            .eq('user_id', userId).eq('member_status', 'active').in('profile_id', profileIds)
        : { data: [], error: null }

      if (bandError) {
        console.error('[complete-rehearsals] Error fetching bands:', bandError)
        throw bandError
      }

      bandIds = bandMemberships?.map(b => b.band_id) || []
      
      if (bandIds.length === 0) {
        await completeJobRun({ jobName: 'complete-rehearsals', runId, supabaseClient: supabase,
          durationMs: Date.now() - startedAt, processedCount: 0, errorCount: 0, resultSummary: { completedCount: 0 } })
        return new Response(
          JSON.stringify({ completed: [], message: 'No bands found' }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
    }

    // First, transition scheduled rehearsals to in_progress if their start time has passed
    let transitionQuery = supabase
      .from('band_rehearsals')
      .update({ status: 'in_progress' })
      .eq('status', 'scheduled')
      .lt('scheduled_start', new Date().toISOString())

    if (bandIds.length > 0) {
      transitionQuery = transitionQuery.in('band_id', bandIds)
    }

    const { error: transitionError } = await transitionQuery

    if (transitionError) {
      console.error('Error transitioning scheduled rehearsals:', transitionError)
    }

    // Now fetch rehearsals that are in_progress and past their scheduled end
    let rehearsalsQuery = supabase
      .from('band_rehearsals')
      .select('*')
      .eq('status', 'in_progress')
      .lt('scheduled_end', new Date().toISOString())

    if (bandIds.length > 0) {
      rehearsalsQuery = rehearsalsQuery.in('band_id', bandIds)
    }

    const { data: rehearsals, error: rehearsalsError } = await rehearsalsQuery

    if (rehearsalsError) {
      console.error('Error fetching rehearsals:', rehearsalsError)
      throw rehearsalsError
    }

    console.log(`Found ${rehearsals?.length || 0} rehearsals to auto-complete`)

    for (const rehearsal of rehearsals || []) {
      try {
        console.log(`Processing rehearsal ${rehearsal.id} for band ${rehearsal.band_id}`)

        // All state and reward changes are owned by the database transaction.
        const { data: settled, error: settleError } = await supabase.rpc(
          'finalize_rehearsal_completion', { p_rehearsal_id: rehearsal.id },
        )
        if (settleError) throw settleError
        if (!settled) continue

        const result = settled as CompletedRehearsal
        completedRehearsals.push(result)
        completedCount++
        totalXpAwarded += result.xpEarned
        totalChemistryGain += result.chemistryGain
        console.log(`Completed rehearsal ${rehearsal.id}: ${result.xpEarned} XP, +${result.chemistryGain} chemistry`)
      } catch (error) {
        errorCount += 1
        console.error(`Error processing rehearsal ${rehearsal.id}:`, error)
      }
    }

    console.log(`=== Rehearsal Auto-Completion Complete: ${completedCount} rehearsals ===`)

    await completeJobRun({
      jobName: 'complete-rehearsals',
      runId,
      supabaseClient: supabase,
      durationMs: Date.now() - startedAt,
      processedCount: completedCount,
      errorCount,
      resultSummary: {
        completedCount,
        totalXpAwarded,
        totalChemistryGain,
        errorCount,
      },
    })

    return new Response(
      JSON.stringify({
        success: true,
        completed: completedRehearsals,
        count: completedCount,
        completedRehearsals: completedCount,
        errors: errorCount,
        totalXpAwarded,
        totalChemistryGain,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (error) {
    await failJobRun({
      jobName: 'complete-rehearsals',
      runId,
      supabaseClient: supabase,
      durationMs: Date.now() - startedAt,
      error,
      resultSummary: {
        completedCount,
        errorCount,
        totalXpAwarded,
        totalChemistryGain,
      },
    })

    console.error('Rehearsal completion error:', error)
    return new Response(
      JSON.stringify({ error: getErrorMessage(error) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
