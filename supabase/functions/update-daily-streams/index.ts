import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { authorizePrivilegedJob } from "../_shared/privilegedJobAuth.ts";
import {
  completeJobRun,
  failJobRun,
  getErrorMessage,
  safeJson,
  startJobRun,
} from '../_shared/job-logger.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-triggered-by',
};

// Wall-clock safety: if we approach the edge function timeout, finish gracefully
const WALL_CLOCK_LIMIT_MS = 95_000; // leave time to flush batches and record completion

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const denied = await authorizePrivilegedJob(req);
  if (denied) return denied;

  const payload = await safeJson<{ triggeredBy?: string; requestId?: string | null }>(req);
  const triggeredBy = payload?.triggeredBy ?? req.headers.get('x-triggered-by') ?? undefined;

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseKey);

  let runId: string | null = null;
  let claimedDay: string | null = null;
  let claimedReleaseId: string | null = null;
  const startedAt = Date.now();
  let streamUpdates = 0;
  const salesUpdates = 0;
  let errorCount = 0;
  // Accumulate per-band streaming revenue for morale boosts (v1.0.978)
  const bandStreamingRevenueAccumulator = new Map<string, number>();
  const errorSamples: string[] = [];
  const analyticsRows: Record<string, unknown>[] = [];
  const earningsRows: Record<string, unknown>[] = [];

  // Accumulate label revenue for batch crediting
  const labelRevenueAccumulator = new Map<string, { labelRevenue: number; recoupmentApplied: number; contractId: string }>();

  try {
    const runDate = new Date().toISOString().slice(0, 10);
    // A single release per invocation bounds CPU work and prevents one large
    // catalogue from exhausting the Edge worker's runtime.
    const { data: nextRelease, error: claimError } = await supabase.rpc(
      "claim_next_streaming_release", { p_day: runDate },
    );
    if (claimError) throw claimError;
    if (!nextRelease) {
      return new Response(JSON.stringify({ success: true, noPendingReleases: true, runDate }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    claimedReleaseId = nextRelease;
    claimedDay = runDate;
    console.log('Starting daily streams and sales update...');

    runId = await startJobRun({
      jobName: 'update-daily-streams',
      functionName: 'update-daily-streams',
      supabaseClient: supabase,
      triggeredBy,
      requestPayload: payload ?? null,
      requestId: payload?.requestId ?? null,
    });

    const streamingReleases: Array<{
      id: string;
      song_id: string;
      platform_id: string;
      total_streams: number | null;
      total_revenue: number | null;
      band_id: string | null;
      user_id: string | null;
      created_at: string | null;
      release_date: string | null;
      release_id: string | null;
      songs: { band_id: string | null; quality_score: number | null; status: string } | null;
    }> = [];
    for (let offset = 0; ; offset += 500) {
    const { data: page, error: streamingError } = await supabase
      .from('song_releases')
      .select(`
        id, 
        song_id, 
        platform_id, 
        total_streams, 
        total_revenue,
        band_id,
        user_id,
        created_at,
        release_date,
        release_id,
        songs!inner(band_id, quality_score, status)
      `)
      .eq('is_active', true)
      .eq('release_type', 'streaming')
      .eq('id', claimedReleaseId)
      .in('songs.status', ['recorded', 'released'])
      .lte('release_date', new Date().toISOString())
      .order('id', { ascending: true })
      .range(offset, offset + 499);
    if (streamingError) throw streamingError;
    streamingReleases.push(...(page ?? []));
    if (!page || page.length < 500) break;
    }

    // Get active band count for market scaling
    const { count: activeBandCount } = await supabase
      .from('bands')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'active');
    
    const marketMultiplier = Math.max(1, Math.min(5, 100 / Math.max(activeBandCount || 100, 20)));
    console.log(`Stream market multiplier: ${marketMultiplier.toFixed(2)} (${activeBandCount} active bands)`);

    const AGE_GROUPS = ['13-17', '18-24', '25-34', '35-44', '45-54', '55+'];
    const AGE_WEIGHTS = [
      { group: '13-17', weight: 0.12 },
      { group: '18-24', weight: 0.30 },
      { group: '25-34', weight: 0.25 },
      { group: '35-44', weight: 0.18 },
      { group: '45-54', weight: 0.10 },
      { group: '55+', weight: 0.05 },
    ];

    // Pre-fetch all territories for releases linked to these song_releases
    const releaseIds = [...new Set((streamingReleases || []).map(r => r.release_id).filter(Boolean))];
    const allTerritories: Array<{ release_id: string; country: string; is_active: boolean }> = [];
    // All releases on one label contract share the same recoupment balance.
    // Per-release copies can otherwise recoup the same advance multiple times.
    const contractRecoupedToday = new Map<string, number>();
    if (releaseIds.length > 0) {
      for (let offset = 0; ; offset += 500) {
        const { data: territories, error: territoryError } = await supabase
          .from('release_territories')
          .select('release_id, country, is_active')
          .in('release_id', releaseIds)
          .eq('is_active', true)
          .order('release_id', { ascending: true })
          .order('country', { ascending: true })
          .range(offset, offset + 499);
        if (territoryError) throw territoryError;
        allTerritories.push(...(territories ?? []));
        if (!territories || territories.length < 500) break;
      }
    }

    // Pre-fetch label contract info for releases
    const releaseContractMap = new Map<string, { contractId: string; labelId: string; labelCutPct: number; advanceAmount: number; recoupedAmount: number; dealTypeName: string; endDate: string }>();
    if (releaseIds.length > 0) {
      const { data: releasesWithContracts, error: releaseContractsError } = await supabase
        .from('releases')
        .select('id, label_contract_id, label_revenue_share_pct')
        .in('id', releaseIds)
        .not('label_contract_id', 'is', null);
      if (releaseContractsError) throw releaseContractsError;

      const contractIds = [...new Set((releasesWithContracts || []).map(r => r.label_contract_id).filter(Boolean))];
      if (contractIds.length > 0) {
        const { data: contracts, error: contractsError } = await supabase
          .from('artist_label_contracts')
          .select('id, label_id, royalty_label_pct, royalty_artist_pct, advance_amount, recouped_amount, status, deal_type_id, end_date')
          .in('id', contractIds)
          .eq('status', 'active');
        if (contractsError) throw contractsError;
        // Fetch deal type names
        const dealTypeIds = [...new Set((contracts || []).map(c => c.deal_type_id).filter(Boolean))];
        const dealTypeNameMap = new Map<string, string>();
        if (dealTypeIds.length > 0) {
          const { data: dealTypes, error: dealTypesError } = await supabase
            .from('label_deal_types')
            .select('id, name')
            .in('id', dealTypeIds);
          if (dealTypesError) throw dealTypesError;
          for (const dt of dealTypes || []) {
            dealTypeNameMap.set(dt.id, dt.name);
          }
        }

        const contractLookup = new Map((contracts || []).map(c => [c.id, c]));

        for (const rel of releasesWithContracts || []) {
          const c = contractLookup.get(rel.label_contract_id);
          if (c) {
            const dealTypeName = dealTypeNameMap.get(c.deal_type_id) || "Standard Deal";
            releaseContractMap.set(rel.id, {
              contractId: c.id,
              labelId: c.label_id,
              labelCutPct: (rel.label_revenue_share_pct ?? c.royalty_label_pct ?? (100 - c.royalty_artist_pct)) / 100,
              advanceAmount: c.advance_amount ?? 0,
              recoupedAmount: c.recouped_amount ?? 0,
              dealTypeName,
              endDate: c.end_date,
            });
          }
        }
        console.log(`Loaded ${releaseContractMap.size} release-contract mappings for streaming splits`);
      }
    }

    // Pre-fetch release hype and today's paid label-marketing power. Marketing
    // remains effective even when ordinary hype has already reached its cap.
    const songIds = (streamingReleases || []).map(r => r.song_id).filter(Boolean);
    const releaseHypeMap = new Map<string, number>();
    const releaseMarketingPowerMap = new Map<string, number>();
    const releasePrReachMap = new Map<string, { power: number; updatedAt: string | null }>();
    const releaseMarketingStrategyMap = new Map<string, { focus: string; regions: string[]; saturation: number }>();
    if (songIds.length > 0) {
      const eligibleReleaseIds = new Set((streamingReleases || []).map(r => r.release_id).filter(Boolean));
      const { data: releaseSongData } = await supabase
        .from("release_songs")
        .select("song_id, release_id, release:releases(id, release_status, hype_score, label_marketing_power, pr_reach_power, pr_reach_updated_at, label_marketing_focus, label_marketing_regions, label_marketing_saturation, manufacturing_complete_at)")
        .in("song_id", songIds);
      
      if (releaseSongData) {
        for (const rs of releaseSongData) {
          const rel = rs.release;
          // Marketing and hype must come from the canonical released edition,
          // not an unrelated future draft containing the same song.
          if (rel && rel.release_status === "released" && eligibleReleaseIds.has(rs.release_id)) {
            const releaseKey = String(rs.release_id);
            const existingHype = releaseHypeMap.get(releaseKey) || 0;
            releaseHypeMap.set(releaseKey, Math.max(existingHype, rel.hype_score || 0));
            const existingPower = releaseMarketingPowerMap.get(releaseKey) || 0;
            releaseMarketingPowerMap.set(releaseKey, Math.max(existingPower, rel.label_marketing_power || 0));
            const existingPr = releasePrReachMap.get(releaseKey);
            const candidatePr = Number(rel.pr_reach_power || 0);
            const effective = (power: number, updatedAt: string | null) => {
              const timestamp = updatedAt ? Date.parse(updatedAt) : NaN;
              const age = Number.isFinite(timestamp) ? Math.max(0, (Date.now() - timestamp) / 86400000) : 0;
              return Math.max(0, power) * Math.pow(0.92, age);
            };
            if (!existingPr || effective(candidatePr, rel.pr_reach_updated_at || null) >
                effective(existingPr.power, existingPr.updatedAt)) {
              releasePrReachMap.set(releaseKey, { power: candidatePr, updatedAt: rel.pr_reach_updated_at || null });
            }
            // Release-specific strategy, never inherited from another edition of the song.
            const rawFocus = String(rel.label_marketing_focus || "balanced").trim().toLowerCase();
            const normalizedFocus = rawFocus === "streaming" ? "playlist" :
              (["balanced", "radio", "playlist", "social", "retail"].includes(rawFocus) ? rawFocus : "balanced");
            releaseMarketingStrategyMap.set(releaseKey, {
              focus: normalizedFocus,
              regions: Array.isArray(rel.label_marketing_regions) ? rel.label_marketing_regions : ["global"],
              saturation: Number(rel.label_marketing_saturation || 0),
            });
          }
        }
      }
    }

    // Pre-fetch band country fans for territory weighting
    const bandIds = [...new Set((streamingReleases || []).map(r => r.band_id || r.songs?.band_id).filter(Boolean))];
    const bandCountryFansMap = new Map<string, Map<string, number>>();
    if (bandIds.length > 0) {
      const { data: bcf } = await supabase
        .from('band_country_fans')
        .select('band_id, country, fame, total_fans')
        .in('band_id', bandIds);
      
      for (const entry of bcf || []) {
        if (!bandCountryFansMap.has(entry.band_id)) {
          bandCountryFansMap.set(entry.band_id, new Map());
        }
        bandCountryFansMap.get(entry.band_id)!.set(entry.country, Math.max(0, Number(entry.total_fans || 0)));
      }
    }

    // Pre-fetch band fame and total fans for fame-based stream scaling
    const bandFameMap = new Map<string, { fame: number; totalFans: number }>();
    if (bandIds.length > 0) {
      const { data: bandData } = await supabase
        .from('bands')
        .select('id, fame, weekly_fans')
        .in('id', bandIds);
      
      for (const b of bandData || []) {
        const countryFans = bandCountryFansMap.get(b.id);
        let totalFans = b.weekly_fans || 0;
        if (countryFans) {
          totalFans = Math.max(totalFans, [...countryFans.values()].reduce((s, f) => s + f, 0));
        }
        bandFameMap.set(b.id, { fame: b.fame || 0, totalFans });
      }
    }

    const analyticsDate = new Date().toISOString().split('T')[0];
    // Geographic demand is a share of existing streams, not an increase in royalties.
    const marketProfiles = new Map<string,{population:number;genres:Map<string,number>}>();
    const normalizeCountry = (v:string) => v.trim().toLowerCase().replace(/^united states( of america)?$/, 'usa');
    const marketNoise = (key:string) => {
      let h=2166136261;
      for(let i=0;i<key.length;i++) h=Math.imul(h ^ key.charCodeAt(i),16777619);
      return (h>>>0)/4294967296;
    };
    for (let offset=0;;offset+=500) {
      const {data,error}=await supabase.from('cities').select('country,population,dominant_genre').order('id').range(offset,offset+499);
      if(error) throw error;
      for(const row of data??[]) {
        if(!row.country) continue;
        const key=normalizeCountry(row.country);
        const profile=marketProfiles.get(key)??{population:0,genres:new Map<string,number>()};
        const n=Math.max(0,Number(row.population)||0);
        profile.population+=n;
        const genre=String(row.dominant_genre??'').trim().toLowerCase();
        if(genre) profile.genres.set(genre,(profile.genres.get(genre)??0)+n);
        marketProfiles.set(key,profile);
      }
      if(!data||data.length<500) break;
    }
    const recentGigByCountry=new Map<string,number>();
    const recentRadioByCountry=new Map<string,number>();
    const recentSince=new Date(Date.parse(analyticsDate)-14*86400000).toISOString();
    if(bandIds.length) {
      for(let offset=0;;offset+=500) {
        const {data,error}=await supabase.from('band_city_fans').select('band_id,country,last_gig_date').in('band_id',bandIds)
          .gte('last_gig_date',recentSince).order('id').range(offset,offset+499);
        if(error) throw error;
        for(const row of data??[]) {
          if(!row.country||!row.last_gig_date) continue;
          const age=Math.max(0,(Date.parse(analyticsDate)-Date.parse(row.last_gig_date))/86400000);
          const key=row.band_id+':'+normalizeCountry(row.country);
          recentGigByCountry.set(key,Math.max(recentGigByCountry.get(key)??0,Math.max(0,1-age/14)));
        }
        if(!data||data.length<500) break;
      }
    }
    const songIds=[...new Set(streamingReleases.map(r=>r.song_id))];
    if(songIds.length) {
      for(let offset=0;;offset+=500) {
        const {data,error}=await supabase.from('radio_plays').select('song_id,listeners,radio_stations(country)').in('song_id',songIds)
          .gte('played_at',recentSince).order('id').range(offset,offset+499);
        if(error) throw error;
        for(const row of data??[]) {
          const station=Array.isArray(row.radio_stations)?row.radio_stations[0]:row.radio_stations;
          if(!station?.country) continue;
          const key=row.song_id+':'+normalizeCountry(station.country);
          recentRadioByCountry.set(key,(recentRadioByCountry.get(key)??0)+Math.max(0,Number(row.listeners)||0));
        }
        if(!data||data.length<500) break;
      }
    }


    // === GENRE TREND & SEASONAL MODIFIERS (v1.0.932) ===
    const GAME_EPOCH_MS = new Date("2026-01-01T00:00:00Z").getTime();
    const gameDaysElapsed = Math.max(0, Math.floor((Date.now() - GAME_EPOCH_MS) / 86_400_000) * 3);
    function genreHash(s: string): number {
      let h = 0;
      for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
      return Math.abs(h);
    }
    function getGenreTrendScore(genre: string): number {
      const seed = genreHash(genre);
      const period = 60 + (seed % 60);
      const phase = (seed % 360) * (Math.PI / 180);
      const wave = Math.sin((2 * Math.PI * gameDaysElapsed) / period + phase);
      const drift = Math.sin((2 * Math.PI * gameDaysElapsed) / 300 + phase * 0.5) * 0.1;
      return Math.max(0.5, Math.min(1.5, 1.0 + wave * 0.35 + drift));
    }

    const monthIndex = Math.floor((gameDaysElapsed % 360) / 30);
    const season = monthIndex >= 2 && monthIndex <= 4 ? 'spring'
      : monthIndex >= 5 && monthIndex <= 7 ? 'summer'
      : monthIndex >= 8 && monthIndex <= 10 ? 'autumn' : 'winter';
    const SEASONAL_STREAM_MOD: Record<string, number> = { spring: 1.05, summer: 0.9, autumn: 1.1, winter: 1.25 };
    const seasonalStreamMod = SEASONAL_STREAM_MOD[season] || 1.0;

    const bandGenreMap = new Map<string, string>();
    const bandSentimentMap = new Map<string, number>();
    const bandReputationMap = new Map<string, number>();
    if (bandIds.length > 0) {
      const { data: bandExtras } = await supabase
        .from('bands')
        .select('id, genre, fan_sentiment_score, reputation_score')
        .in('id', bandIds);
      for (const b of bandExtras || []) {
        if (b.genre) bandGenreMap.set(b.id, b.genre);
        bandSentimentMap.set(b.id, b.fan_sentiment_score ?? 0);
        bandReputationMap.set(b.id, b.reputation_score ?? 0);
      }
    }

    console.log(`Genre trend & seasonal modifiers active: season=${season} (${seasonalStreamMod}x), gameDay=${gameDaysElapsed}`);

    // Rotate the starting release across days so timeouts do not permanently
    // starve rows near the end of a large catalogue.
    const rotation = streamingReleases.length ? (Math.floor(Date.now() / 86_400_000) % streamingReleases.length) : 0;
    const rotatedReleases = [...streamingReleases.slice(rotation), ...streamingReleases.slice(0, rotation)];
    for (const release of rotatedReleases) {
      if (Date.now() - startedAt > WALL_CLOCK_LIMIT_MS) {
        console.warn(`[update-daily-streams] Approaching timeout after ${streamUpdates} stream updates. Finishing early.`);
        break;
      }
      try {
        const bandId = release.band_id || release.songs?.band_id;
        const bandStats = bandId ? bandFameMap.get(bandId) : undefined;
        const bandFame = bandStats?.fame || 0;
        const bandTotalFans = bandStats?.totalFans || 0;

        const bandGenre = bandId ? (bandGenreMap.get(bandId) || '') : '';
        const genreTrendMult = bandGenre ? getGenreTrendScore(bandGenre) : 1.0;
        const sentimentScore = bandId ? (bandSentimentMap.get(bandId) ?? 0) : 0;
        const sentimentT = (Math.max(-100, Math.min(100, sentimentScore)) + 100) / 200;
        const streamLoyaltyMod = parseFloat((0.7 + sentimentT * 0.6).toFixed(2));
        const repScore = bandId ? (bandReputationMap.get(bandId) ?? 0) : 0;
        const repT = (Math.max(-100, Math.min(100, repScore)) + 100) / 200;
        const streamRepMod = parseFloat((0.9 + repT * 0.2).toFixed(2));

        const fameScale = 1 + Math.min(Math.log10(Math.max(bandFame, 1)) * 3, 25);
        const fanBoost = 1 + Math.min(Math.log10(Math.max(bandTotalFans, 1)) * 2, 15);
        const combinedFameMultiplier = Math.sqrt(fameScale * fanBoost);
        const baseStreams = Math.floor((Math.random() * 200 + 50) * combinedFameMultiplier);
        const releaseDate = release.release_date ? new Date(release.release_date) : release.created_at ? new Date(release.created_at) : new Date();
        const daysSinceRelease = (Date.now() - releaseDate.getTime()) / (1000 * 60 * 60 * 24);
        const ageDecay = daysSinceRelease <= 7 ? 1.5
          : daysSinceRelease <= 30 ? 1.0
          : daysSinceRelease <= 60 ? 0.7
          : daysSinceRelease <= 90 ? 0.5
          : daysSinceRelease <= 180 ? 0.35
          : 0.2;
        
        const songHype = releaseHypeMap.get(String(release.release_id)) || 0;
        const streamHypeMultiplier = Math.min(3, 1 + (songHype / 500));

        // Marketing buys reach; quality determines how strongly listeners convert and
        // whether a song can break out organically. Support both the current 0-100
        // quality scale and the expanded 0-1000 scale used by newer songwriting data.
        const rawQuality = Number(release.songs?.quality_score ?? 50);
        const quality100 = Math.max(0, Math.min(100, rawQuality > 100 ? rawQuality / 10 : rawQuality));
        const qualityDiscoveryMultiplier = 0.7 + (quality100 / 100) * 0.9; // 0.7x-1.6x
        const breakoutT = Math.max(0, (quality100 - 75) / 25);
        const organicBreakoutMultiplier = 1 + Math.pow(breakoutT, 2) * 1.5; // exceptional songs can reach 2.5x beyond discovery

        const labelMarketingPower = Math.max(0, Math.min(100, releaseMarketingPowerMap.get(String(release.release_id)) || 0));
        const paidLabelMarketingMultiplier = 1 + Math.pow(labelMarketingPower / 100, 1.2) * 2.5; // 0-100 power => 1.0x-3.5x
        const prReach = releasePrReachMap.get(String(release.release_id));
        const storedPrReach = Math.max(0, Math.min(100, Number(prReach?.power || 0)));
        const prUpdatedAt = prReach?.updatedAt ? new Date(prReach.updatedAt).getTime() : Date.now();
        const prAgeDays = Math.max(0, (Date.now() - prUpdatedAt) / 86_400_000);
        const effectivePrReach = storedPrReach * Math.pow(0.92, prAgeDays);
        const publicRelationsMultiplier = 1 + (effectivePrReach / 100) * 1.25; // up to 2.25x earned/owned reach
        const marketingStrategy = releaseMarketingStrategyMap.get(String(release.release_id)) || { focus: "balanced", regions: ["global"], saturation: 0 };
        const saturation = Math.max(0, Math.min(100, marketingStrategy.saturation));
        const saturationEfficiency = 1 - (saturation / 100) * 0.35;
        const focusStreamMultiplier = marketingStrategy.focus === "playlist" ? 1.35
          : marketingStrategy.focus === "social" ? 1.20
          : marketingStrategy.focus === "radio" ? 1.15
          : marketingStrategy.focus === "retail" ? 0.90
          : 1.0;

        const releaseTerritories = allTerritories.filter(t => t.release_id === release.release_id);
        const hasTerritories = releaseTerritories.length > 0;
        const bandFans = bandId ? bandCountryFansMap.get(bandId) : undefined;
        const territoryBonus = hasTerritories ? Math.sqrt(releaseTerritories.length) : 1;

        const dailyStreamsRaw = Math.floor(baseStreams * marketMultiplier * streamHypeMultiplier * paidLabelMarketingMultiplier * saturationEfficiency * focusStreamMultiplier * publicRelationsMultiplier * qualityDiscoveryMultiplier * organicBreakoutMultiplier * ageDecay * territoryBonus * genreTrendMult * seasonalStreamMod * streamLoyaltyMod * streamRepMod);
        const dailyStreams = Math.min(5_000_000, dailyStreamsRaw);
        const dailyRevenueDollars = Math.round(dailyStreams * 0.004);

        // Largest-remainder allocation guarantees that regional analytics reconcile
        // exactly to the release-wide streams and revenue, including very small totals.
        const allocateUnits = (total: number, weights: number[]): number[] => {
          if (!weights.length) return [];
          const normalized = weights.map(w => Number.isFinite(w) ? Math.max(0, w) : 0);
          const sum = normalized.reduce((a, b) => a + b, 0);
          const safeWeights = sum > 0 ? normalized : weights.map(() => 1);
          const safeSum = safeWeights.reduce((a, b) => a + b, 0);
          const exact = safeWeights.map(w => (w / safeSum) * total);
          const counts = exact.map(Math.floor);
          let remainder = total - counts.reduce((a, b) => a + b, 0);
          const order = exact.map((n, i) => ({ i, fractional: n - Math.floor(n) }))
            .sort((a, b) => b.fractional - a.fractional || a.i - b.i);
          for (const row of order) { if (remainder-- <= 0) break; counts[row.i]++; }
          return counts;
        };
        const weightedRegions: Array<{ region: string; weight: number }> = [];
        if (hasTerritories) {
          const preferredRegions = new Set(marketingStrategy.regions.map(region => String(region).trim().toLowerCase()));
          const hasRegionalFocus = preferredRegions.size > 0 && !preferredRegions.has('global');
          const weightedCountries = releaseTerritories.map(t => {
            const key=normalizeCountry(t.country);
            const market=marketProfiles.get(key);
            const fanCount=Math.max(0,bandFans?.get(t.country)??0);
            const localFans=Math.sqrt(fanCount);
            const population=Math.max(0.2,Math.min(2.5,Math.sqrt((market?.population??5000000)/5000000)));
            const genre=bandGenre.trim().toLowerCase();
            const fit=market&&genre?[...market.genres].reduce((n,[g,v])=>n+(g===genre||g.includes(genre)||genre.includes(g)?v:0),0)/Math.max(1,market.population):0;
            const gig=recentGigByCountry.get(bandId+':'+key)??0;
            const radio=recentRadioByCountry.get(release.song_id+':'+key)??0;
            const week=Math.floor(Date.parse(analyticsDate)/604800000);
            const momentum=marketNoise(release.song_id+':'+key+':'+week);
            const discovery=(0.8+0.4*momentum)*(momentum>0.97?1.5:1);
            const marketing=hasRegionalFocus&&preferredRegions.has(String(t.country).toLowerCase())?1.6:1;
            const weight=(5+localFans)*population*(0.85+0.5*Math.min(1,fit))*(1+0.35*gig)*(1+Math.min(0.5,Math.log1p(radio)/25))*discovery*marketing;
            return {country:t.country,weight};
          });
          weightedRegions.push(...weightedCountries.map(wc => ({ region: wc.country, weight: wc.weight })));
        } else {
          const REGIONS = ['North America', 'Europe', 'Asia Pacific', 'Latin America', 'UK & Ireland', 'Scandinavia', 'Australia & NZ'];
          const REGION_WEIGHTS = [0.30, 0.25, 0.20, 0.10, 0.08, 0.04, 0.03];
          for (let i = 0; i < REGIONS.length; i++) weightedRegions.push({ region: REGIONS[i], weight: REGION_WEIGHTS[i] });
        }
        const allocatedStreams = allocateUnits(dailyStreams, weightedRegions.map(r => r.weight));
        const allocatedRevenue = allocateUnits(dailyRevenueDollars, allocatedStreams);
        const regionBreakdown = weightedRegions.map((r, i) => ({ region: r.region, streams: allocatedStreams[i], revenue: allocatedRevenue[i] }));
        if (regionBreakdown.reduce((n, r) => n + r.streams, 0) !== dailyStreams ||
            regionBreakdown.reduce((n, r) => n + r.revenue, 0) !== dailyRevenueDollars) {
          throw new Error('Streaming region allocations do not reconcile to the release total');
        }

        for (const rb of regionBreakdown) {
          const listenerRatio = 0.4 + Math.random() * 0.4;
          const uniqueListeners = rb.streams > 0 ? Math.max(1, Math.floor(rb.streams * listenerRatio)) : 0;
          const skipRate = Number((10 + Math.random() * 25).toFixed(1));
          const completionRate = Number((55 + Math.random() * 35).toFixed(1));
          const ageRoll = Math.random();
          let cumWeight = 0;
          let ageGroup = AGE_GROUPS[1];
          for (const aw of AGE_WEIGHTS) {
            cumWeight += aw.weight;
            if (ageRoll <= cumWeight) {
              ageGroup = aw.group;
              break;
            }
          }

          analyticsRows.push({
            song_release_id: release.id,
            analytics_date: analyticsDate,
            daily_streams: rb.streams,
            daily_revenue: rb.revenue,
            platform_id: release.platform_id,
            unique_listeners: uniqueListeners,
            skip_rate: skipRate,
            completion_rate: completionRate,
            listener_age_group: ageGroup,
            listener_region: rb.region,
          });
        }

        const contractInfo = release.release_id ? releaseContractMap.get(release.release_id) : null;
        const isDealExcluded = contractInfo && (
          (contractInfo.dealTypeName === "Licensing Deal" && new Date(contractInfo.endDate) < new Date())
        );

        if (contractInfo && !isDealExcluded && bandId && dailyRevenueDollars > 0) {
          // Distribution deals earn the same capped platform margin as physical sales.
          const effectiveLabelCut = contractInfo.dealTypeName === "Distribution Deal"
            ? Math.min(contractInfo.labelCutPct, 0.20)
            : contractInfo.labelCutPct;
          const labelShareDollars = Math.round(dailyRevenueDollars * effectiveLabelCut);
          const bandShareDollars = dailyRevenueDollars - labelShareDollars;
          const priorRecouped = contractRecoupedToday.get(contractInfo.contractId) ?? contractInfo.recoupedAmount;
          const advanceRemaining = Math.max(0, contractInfo.advanceAmount - priorRecouped);
          const recoupmentFromThis = Math.min(labelShareDollars, advanceRemaining);
          contractRecoupedToday.set(contractInfo.contractId, priorRecouped + recoupmentFromThis);
          const labelKey = `${contractInfo.labelId}:${contractInfo.contractId}`;
          const existing = labelRevenueAccumulator.get(labelKey) || { labelRevenue: 0, recoupmentApplied: 0, contractId: contractInfo.contractId };
          existing.labelRevenue += labelShareDollars;
          existing.recoupmentApplied += recoupmentFromThis;
          labelRevenueAccumulator.set(labelKey, existing);

          if (bandShareDollars > 0) {
            earningsRows.push({
              band_id: bandId,
              amount: bandShareDollars,
              source: 'streaming',
              description: `Daily streaming revenue (after ${Math.round(effectiveLabelCut * 100)}% label share)`,
              metadata: { 
                song_release_id: release.id, 
                streams: dailyStreams,
                platform_id: release.platform_id,
                label_share: labelShareDollars,
                label_marketing_power: labelMarketingPower,
              },
            });
            bandStreamingRevenueAccumulator.set(bandId, (bandStreamingRevenueAccumulator.get(bandId) || 0) + bandShareDollars);
          }
        } else if (bandId && dailyRevenueDollars > 0) {
          earningsRows.push({
            band_id: bandId,
            amount: dailyRevenueDollars,
            source: 'streaming',
            description: `Daily streaming revenue`,
            metadata: { 
              song_release_id: release.id, 
              streams: dailyStreams,
              platform_id: release.platform_id,
              label_marketing_power: labelMarketingPower,
            },
          });
          bandStreamingRevenueAccumulator.set(bandId, (bandStreamingRevenueAccumulator.get(bandId) || 0) + dailyRevenueDollars);
        }

        streamUpdates++;
      } catch (streamError) {
        errorCount += 1;
        if (errorSamples.length < 5) {
          errorSamples.push(`Release ${release.id}: ${(streamError as Error)?.message || String(streamError)}`);
        }
        console.error(`Error processing streaming release ${release.id}:`, streamError);
      }
    }

    if (errorCount !== 0 || streamUpdates !== 1 || !claimedReleaseId || !claimedDay) {
      throw new Error(`Stream calculation failed for release ${claimedReleaseId}: ${errorSamples.join("; ") || "no release computed"}`);
    }
    // All streamed units, regional analytics, band earnings and label credits
    // settle inside one PostgreSQL transaction keyed by (day, song_release_id).
    const labelEntry = [...labelRevenueAccumulator.entries()][0];
    const [labelId] = labelEntry?.[0]?.split(":") ?? [];
    const labelInfo = labelEntry?.[1];
    const labelAmount = Math.round(labelInfo?.labelRevenue ?? 0);
    const { data: settled, error: settleError } = await supabase.rpc(
      "settle_streaming_release_day", {
        p_day: claimedDay,
        p_song_release_id: claimedReleaseId,
        p_streams: analyticsRows.reduce((n, row) => n + Number(row.daily_streams ?? 0), 0),
        p_revenue: analyticsRows.reduce((n, row) => n + Number(row.daily_revenue ?? 0), 0),
        p_analytics: analyticsRows,
        p_earnings: earningsRows,
        p_label_id: labelId ?? null,
        p_contract_id: labelInfo?.contractId ?? null,
        p_label_amount: labelAmount,
        p_recoup_amount: Math.round(labelInfo?.recoupmentApplied ?? 0),
      },
    );
    if (settleError) throw settleError;
    if (settled !== true) throw new Error("Streaming release already settled: refusing duplicate payout");
    const labelsCredited = labelAmount > 0 ? 1 : 0;

    // === DAILY STREAMING REVENUE → MORALE (v1.0.978) ===
    for (const [bandId, totalRevenue] of bandStreamingRevenueAccumulator.entries()) {
      if (totalRevenue <= 0) continue;
      try {
        const { data: bd } = await supabase.from('bands').select('morale').eq('id', bandId).single();
        if (bd) {
          const curM = bd.morale ?? 50;
          const moraleBoost = totalRevenue >= 500 ? 4 : totalRevenue >= 100 ? 3 : totalRevenue >= 20 ? 2 : 1;
          const newMorale = Math.min(100, curM + moraleBoost);
          await supabase.from('bands').update({ morale: newMorale }).eq('id', bandId);
          console.log(`Streaming revenue morale: band ${bandId} earned $${totalRevenue} → morale +${moraleBoost}`);
          try {
            await supabase.from('band_health_events').insert({
              band_id: bandId,
              event_type: 'morale',
              delta: moraleBoost,
              new_value: newMorale,
              source: 'streaming_revenue',
              description: `Daily streaming revenue: $${Math.round(totalRevenue)}`,
            });
          } catch (_logErr) { /* non-critical */ }
        }
      } catch (_e) { /* non-critical */ }
    }

    // Daily physical and digital sales are exclusively handled by generate-daily-sales.

    // Label settlement is already included in the atomic database receipt.

    const totalProcessed = streamUpdates + salesUpdates;
    const isEffectivelyFailed = totalProcessed > 0 && errorCount > totalProcessed * 0.5;
    
    console.log(`Updated ${streamUpdates} streaming releases and generated ${salesUpdates} sales (${errorCount} errors)`);

    if (isEffectivelyFailed) {
      await failJobRun({ jobName: 'update-daily-streams', runId,
        supabaseClient: supabase, durationMs: Date.now() - startedAt,
        error: new Error(`Streaming worker failed more than half of its operations (${errorCount} failures)`),
        resultSummary: { streamUpdates, salesUpdates, errorCount, errorSamples, labelsCredited } });
      const { error: failedClaimError } = await supabase.rpc("fail_streaming_release_day", {
        p_day: claimedDay, p_song_release_id: claimedReleaseId,
        p_error: `Streaming worker had ${errorCount} failed operations`,
      });
      if (failedClaimError) throw failedClaimError;
      return new Response(JSON.stringify({ success: false, streamUpdates, salesUpdates,
        errors: errorCount, errorSamples, labelsCredited }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    await completeJobRun({
      jobName: 'update-daily-streams',
      runId,
      supabaseClient: supabase,
      durationMs: Date.now() - startedAt,
      processedCount: totalProcessed,
      errorCount,
      resultSummary: {
        streamUpdates,
        salesUpdates,
        errorCount,
        errorSamples,
        effectivelyFailed: isEffectivelyFailed,
        labelsCredited,
      },
    });

    // The atomic settlement function has already finalized this release claim.
    return new Response(
      JSON.stringify({
        success: !isEffectivelyFailed,
        streamUpdates,
        salesUpdates,
        errors: errorCount,
        errorSamples,
        labelsCredited,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    if (claimedDay && claimedReleaseId) {
      const { error: failClaimError } = await supabase.rpc("fail_streaming_release_day", {
        p_day: claimedDay, p_song_release_id: claimedReleaseId,
        p_error: getErrorMessage(error),
      });
      if (failClaimError) console.error("Could not finalize failed streaming release", failClaimError);
    }
    await failJobRun({
      jobName: 'update-daily-streams',
      runId,
      supabaseClient: supabase,
      durationMs: Date.now() - startedAt,
      error,
      resultSummary: {
        streamUpdates,
        salesUpdates,
        errorCount,
        errorSamples,
      },
    });

    console.error('Error updating daily streams:', error);
    return new Response(
      JSON.stringify({ error: getErrorMessage(error) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
