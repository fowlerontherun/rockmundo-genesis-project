// Complete a wedding ceremony: distribute fame, flip marriage to active.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const TIER_FAME = { courthouse: 5, small: 15, medium: 40, grand: 120, legendary: 400 } as const;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const { wedding_id } = await req.json();
    if (!wedding_id) throw new Error('wedding_id required');

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const { data: wedding, error: wErr } = await supabase
      .from('weddings').select('*').eq('id', wedding_id).single();
    if (wErr || !wedding) throw new Error('wedding not found');
    if (wedding.status !== 'planned') {
      return new Response(JSON.stringify({ ok: true, skipped: 'already_' + wedding.status }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Count RSVPs
    const { data: guests, error: guestError } = await supabase
      .from('wedding_guests').select('rsvp_status,gift_cents')
      .eq('wedding_id', wedding_id);
    if (guestError) throw guestError;
    const attending = (guests ?? []).filter((g: any) => g.rsvp_status === 'accepted').length;
    const totalGifts = (guests ?? []).reduce((sum: number, g: any) => sum + (g.gift_cents ?? 0), 0);

    const baseFame = (TIER_FAME as any)[wedding.tier] ?? 15;
    const attendanceBoost = Math.min(2, 1 + attending / Math.max(1, wedding.guest_count));
    const fameGained = Math.max(0, Math.min(2_000_000_000, Math.round(baseFame * attendanceBoost)));

    const { data: completed, error } = await supabase.rpc('finish_engaged_wedding', {
      p_wedding: wedding_id, p_attendance: attending, p_fame: fameGained, p_gifts: totalGifts,
    });
    if (error) throw error;
    if (!completed) throw new Error('Wedding is not due or engagement is no longer current');

    return new Response(JSON.stringify({ ok: true, fame_gained: fameGained, attendance: attending }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
