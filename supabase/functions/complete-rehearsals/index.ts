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

function calculateRehearsalStage(totalMinutes: number): RehearsalStage {
  if (totalMinutes >= 360) return 'perfected';
  if (totalMinutes >= 300) return 'well_rehearsed';
  if (totalMinutes >= 180) return 'familiar';
  if (totalMinutes >= 60) return 'learning';
  return 'unlearned';
}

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

        // Calculate duration in minutes
        const startTime = new Date(rehearsal.scheduled_start)
        const endTime = new Date(rehearsal.scheduled_end)
        const durationMinutes = Math.floor((endTime.getTime() - startTime.getTime()) / (1000 * 60))
        const durationHours = durationMinutes / 60

        // Character and instrument XP are awarded atomically by the completed-
        // rehearsal database trigger. Keep the displayed amount in sync with it.
        
        // === MORALE → REHEARSAL EFFECTIVENESS (v1.0.985) ===
        // High morale = more productive rehearsals; low morale = distracted, less effective
        let rehearsalMoraleMod = 1.0
        try {
          const { data: bandM } = await supabase.from('bands').select('morale').eq('id', rehearsal.band_id).single()
          const moraleVal = (bandM as any)?.morale ?? 50
          rehearsalMoraleMod = parseFloat((0.7 + (Math.max(0, Math.min(100, moraleVal)) / 100) * 0.6).toFixed(2)) // 0.7x to 1.3x
          console.log(`Rehearsal morale: ${moraleVal} → effectiveness ${rehearsalMoraleMod}x`)
        } catch (_e) { /* non-critical */ }
        
        const xpEarned = durationMinutes >= 30 && durationMinutes <= 360
          ? Math.min(90, Math.max(5, Math.round(durationHours * 15)))
          : 0
        const chemistryGain = Math.floor((durationHours * 2 + 1) * rehearsalMoraleMod)

        // Update rehearsal record - this will trigger the database trigger
        const { data: settled, error: updateError } = await supabase
          .from('band_rehearsals')
          .update({
            status: 'completed',
            completed_at: new Date().toISOString(),
            xp_earned: xpEarned,
            chemistry_gain: chemistryGain,
            familiarity_gained: durationMinutes,
          })
          .eq('id', rehearsal.id)
          .eq('status', 'in_progress')
          .lt('scheduled_end', new Date().toISOString())
          .select('id').maybeSingle()

        if (updateError) {
          throw updateError
        }
        // Another worker may have settled the same rehearsal while we read it.
        // Never apply post-completion side effects for a lost update.
        if (!settled) continue

        // Get songs to update - either from setlist or selected song
        const songsToUpdate: string[] = []
        
        if (rehearsal.selected_song_id) {
          songsToUpdate.push(rehearsal.selected_song_id)
        }
        
        if (rehearsal.setlist_id) {
          const { data: setlistSongs } = await supabase
            .from('setlist_songs')
            .select('song_id')
            .eq('setlist_id', rehearsal.setlist_id)
            .not('song_id', 'is', null)

          setlistSongs?.forEach(s => {
            if (s.song_id && !songsToUpdate.includes(s.song_id)) {
              songsToUpdate.push(s.song_id)
            }
          })
        }

        const songResults: CompletedRehearsal['songResults'] = []
        const minutesPerSong = songsToUpdate.length > 0 
          ? Math.floor(durationMinutes / songsToUpdate.length)
          : 0

        if (songsToUpdate.length > 0) {
          // Fetch song titles
          const { data: songsData } = await supabase
            .from('songs')
            .select('id, title')
            .in('id', songsToUpdate)
          
          const songTitleMap = new Map((songsData || []).map(s => [s.id, s.title]))

          // Update familiarity for each song (using service role - bypasses RLS)
          for (const songId of songsToUpdate) {
            try {
              const { data: existingFamiliarity } = await supabase
                .from('band_song_familiarity')
                .select('familiarity_minutes')
                .eq('band_id', rehearsal.band_id)
                .eq('song_id', songId)
                .maybeSingle()

              const currentMinutes = existingFamiliarity?.familiarity_minutes || 0
              const newMinutes = currentMinutes + minutesPerSong
              const newStage = calculateRehearsalStage(newMinutes)

              console.log(`[complete-rehearsals] Song ${songId}: ${currentMinutes} -> ${newMinutes} (${newStage})`)

              // Upsert using service role (bypasses RLS entirely)
              const { error: upsertError } = await supabase
                .from('band_song_familiarity')
                .upsert({
                  band_id: rehearsal.band_id,
                  song_id: songId,
                  familiarity_minutes: newMinutes,
                  familiarity_percentage: Math.min(100, Math.floor((newMinutes * 100) / 360)),
                  rehearsal_stage: newStage,
                  last_rehearsed_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                }, {
                  onConflict: 'band_id,song_id',
                })

              if (upsertError) {
                console.error(`[complete-rehearsals] Error upserting familiarity for song ${songId}:`, upsertError)
              } else {
                songResults.push({
                  songId,
                  songTitle: songTitleMap.get(songId) || 'Unknown Song',
                  previousMinutes: currentMinutes,
                  addedMinutes: minutesPerSong,
                  newMinutes,
                  newStage,
                })
              }
            } catch (songError) {
              console.error(`[complete-rehearsals] Error processing song ${songId}:`, songError)
            }
          }
        }

        // Update band chemistry and morale
        if (chemistryGain > 0) {
          const { data: band } = await supabase
            .from('bands')
            .select('chemistry_level, morale')
            .eq('id', rehearsal.band_id)
            .single()
          
          if (band) {
            const newChemistry = Math.min(100, (band.chemistry_level || 0) + chemistryGain)
            // v1.0.961: Rehearsals boost morale (+2 per session, more for longer sessions)
            const curMorale = (band as any).morale ?? 50
            const moraleBoost = Math.min(4, Math.floor(durationHours) + 1) // +2 for 1hr, +3 for 2hr, +4 for 3hr+
            const newMorale = Math.min(100, curMorale + moraleBoost)
            
            await supabase
              .from('bands')
              .update({ chemistry_level: newChemistry, morale: newMorale } as any)
              .eq('id', rehearsal.band_id)
            
            console.log(`Rehearsal morale: ${curMorale} → ${newMorale} (+${moraleBoost}) for band ${rehearsal.band_id}`)
          }
        }

        completedRehearsals.push({
          rehearsalId: rehearsal.id,
          bandId: rehearsal.band_id,
          songResults,
          chemistryGain,
          xpEarned,
          durationHours,
        })

        completedCount++
        totalXpAwarded += xpEarned
        totalChemistryGain += chemistryGain
        console.log(`Completed rehearsal ${rehearsal.id}: ${xpEarned} XP, +${chemistryGain} chemistry, ${songResults.length} songs updated`)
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
