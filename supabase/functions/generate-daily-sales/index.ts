import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  completeJobRun,
  failJobRun,
  getErrorMessage,
  safeJson,
  startJobRun,
} from "../_shared/job-logger.ts";
import { calculateSaleDeductions, distributionRate as resolveDistributionRate } from "../_shared/release-finance.ts";
import {
  allocateReleaseDailyDemand,
  calculateDailyReleaseAudienceBudget,
  planPhysicalInventoryClaim,
} from "../_shared/release-sales-demand.ts";

// Helper: get sales tax rate for a city
async function getCitySalesTaxRate(cityId: string | null, client?: ReturnType<typeof createClient>): Promise<number> {
  if (!cityId || !client) return 0.10;
  try {
    const { data } = await client
      .from("cities")
      .select("sales_tax_rate")
      .eq("id", cityId)
      .single();
    return data?.sales_tax_rate != null ? data.sales_tax_rate / 100 : 0.10;
  } catch {
    return 0.10;
  }
}

// Helper: get distribution rate by format type
function getDistributionRate(formatType: string): number {
  switch (formatType) {
    case "digital": return 0.30;
    case "cd": return 0.20;
    case "vinyl": return 0.15;
    case "cassette": return 0.15;
    default: return 0.20;
  }
}

// Helper: calculate regional sales multiplier based on country fame
function calculateRegionalSalesMultiplier(
  countryFame: number,
  hasPerformed: boolean,
  globalFame: number
): number {
  let baseMultiplier = 0.1 + (Math.min(countryFame, 1000) / 1000) * 0.9;
  if (!hasPerformed && countryFame <= 100) {
    baseMultiplier = Math.min(baseMultiplier, 0.3);
  }
  const globalFloor = 0.05 + (Math.min(globalFame, 10000) / 10000) * 0.2;
  return Math.max(baseMultiplier, globalFloor);
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-triggered-by",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseClient = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
  );

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Reject untrusted callers BEFORE job logging, body parsing or world-state IO.
  const { data: authenticated, error: authError } = await supabaseClient.rpc(
    "verify_internal_cron_secret", { p_secret: req.headers.get("x-cron-secret") },
  );
  if (authError || authenticated !== true) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const payload = await safeJson<{ triggeredBy?: string; requestId?: string | null }>(req);
  const triggeredBy = payload?.triggeredBy ?? req.headers.get("x-triggered-by") ?? undefined;

  let runId: string | null = null;
  const startedAt = Date.now();
  let totalSales = 0;
  let releasesProcessed = 0;
  let errorCount = 0;
  let labelsMarketingProcessed = 0;
  const saleDate = new Date().toISOString().slice(0, 10);
  let claimedReleaseId: string | null = null;

  // Accumulate per-band revenue to credit once at the end
  const bandRevenueAccumulator = new Map<string, { netRevenue: number; grossRevenue: number; units: number; taxRate: number; formats: string[] }>();

  // Accumulate per-label revenue for label splits
  const labelRevenueAccumulator = new Map<string, { labelRevenue: number; recoupmentApplied: number; contractId: string }>();

  try {
    // A durable one-release-per-UTC-day claim bounds each invocation's work
    // and prevents duplicates across retries and parallel cron triggers.
    const { data: nextReleaseId, error: claimError } = await supabaseClient.rpc(
      "claim_next_daily_release_sale", { p_sale_date: saleDate },
    );
    if (claimError) throw claimError;
    if (!nextReleaseId) {
      return new Response(JSON.stringify({ success: true, skipped: true, reason: "no_unprocessed_releases" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    claimedReleaseId = nextReleaseId;

    runId = await startJobRun({
      jobName: "generate-daily-sales",
      functionName: "generate-daily-sales",
      supabaseClient,
      triggeredBy,
      requestPayload: payload ?? null,
      requestId: payload?.requestId ?? null,
    });

    // Fetch sales config from database
    const { data: salesConfigData } = await supabaseClient
      .from("game_balance_config")
      .select("key, value")
      .eq("category", "sales");
    
    const salesConfig: Record<string, number> = {};
    (salesConfigData || []).forEach((item) => {
      salesConfig[item.key] = item.value as number;
    });
    
    // Config values with defaults
    const digitalMin = salesConfig.digital_base_sales_min ?? 5;
    const digitalMax = salesConfig.digital_base_sales_max ?? 25;
    const cdMin = salesConfig.cd_base_sales_min ?? 2;
    const cdMax = salesConfig.cd_base_sales_max ?? 10;
    const vinylMin = salesConfig.vinyl_base_sales_min ?? 1;
    const vinylMax = salesConfig.vinyl_base_sales_max ?? 6;
    const cassetteMin = salesConfig.cassette_base_sales_min ?? 1;
    const cassetteMax = salesConfig.cassette_base_sales_max ?? 4;
    const fameDivisor = salesConfig.fame_multiplier_divisor ?? 10000;
    const regionalFameWeight = salesConfig.regional_fame_weight ?? 1.0;
    const marketScarcityMinBands = salesConfig.market_scarcity_min_bands ?? 20;
    const marketScarcityMaxMultiplier = salesConfig.market_scarcity_max_multiplier ?? 5;
    const performedCountryBonus = salesConfig.performed_country_bonus ?? 1.2;
    
    // Distribution & tax config
    const digitalDistributionRate = (salesConfig.digital_distribution_rate ?? 30) / 100;
    const cdDistributionRate = (salesConfig.cd_distribution_rate ?? 20) / 100;
    const vinylDistributionRate = (salesConfig.vinyl_distribution_rate ?? 15) / 100;
    const cassetteDistributionRate = (salesConfig.cassette_distribution_rate ?? 15) / 100;
    const defaultSalesTaxRate = (salesConfig.default_sales_tax_rate ?? 10) / 100;
    
    console.log(`Sales config loaded: digital=${digitalMin}-${digitalMax}, fame divisor=${fameDivisor}`);
    console.log(`Distribution rates: digital=${digitalDistributionRate*100}%, cd=${cdDistributionRate*100}%, vinyl=${vinylDistributionRate*100}%`);
    console.log(`Default tax rate: ${defaultSalesTaxRate*100}%`);

    // ── Christmas Sales Boost (fixed epoch: Jan 1, 2026) ──
    const GAME_EPOCH = new Date("2026-01-01T00:00:00Z");
    const msFromEpoch = Date.now() - GAME_EPOCH.getTime();
    const realDaysFromEpoch = Math.max(0, Math.floor(msFromEpoch / (1000 * 60 * 60 * 24)));
    const daysPerGameMonth = 10;
    const gameDaysElapsed = Math.floor((realDaysFromEpoch / daysPerGameMonth) * 30);
    const remainingGameDays = gameDaysElapsed % 360;
    const currentGameMonth = Math.floor(remainingGameDays / 30) + 1;
    const currentGameDay = (remainingGameDays % 30) + 1;
    const currentGameYear = Math.floor(gameDaysElapsed / 360) + 1;

    let christmasMultiplier = 1.0;
    const christmasBoostBase = salesConfig.christmas_sales_boost ?? 1.5;
    if (currentGameMonth === 12) {
      if (currentGameDay === 25) {
        christmasMultiplier = christmasBoostBase + 1.0;
      } else if (currentGameDay >= 20) {
        christmasMultiplier = christmasBoostBase + 0.5;
      } else {
        christmasMultiplier = christmasBoostBase;
      }
    }
    console.log(`Game date: Month ${currentGameMonth}, Day ${currentGameDay}, Year ${currentGameYear} | Christmas multiplier: ${christmasMultiplier}x`);

    // Charge label staff payroll once per real day before commercial settlement.
    try {
      const { data: payrollSummary, error: payrollError } = await supabaseClient.rpc("process_label_daily_finance");
      if (payrollError) throw payrollError;
      console.log("Label daily finance applied:", payrollSummary);
    } catch (payrollError) {
      console.error("Error processing label daily finance:", payrollError);
      errorCount++;
    }

    // Apply label marketing before this run calculates sales so the label's spend
    // has a visible same-day effect. The DB function also charges the label and
    // applies funded per-release campaigns using the marketing department level.
    try {
      const { data: marketingSummary, error: marketingError } = await supabaseClient.rpc("process_label_marketing_daily");
      if (marketingError) throw marketingError;
      labelsMarketingProcessed = Number((marketingSummary as { labels_processed?: number } | null)?.labels_processed ?? 0);
      console.log("Label marketing applied before sales:", marketingSummary);
    } catch (marketingError) {
      console.error("Error processing label marketing before sales:", marketingError);
      errorCount++;
    }

    // Shape of the selected sales release and its joined rows. This keeps the
    // daily settlement path typed without changing the underlying query.
    type SalesBand = {
      id: string; fame: number | null; popularity: number | null;
      total_fans: number | null; chemistry_level: number | null;
      home_city_id: string | null; primary_genre: string | null; genre: string | null;
    };
    type SalesRelease = {
      id: string; band_id: string | null; user_id: string | null;
      created_at: string | null; release_type: string | null;
      hype_score: number | null; label_marketing_power: number | null;
      pr_reach_power: number | null; pr_reach_updated_at: string | null;
      label_marketing_focus: string | null; label_marketing_regions: string[] | null;
      label_marketing_saturation: number | null; manufacturing_complete_at: string | null;
      home_country: string | null; label_contract_id: string | null;
      label_revenue_share_pct: number | null; revenue_share_enabled: boolean | null;
      revenue_share_percentage: number | null; bands: SalesBand | SalesBand[] | null;
      release_formats: Array<{
        id: string; format_type: string; retail_price: number | null;
        quantity: number | null; stockout_demand: number | null;
        distribution_fee_percentage: number | null;
      }> | null;
      release_songs: Array<{
        song_id: string | null;
        song: { id: string; quality_score: number | null } | null;
      }> | null;
    };
    const releases: SalesRelease[] = [];
    for (let offset = 0; ; offset += 500) {
    const { data: page, error: releasesError } = await supabaseClient
      .from("releases")
      .select(`
        id,
        band_id,
        user_id,
        created_at,
        release_type,
        hype_score,
        label_marketing_power,
        pr_reach_power,
        pr_reach_updated_at,
        label_marketing_focus,
        label_marketing_regions,
        label_marketing_saturation,
        manufacturing_complete_at,
        home_country,
        label_contract_id,
        label_revenue_share_pct,
        revenue_share_enabled,
        revenue_share_percentage,
        bands(id, fame, popularity, total_fans, chemistry_level, home_city_id, primary_genre, genre),
        release_formats(id, format_type, retail_price, quantity, stockout_demand, distribution_fee_percentage),
        release_songs!release_songs_release_id_fkey(song_id, song:songs(id, quality_score))
      `)
      .eq("release_status", "released")
      .eq("id", claimedReleaseId)
      .order("id", { ascending: true })
      .range(offset, offset + 499);
    if (releasesError) throw releasesError;
    releases.push(...((page ?? []) as SalesRelease[]));
    if (!page || page.length < 500) break;
    }

    const userIds = Array.from(
      new Set((releases || []).map((release) => release.user_id).filter(Boolean))
    );

    let profilesMap = new Map<string, { fame?: number; popularity?: number }>();

    if (userIds.length > 0) {
      const { data: profiles, error: profilesError } = await supabaseClient
        .from("profiles")
        .select("id, fame, popularity")
        .in("id", userIds);

      if (profilesError) throw profilesError;

      profilesMap = new Map(
        (profiles || []).map((profile) => [profile.id as string, profile])
      );
    }

    // Get active band count for market scaling
    const { count: activeBandCount } = await supabaseClient
      .from("bands")
      .select("*", { count: "exact", head: true })
      .eq("status", "active");
    
    const marketMultiplier = Math.max(1, Math.min(marketScarcityMaxMultiplier, 100 / Math.max(activeBandCount || 100, marketScarcityMinBands)));
    console.log(`Market multiplier: ${marketMultiplier.toFixed(2)} (${activeBandCount} active bands)`);

    // Pre-fetch all release territories
    const releaseIds = (releases || []).map(r => r.id);
    let allTerritories: Array<{ release_id: string; country: string; distance_tier: string | null; cost_multiplier: number | null; is_active: boolean }> = [];
    if (releaseIds.length > 0) {
      const { data: territories } = await supabaseClient
        .from("release_territories")
        .select("release_id, country, distance_tier, cost_multiplier, is_active")
        .in("release_id", releaseIds)
        .eq("is_active", true);
      allTerritories = territories || [];
    }

    // Pre-fetch all active label contracts for revenue splitting
    const contractIds = [...new Set((releases || []).map(r => r.label_contract_id).filter(Boolean))];
    const contractMap = new Map<string, { id: string; label_id: string; advance_amount: number; recouped_amount: number; royalty_artist_pct: number; royalty_label_pct: number; marketing_support: number; deal_type_name: string; end_date: string }>();
    
    if (contractIds.length > 0) {
      const { data: contracts } = await supabaseClient
        .from("artist_label_contracts")
        .select("id, label_id, advance_amount, recouped_amount, royalty_artist_pct, royalty_label_pct, marketing_support, status, deal_type_id, end_date")
        .in("id", contractIds)
        .eq("status", "active");
      
      // Pre-fetch deal type names
      const dealTypeIds = [...new Set((contracts || []).map(c => c.deal_type_id).filter(Boolean))];
      const dealTypeNameMap = new Map<string, string>();
      if (dealTypeIds.length > 0) {
        const { data: dealTypes } = await supabaseClient
          .from("label_deal_types")
          .select("id, name")
          .in("id", dealTypeIds);
        for (const dt of dealTypes || []) {
          dealTypeNameMap.set(dt.id, dt.name);
        }
      }
      
      for (const c of contracts || []) {
        const dealTypeName = dealTypeNameMap.get(c.deal_type_id) || "Standard Deal";
        contractMap.set(c.id, {
          id: c.id,
          label_id: c.label_id,
          advance_amount: c.advance_amount ?? 0,
          recouped_amount: c.recouped_amount ?? 0,
          royalty_artist_pct: c.royalty_artist_pct,
          royalty_label_pct: c.royalty_label_pct ?? (100 - c.royalty_artist_pct),
          marketing_support: c.marketing_support ?? 0,
          deal_type_name: dealTypeName,
          end_date: c.end_date,
        });
      }
      console.log(`Loaded ${contractMap.size} active label contracts for revenue splitting`);
    }

    // Region adjacency for spillover
    const regionAdjacency: Record<string, string[]> = {
      "Europe": ["Middle East", "Africa"],
      "Middle East": ["Europe", "Asia", "Africa"],
      "Africa": ["Europe", "Middle East"],
      "North America": ["Central America", "Caribbean", "South America"],
      "Central America": ["North America", "South America", "Caribbean"],
      "Caribbean": ["North America", "Central America", "South America"],
      "South America": ["North America", "Central America", "Caribbean"],
      "Asia": ["Oceania", "Middle East", "South East Asia"],
      "South East Asia": ["Asia", "Oceania"],
      "Oceania": ["Asia", "South East Asia"],
    };

    // === PRE-FETCH BAND SENTIMENT FOR SALES MODIFIER (v1.0.986) ===
    const saleBandIds = [...new Set((releases || []).map(r => r.band_id).filter(Boolean))];
    const bandSentimentSalesMap = new Map<string, number>();
    if (saleBandIds.length > 0) {
      const { data: bandSentData } = await supabaseClient
        .from('bands')
        .select('id, fan_sentiment_score')
        .in('id', saleBandIds);
      for (const b of bandSentData || []) {
        bandSentimentSalesMap.set(b.id, b.fan_sentiment_score ?? 0);
      }
    }

    // Pre-fetch data previously queried once per release.
    const cityIds = [...new Set((releases || []).map((r) => (Array.isArray(r.bands) ? r.bands[0] : r.bands)?.home_city_id).filter(Boolean))];
    const cityTaxMap = new Map<string, number>();
    if (cityIds.length > 0) {
      const { data: cities } = await supabaseClient.from("cities").select("id, sales_tax_rate").in("id", cityIds);
      for (const city of cities || []) cityTaxMap.set(city.id, city.sales_tax_rate != null ? city.sales_tax_rate / 100 : defaultSalesTaxRate);
    }

    const countryFansByBand = new Map<string, Array<{ band_id: string; country: string; fame: number; has_performed: boolean; total_fans: number }>>();
    if (saleBandIds.length > 0) {
      const { data: countryFans } = await supabaseClient
        .from("band_country_fans")
        .select("band_id, country, fame, has_performed, total_fans")
        .in("band_id", saleBandIds);
      for (const fan of countryFans || []) {
        const rows = countryFansByBand.get(fan.band_id) || [];
        rows.push({
          ...fan,
          fame: fan.fame ?? 0,
          has_performed: fan.has_performed ?? false,
          total_fans: fan.total_fans ?? 0,
        });
        countryFansByBand.set(fan.band_id, rows);
      }
    }

    const campaignsByRelease = new Map<string, Array<{ release_id: string; effects: { hypeBoost?: number } | null }>>();
    if (releaseIds.length > 0) {
      const { data: campaigns, error: campaignsError } = await supabaseClient.from("promotional_campaigns")
        .select("release_id, effects, start_date, end_date")
        .in("release_id", releaseIds)
        .eq("status", "active")
        .lte("start_date", new Date().toISOString())
        .gte("end_date", new Date().toISOString());
      if (campaignsError) throw campaignsError;
      for (const campaign of campaigns || []) {
        const rows = campaignsByRelease.get(campaign.release_id) || [];
        rows.push(campaign);
        campaignsByRelease.set(campaign.release_id, rows);
      }
    }

    // Regional profiles use the simulated population and musical tastes of game cities.
    // This is a relative demand weight, never an additional global audience budget.
    const marketCities: Array<{country:string;population:number|null;dominant_genre:string|null}> = [];
    for (let offset = 0; ; offset += 500) {
      const {data, error} = await supabaseClient.from("cities")
        .select("country,population,dominant_genre").order("id").range(offset,offset+499);
      if (error) throw error;
      marketCities.push(...(data ?? []));
      if (!data || data.length < 500) break;
    }
    const marketProfiles = new Map<string,{population:number;genres:Map<string,number>}>();
    const normalizeMarket = (s:string) => s.trim().toLowerCase().replace(/^united states( of america)?$/, "usa");
    for (const city of marketCities) {
      if (!city.country) continue;
      const key = normalizeMarket(city.country);
      const profile = marketProfiles.get(key) ?? {population:0,genres:new Map<string,number>()};
      const population = Math.max(0,Number(city.population)||0);
      profile.population += population;
      const genre = (city.dominant_genre ?? "").trim().toLowerCase();
      if (genre) profile.genres.set(genre,(profile.genres.get(genre) ?? 0)+Math.max(1,population));
      marketProfiles.set(key,profile);
    }
    // FNV-1a: stable by release, country and UTC day/week, independent of row order.
    const marketRandom = (key:string) => {
      let h = 2166136261;
      for (let i=0;i<key.length;i++) h=Math.imul(h ^ key.charCodeAt(i),16777619);
      return (h>>>0)/4294967296;
    };
    const formatPreferences: Record<string,Record<string,number>> = {
      japan:{cd:1.55,digital:0.9,vinyl:0.95,cassette:0.9},
      germany:{cd:1.25,digital:0.95,vinyl:1.15},
      "united kingdom":{vinyl:1.2,cd:0.9,digital:1.05},
      usa:{vinyl:1.2,cd:0.85,digital:1.1},
      sweden:{digital:1.25,cd:0.65,vinyl:0.95},
      brazil:{digital:1.2,cd:0.8,vinyl:0.7}
    };
    const weekSeed = Math.floor(Date.parse(saleDate)/604800000);

    // Recent gigs and radio exposure shift existing demand between territories.
    const activityCutoff = new Date(Date.parse(saleDate)-14*86400000).toISOString();
    const activityEnd = new Date(Date.parse(saleDate)+86400000).toISOString();
    const recentGig = new Map<string,number>();
    if (saleBandIds.length) {
      for (let offset=0;;offset+=500) {
        const {data,error}=await supabaseClient.from("band_city_fans")
          .select("band_id,country,last_gig_date").in("band_id",saleBandIds)
          .gte("last_gig_date",activityCutoff).lt("last_gig_date",activityEnd)
          .order("id").range(offset,offset+499);
        if(error){console.warn("Regional gig demand unavailable",error.message);break;}
        for(const row of data??[]){
          if(!row.country||!row.last_gig_date)continue;
          const age=Math.max(0,(Date.parse(saleDate)-Date.parse(row.last_gig_date))/86400000);
          const key=row.band_id+":"+normalizeMarket(row.country);
          recentGig.set(key,Math.max(recentGig.get(key)??0,0.35*Math.max(0,1-age/14)));
        }
        if(!data||data.length<500)break;
      }
    }
    const songIds=[...new Set((releases??[]).flatMap(r=>(r.release_songs??[]).map(t=>t.song_id)).filter((id):id is string=>!!id))];
    const radioBySongMarket=new Map<string,number>();
    for(let start=0;start<songIds.length;start+=100){
      for(let offset=0;;offset+=500){
        const {data,error}=await supabaseClient.from("radio_plays")
          .select("song_id,played_at,radio_stations!radio_plays_station_id_fkey(country)")
          .in("song_id",songIds.slice(start,start+100)).gte("played_at",activityCutoff)
          .lt("played_at",activityEnd).order("id").range(offset,offset+499);
        if(error){console.warn("Regional radio demand unavailable",error.message);break;}
        for(const row of data??[]){
          const station=row.radio_stations as unknown as {country:string|null}|{country:string|null}[]|null;
          const country=(Array.isArray(station)?station[0]:station)?.country;
          if(!country||!row.song_id)continue;
          const age=Math.max(0,(Date.parse(saleDate)-Date.parse(row.played_at))/86400000);
          const key=row.song_id+":"+normalizeMarket(country);
          radioBySongMarket.set(key,(radioBySongMarket.get(key)??0)+Math.max(0,1-age/14));
        }
        if(!data||data.length<500)break;
      }
    }

    for (const release of releases || []) {
      try {
        releasesProcessed += 1;
        const songFameGains = new Map<string, number>();

        const profile = release.user_id
          ? profilesMap.get(release.user_id as string)
          : undefined;

        const band = Array.isArray(release.bands) ? release.bands[0] : release.bands;
        const artistFame = band?.fame || profile?.fame || 0;
        const storedPopularity = band?.popularity || profile?.popularity || 0;
        // Historical fame migrations can leave popularity far behind an artist's
        // commercial stature. Use a conservative fame-derived floor for demand
        // without mutating the stored popularity stat.
        const famePopularityFloor = Math.min(100, Math.log1p(Math.max(artistFame, 0)) * 4.5);
        const artistPopularity = Math.max(storedPopularity, famePopularityFloor);
        const homeCityId = band?.home_city_id || null;

        // Get city sales tax rate
        const salesTaxRate = homeCityId ? (cityTaxMap.get(homeCityId) ?? defaultSalesTaxRate) : defaultSalesTaxRate;

        // Get territories for this release
        const releaseTerritories = allTerritories.filter(t => t.release_id === release.id);
        const hasTerritories = releaseTerritories.length > 0;

        // Fetch ALL country fans for this band
        const countryFansMap = new Map<string, { fame: number; has_performed: boolean; total_fans: number }>();
        let globalFame = artistFame;
        
        if (release.band_id) {
          const countryFans = countryFansByBand.get(release.band_id) || [];
          
          if (countryFans.length > 0) {
            for (const cf of countryFans) {
              countryFansMap.set(cf.country, cf);
            }
            const totalFans = countryFans.reduce((sum, cf) => sum + (cf.total_fans || 0), 0);
            globalFame = totalFans > 0 
              ? countryFans.reduce((sum, cf) => sum + (cf.fame || 0) * (cf.total_fans || 0), 0) / totalFans
              : artistFame;
          }
        }

        // If no territories, use legacy global logic
        let regionalMultiplier = 1.0;
        if (!hasTerritories) {
          const countryFanRows = [...countryFansMap.values()];
          if (countryFanRows.length) {
            const totalWeight = countryFanRows.reduce((sum, cf) => sum + Math.max(1, Number(cf.total_fans || 0)), 0);
            regionalMultiplier = countryFanRows.reduce((sum, cf) =>
              sum + calculateRegionalSalesMultiplier(cf.fame, cf.has_performed, globalFame) *
                Math.max(1, Number(cf.total_fans || 0)) / totalWeight, 0);
          }
        }

        const avgQuality =
          (release.release_songs?.reduce(
            (sum, rs) => sum + (rs.song?.quality_score || 50),
            0
          ) ?? 50) / (release.release_songs?.length || 1);

        // Squared-log fame scaling (v1.1.031 — capped to prevent runaway values)
        // Cap fame/pop multipliers to prevent extreme compounding at high fame (25M+)
        const logFame = Math.log10(Math.max(artistFame, 1));
        const fameMultiplier = 1 + Math.min(Math.pow(logFame, 2) * 0.5, 30);
        const logPop = Math.log10(Math.max(artistPopularity, 1));
        const popularityMultiplier = 1 + Math.min(Math.pow(logPop, 2) * 0.3, 20);
        const quality100 = Math.max(0, Math.min(100, avgQuality > 100 ? avgQuality / 10 : avgQuality));
        const qualityDiscoveryMultiplier = 0.7 + (quality100 / 100) * 0.9;
        const breakoutT = Math.max(0, (quality100 - 75) / 25);
        const organicBreakoutMultiplier = 1 + Math.pow(breakoutT, 2) * 1.5;
        const qualityMultiplier = qualityDiscoveryMultiplier * organicBreakoutMultiplier;
        const regionalFans = countryFansMap.size > 0
          ? Array.from(countryFansMap.values()).reduce((sum, cf) => sum + (cf.total_fans || 0), 0)
          : 0;
        // Regional fan rows improve territory weighting, but missing/stale rows
        // must never erase the band's known global audience.
        const totalFans = Math.max(regionalFans, Number(band?.total_fans || 0));
        // Old: sqrt(500K)*0.005 = 3.5x. New: log10-based with cap — 1K→4x, 100K→6x, 1M→7x
        const fansMultiplier = totalFans > 0 ? 1 + Math.min(Math.log10(totalFans) * 1.5, 10) : 1.0;

        // ── Label contract lookup for this release ──
        const releaseContractId = release.label_contract_id;
        const releaseSharePct = release.label_revenue_share_pct;
        const contract = releaseContractId ? contractMap.get(releaseContractId) : null;
        // Effective label cut percentage (from release override or contract)
        const labelCutPct = contract
          ? (releaseSharePct ?? contract.royalty_label_pct) / 100
          : 0;

        const hypeScore = release.hype_score || 0;
        const hypeMultiplier = 1 + (hypeScore / 500);
        const releasedDate = release.manufacturing_complete_at || release.created_at;
        const realDaysSinceRelease = releasedDate ? (Date.now() - new Date(releasedDate).getTime()) / 86_400_000 : 999;
        const gameDaysSinceRelease = Math.max(0, realDaysSinceRelease * 3);
        const ageDecay = gameDaysSinceRelease <= 7 ? 1.5
          : gameDaysSinceRelease <= 14 ? 1.2 : gameDaysSinceRelease <= 30 ? 1.0
          : gameDaysSinceRelease <= 60 ? 0.7 : gameDaysSinceRelease <= 90 ? 0.5
          : gameDaysSinceRelease <= 180 ? 0.35 : gameDaysSinceRelease <= 360 ? 0.2 : 0.1;
        const labelMarketingBonus = contract ? 1 + (contract.marketing_support / 10000) : 1.0;
        const labelMarketingPower = Math.max(0, Math.min(100, Number(release.label_marketing_power || 0)));
        const paidLabelMarketingMultiplier = 1 + Math.pow(labelMarketingPower / 100, 1.2) * 2.5;
        const storedPrReach = Math.max(0, Math.min(100, Number(release.pr_reach_power || 0)));
        const prUpdatedAt = release.pr_reach_updated_at ? new Date(release.pr_reach_updated_at).getTime() : Date.now();
        const effectivePrReach = storedPrReach * Math.pow(0.92, Math.max(0, (Date.now() - prUpdatedAt) / 86_400_000));
        const publicRelationsMultiplier = 1 + (effectivePrReach / 100) * 1.25;
        const marketingFocus = String(release.label_marketing_focus || "balanced");
        const saturation = Math.max(0, Math.min(100, Number(release.label_marketing_saturation || 0)));
        const saturationEfficiency = 1 - (saturation / 100) * 0.35;
        const focusSalesMultiplier = marketingFocus === "retail" ? 1.25
          : marketingFocus === "radio" ? 1.08 : marketingFocus === "social" ? 1.10
          : marketingFocus === "playlist" ? 0.92 : 1.0;
        const salesSentiment = release.band_id ? (bandSentimentSalesMap.get(release.band_id) ?? 0) : 0;
        const salesSentMod = 1 + Math.max(-100, Math.min(100, salesSentiment)) * 0.003;

        const territoriesToProcess = hasTerritories
          ? releaseTerritories
          : [{ country: null, distance_tier: "domestic", cost_multiplier: 1.0 }];
        type SalesFormat = NonNullable<SalesRelease["release_formats"]>[number];
        const demandPlans: Array<{
          key: string; format: SalesFormat; territory: typeof territoriesToProcess[number];
          isDigital: boolean; retailPrice: number; rawOrganicDemand: number;
          requestedUnits: number; weight: number;
        }> = [];

        // Sample each format's organic demand once, across all territories, then
        // allocate ONE shared per-release daily audience budget before any stock
        // claim or sale insert. There is no per-format/per-country fan duplication.
        for (const format of release.release_formats || []) {
          const retailPrice = format.retail_price || 0;
          if (retailPrice <= 0 || format.format_type === "streaming") continue;
          const isDigital = format.format_type === "digital";
          let baseSales = 0;
          switch (format.format_type) {
            case "digital": baseSales = digitalMin + Math.floor(Math.random() * (digitalMax - digitalMin + 1)); break;
            case "cd": baseSales = cdMin + Math.floor(Math.random() * (cdMax - cdMin + 1)); break;
            case "vinyl": baseSales = vinylMin + Math.floor(Math.random() * (vinylMax - vinylMin + 1)); break;
            case "cassette": baseSales = cassetteMin + Math.floor(Math.random() * (cassetteMax - cassetteMin + 1)); break;
            default: continue;
          }
          const formatWeight = format.format_type === "digital" ? 1
            : format.format_type === "cd" ? 0.60
            : format.format_type === "vinyl" ? 0.42 : 0.25;
          for (const [territoryIndex, territory] of territoriesToProcess.entries()) {
            const countryData = territory.country ? countryFansMap.get(territory.country) : null;
            let territoryRegionalMult = regionalMultiplier;
            if (hasTerritories && territory.country) {
              territoryRegionalMult = calculateRegionalSalesMultiplier(
                countryData?.fame || 0, countryData?.has_performed || false, globalFame,
              ) / Math.sqrt(Math.max(0.1, Number(territory.cost_multiplier || 1)));
            }
            const marketKey = territory.country ? normalizeMarket(territory.country) : "";
            const market = marketProfiles.get(marketKey);
            const artistGenre = (band?.primary_genre || band?.genre || "").toLowerCase().trim();
            const genreFit = market && artistGenre ? [...market.genres.entries()].reduce((sum,[g,n]) =>
              sum + (g===artistGenre || g.includes(artistGenre) || artistGenre.includes(g) ? n : 0),0) / Math.max(1,market.population) : 0;
            const populationWeight = market ? Math.max(0.2,Math.min(2.5,Math.sqrt(market.population/5000000))) : 1;
            const preference = formatPreferences[marketKey]?.[format.format_type] ?? 1;
            const targeted = (release.label_marketing_regions ?? []).some(r=>normalizeMarket(r)===marketKey);
            const weekly = marketRandom(release.id+":"+marketKey+":"+weekSeed);
            const daily = marketRandom(release.id+":"+marketKey+":"+saleDate);
            const breakout = weekly > 0.97 ? 1.5 : 1;
            const gigBoost = release.band_id ? recentGig.get(release.band_id+":"+marketKey)??0 : 0;
            const radioExposure = [...new Set((release.release_songs??[]).map(t=>t.song_id).filter(Boolean))].reduce((sum,id)=>sum+(radioBySongMarket.get(id+":"+marketKey)??0),0);
            const radioBoost = Math.min(0.5,0.1*Math.log2(1+radioExposure));
            const activityMultiplier = (1+gigBoost)*(1+radioBoost);
            const marketWeight = territory.country ? Math.max(0.12, Math.min(4,
              populationWeight * (0.85+0.5*Math.min(1,genreFit)) * preference *
              (targeted ? 1.2 : 1) * (0.8+weekly*0.4) * (0.9+daily*0.2) * breakout * activityMultiplier)) : 1;
            const rawOrganicDemand = Math.max(0, Math.floor(
              baseSales * fameMultiplier * popularityMultiplier * qualityMultiplier * fansMultiplier
              * marketMultiplier * territoryRegionalMult * marketWeight * hypeMultiplier * ageDecay
              * christmasMultiplier * labelMarketingBonus * paidLabelMarketingMultiplier
              * saturationEfficiency * focusSalesMultiplier * publicRelationsMultiplier * salesSentMod
              / (hasTerritories ? Math.max(1, releaseTerritories.length * 0.5) : 1),
            ));
            const backlogDemand = isDigital ? 0 : Math.min(
              Math.max(0, Number(format.stockout_demand || 0)),
              Math.ceil(rawOrganicDemand * 0.75),
            );
            const localFanShare = totalFans > 0 ? Math.max(0, Number(countryData?.total_fans || 0)) / totalFans : 0;
            const territoryWeight = hasTerritories
              ? 0.05 + Math.min(2, territoryRegionalMult) * 0.4 + Math.min(1, localFanShare) * 3.5
              : 1;
            demandPlans.push({
              key: `${format.id}:${territory.country ?? territoryIndex}`, format, territory, isDigital, retailPrice,
              rawOrganicDemand, requestedUnits: rawOrganicDemand + backlogDemand,
              weight: formatWeight * territoryWeight * marketWeight,
            });
          }
        }

        const dailyUnitBudget = calculateDailyReleaseAudienceBudget({
          globalFans: totalFans, quality: quality100, fame: artistFame,
          hype: hypeScore, paidMarketing: labelMarketingPower,
          prReach: effectivePrReach, gameDaysSinceRelease,
          seasonalMultiplier: christmasMultiplier, fanSentiment: salesSentiment,
        });
        const allocations = allocateReleaseDailyDemand(dailyUnitBudget, demandPlans.map((plan) => ({
          key: plan.key, requestedUnits: plan.requestedUnits, weight: plan.weight,
        })));
        console.log(`Daily release ${release.id}: audience ${totalFans} fans, capped demand ${dailyUnitBudget} units across ${demandPlans.length} cells`);

        for (const plan of demandPlans) {
          const { format, territory, retailPrice, isDigital, rawOrganicDemand } = plan;
          const cellBudget = allocations.get(plan.key) ?? 0;
          if (cellBudget <= 0) continue;
          let actualSales = Math.min(rawOrganicDemand, cellBudget);
          let inventoryClaim: { actualSold: number; backlogSold: number; unmetAdded: number } | null = null;

          if (!isDigital) {
            const claimPlan = planPhysicalInventoryClaim({
              allocatedUnits: cellBudget, rawOrganicDemand,
              existingBacklog: Number(format.stockout_demand || 0),
              paidMarketing: labelMarketingPower,
            });
            const { data: claimRows, error: claimError } = await supabaseClient.rpc("claim_release_inventory", {
              p_format_id: format.id,
              p_organic_demand: claimPlan.organicInput,
              p_backlog_request: claimPlan.backlogRequest,
              p_accumulate_unmet: true,
            });
            if (claimError) throw claimError;
            const claim = (Array.isArray(claimRows) ? claimRows[0] : claimRows) as {
              actual_sold?: number | null; backlog_sold?: number | null; unmet_demand_added?: number | null;
            } | null;
            actualSales = Number(claim?.actual_sold ?? 0);
            inventoryClaim = {
              actualSold: actualSales,
              backlogSold: Number(claim?.backlog_sold ?? 0),
              unmetAdded: Number(claim?.unmet_demand_added ?? 0),
            };
            // Restore before raising if the deployed inventory RPC unexpectedly
            // changes its multiplier. Never record an over-budget stock sale.
            if (actualSales > cellBudget || actualSales < 0 || !Number.isFinite(actualSales)) {
              const { error: restoreError } = await supabaseClient.rpc("restore_release_inventory_claim", {
                p_format_id: format.id,
                p_actual_sold: inventoryClaim.actualSold,
                p_backlog_sold: inventoryClaim.backlogSold,
                p_unmet_demand_added: inventoryClaim.unmetAdded,
              });
              if (restoreError) throw new Error("CRITICAL_INVENTORY_RECONCILIATION_REQUIRED: budget claim restore failed", { cause: restoreError });
              throw new Error(`DAILY_RELEASE_AUDIENCE_BUDGET_EXCEEDED: ${release.id}`);
            }
          }

            if (actualSales > 0) {
              const retailPriceDollars = retailPrice / 100;
              const grossRevenue = Math.round(actualSales * retailPriceDollars * 100) / 100;
              
              // v1.1.287: respect per-format distribution_fee_percentage override (clamped 0-50%)
              const formatOverride = format.distribution_fee_percentage;
              const fallbackByConfig =
                format.format_type === "digital" ? digitalDistributionRate
                : format.format_type === "cd" ? cdDistributionRate
                : format.format_type === "vinyl" ? vinylDistributionRate
                : format.format_type === "cassette" ? cassetteDistributionRate
                : getDistributionRate(format.format_type);
              const fallbackPercentage = fallbackByConfig * 100;
              // A legacy zero default means "not configured"; explicit overrides are 1-50%.
              const effectiveOverride = formatOverride == null || formatOverride === 0 ? null : formatOverride;
              const distributionRate = resolveDistributionRate(effectiveOverride, fallbackPercentage);
              // The same rate drives both the durable sale ledger and the cash
              // payout. An absent expiry date does not expire a licensing deal.
              const ledgerDealType = contract?.deal_type_name || "Standard Deal";
              const ledgerLicenceExpired = ledgerDealType === "Licensing Deal"
                && !!contract?.end_date && new Date(contract.end_date) < new Date();
              const labelShareRate = contract && release.band_id && !ledgerLicenceExpired
                ? Math.max(0, Math.min(1, ledgerDealType === "Distribution Deal"
                    ? Math.min(labelCutPct, 0.20) : labelCutPct))
                : 0;
              const deductions = calculateSaleDeductions({
                quantity: actualSales, unitPriceMinor: retailPrice, taxRate: salesTaxRate,
                distributionRate, physical: !isDigital, labelShareRate,
                manufacturerRevenueSharePercentage: release.revenue_share_enabled
                  ? (release.revenue_share_percentage ?? 0) : 0,
              });
              const unitPriceCents = retailPrice;
              const totalAmountCents = deductions.grossMinor;
              const salesTaxCents = deductions.taxMinor;
              const distributionFeeCents = deductions.distributorMinor;
              const manufacturerShareCents = deductions.manufacturerShareMinor;
              const netRevenueCents = deductions.preLabelNetMinor;
              const labelShareCents = deductions.labelShareMinor;
              const bandRevenueCents = deductions.bandNetMinor;
              const salesTaxAmount = salesTaxCents / 100;
              const distributionFee = distributionFeeCents / 100;
              const netRevenue = netRevenueCents / 100;

              const { error: saleInsertError } = await supabaseClient.from("release_sales").insert({
                release_format_id: format.id,
                quantity_sold: actualSales,
                unit_price: unitPriceCents,
                total_amount: totalAmountCents,
                // Use the same UTC date as the durable release claim, even if
                // a slow worker crosses midnight during settlement.
                sale_date: saleDate,
                platform: isDigital ? "digital_store" : "physical_store",
                sales_tax_amount: salesTaxCents,
                sales_tax_rate: salesTaxRate * 100,
                distribution_fee: distributionFeeCents,
                distribution_rate: distributionRate * 100,
                manufacturing_revenue_share: manufacturerShareCents,
                net_revenue: netRevenueCents,
                label_share_amount: labelShareCents,
                band_revenue_amount: bandRevenueCents,
                city_id: homeCityId,
                country: territory.country || null,
              });

              if (saleInsertError) {
                // Inventory was claimed in its own DB transaction. Put it back if the
                // corresponding sale row could not be recorded so stock cannot vanish.
                if (!isDigital && inventoryClaim) {
                  const { error: restoreError } = await supabaseClient.rpc("restore_release_inventory_claim", {
                    p_format_id: format.id,
                    p_actual_sold: inventoryClaim.actualSold,
                    p_backlog_sold: inventoryClaim.backlogSold,
                    p_unmet_demand_added: inventoryClaim.unmetAdded,
                  });
                  if (restoreError) {
                    console.error(`CRITICAL: unsold release inventory claim could not be restored for format ${format.id}:`, {
                      releaseId: release.id,
                      originalSaleError: saleInsertError,
                      restorationError: restoreError,
                      inventoryClaim,
                    });
                    // Persist an actionable retry record; the failed sale was never
                    // inserted, so restoring this claim cannot duplicate revenue.
                    const { error: queueError } = await supabaseClient
                      .from("release_inventory_reconciliation_queue")
                      .insert({
                        format_id: format.id,
                        release_id: release.id,
                        actual_sold: inventoryClaim.actualSold,
                        backlog_sold: inventoryClaim.backlogSold,
                        unmet_added: inventoryClaim.unmetAdded,
                        failure_reason: String(saleInsertError.message ?? "sale_insert_failed"),
                        last_error: String(restoreError.message ?? "restore_failed"),
                      });
                    if (queueError) {
                      console.error("CRITICAL: failed to persist inventory reconciliation record", {
                        formatId: format.id, releaseId: release.id, queueError,
                      });
                    }
                    // Distinct failure signal for alerting/reconciliation. Never
                    // misclassify this as an ordinary sale insertion error.
                    throw new Error(
                      `CRITICAL_INVENTORY_RECONCILIATION_REQUIRED: format=${format.id} release=${release.id}; sale insert failed and stock restoration also failed`,
                      { cause: restoreError },
                    );
                  }
                }
                throw saleInsertError;
              }

              // Route sales tax to band's home city treasury
              if (homeCityId && salesTaxAmount > 0) {
                try {
                  const { error: taxCreditError } = await supabaseClient.rpc("credit_city_treasury", {
                    p_city_id: homeCityId,
                    p_amount: salesTaxAmount,
                    p_type: "record_sales_tax",
                    p_description: `${format.format_type} sales tax (${(salesTaxRate * 100).toFixed(1)}%)`,
                    p_reference_id: release.id,
                  });
                  if (taxCreditError) throw taxCreditError;
                } catch (e) {
                  errorCount++;
                  console.error("Failed to credit city treasury for sales tax", e);
                }
              }

              const { error: releaseRevenueError } = await supabaseClient.rpc("increment_release_revenue", {
                release_id: release.id,
                amount: grossRevenue,
              });
              if (releaseRevenueError) { errorCount++; console.error("Revenue increment failed", releaseRevenueError); }

              const formatColumn = format.format_type === "digital" ? "digital_sales" 
                : format.format_type === "cd" ? "cd_sales"
                : format.format_type === "vinyl" ? "vinyl_sales"
                : format.format_type === "cassette" ? "cassette_sales"
                : null;
              
              if (formatColumn) {
                const updateObj: Record<string, number> = {};
                const { data: currentRelease } = await supabaseClient
                  .from("releases")
                  .select(`total_units_sold, ${formatColumn}`)
                  .eq("id", release.id)
                  .single();
                
                if (currentRelease) {
                  updateObj.total_units_sold = (currentRelease.total_units_sold || 0) + actualSales;
                  updateObj[formatColumn] = (currentRelease[formatColumn] || 0) + actualSales;
                  const { error: unitCounterError } = await supabaseClient.from("releases").update(updateObj).eq("id", release.id);
                  if (unitCounterError) { errorCount++; console.error("Release unit counter update failed", unitCounterError); }
                }
              }

              // ── Label Revenue Split (Deal-Type Aware) ──
              // Distribution Deal: only takes cut on physical/digital sales (not streaming, which is handled in update-daily-streams)
              // Licensing Deal: check if contract has expired — if so, skip label cut
              // Production Deal: label takes recording revenue cut (sales are recording revenue)
              // Standard Deal: normal recording sales split
              // 360 Deal: takes cut of everything (gig/merch handled separately in complete-gig/simulate-merch-sales)
              const dealType = contract?.deal_type_name || "Standard Deal";
              
              // Licensing Deal: if contract end date has passed, no label cut
              const isLicensingExpired = dealType === "Licensing Deal"
                && !!contract?.end_date && new Date(contract.end_date) < new Date();
              
              // All deal types get a cut of sales revenue (it's recording/distribution revenue)
              // Distribution Deal gets a smaller effective cut (only distribution margin)
              let effectiveLabelCutPct = labelCutPct;
              if (dealType === "Distribution Deal") {
                // Distribution deals only take the distribution margin, not full royalty
                effectiveLabelCutPct = Math.min(labelCutPct, 0.20); // cap at 20%
              }
              
              if (contract && effectiveLabelCutPct > 0 && release.band_id && !isLicensingExpired) {
                // Settle the exact amounts recorded in the sale row; calculating
                // a second floating-point split can drift from the cents ledger.
                const labelShareDollars = labelShareCents / 100;
                const bandShareDollars = bandRevenueCents / 100;

                // Check if advance still needs recoupment
                const currentRecouped = contract.recouped_amount;
                const advanceRemaining = Math.max(0, contract.advance_amount - currentRecouped);
                
                let recoupmentFromThisSale = 0;
                let labelFinalShare = labelShareDollars;
                let bandFinalShare = bandShareDollars;

                if (advanceRemaining > 0) {
                  // During recoupment: label takes their full share as recoupment
                  recoupmentFromThisSale = Math.min(labelShareDollars, advanceRemaining);
                  // Label keeps their share (it goes to recoup the advance)
                  labelFinalShare = labelShareDollars;
                  bandFinalShare = bandShareDollars;
                }

                // Accumulate label revenue
                const labelKey = `${contract.label_id}:${contract.id}`;
                const existing = labelRevenueAccumulator.get(labelKey) || { labelRevenue: 0, recoupmentApplied: 0, contractId: contract.id };
                existing.labelRevenue += labelFinalShare;
                existing.recoupmentApplied += recoupmentFromThisSale;
                labelRevenueAccumulator.set(labelKey, existing);

                // Update in-memory recouped amount so subsequent iterations are correct
                contract.recouped_amount += recoupmentFromThisSale;

                // Accumulate band's share (reduced by label cut)
                const bandExisting = bandRevenueAccumulator.get(release.band_id) || { netRevenue: 0, grossRevenue: 0, units: 0, taxRate: salesTaxRate, formats: [] };
                bandExisting.netRevenue += bandFinalShare;
                bandExisting.grossRevenue += grossRevenue;
                bandExisting.units += actualSales;
                if (!bandExisting.formats.includes(format.format_type)) {
                  bandExisting.formats.push(format.format_type);
                }
                bandRevenueAccumulator.set(release.band_id, bandExisting);
              } else {
                // No label contract — 100% to band
                if (release.band_id) {
                  const existing = bandRevenueAccumulator.get(release.band_id) || { netRevenue: 0, grossRevenue: 0, units: 0, taxRate: salesTaxRate, formats: [] };
                  existing.netRevenue += netRevenue;
                  existing.grossRevenue += grossRevenue;
                  existing.units += actualSales;
                  if (!existing.formats.includes(format.format_type)) {
                    existing.formats.push(format.format_type);
                  }
                  bandRevenueAccumulator.set(release.band_id, existing);
                }
              }

              // Batch per-song fame once per release, rather than 16 RPCs
              // per territory sale (which exhausted the Edge worker budget).
              const fameGain = Math.floor(actualSales * (isDigital ? 0.1 : 0.2));
              if (fameGain > 0) {
                for (const rs of release.release_songs || []) {
                  if (rs.song_id) {
                    songFameGains.set(rs.song_id, (songFameGains.get(rs.song_id) || 0) + fameGain);
                  }
                }
              }

              totalSales += actualSales;
            }
        } // end daily audience allocation cells
        for (const [songId, fameAmount] of songFameGains) {
          const { error: fameError } = await supabaseClient.rpc("update_song_fame", {
            p_song_id: songId, p_fame_amount: fameAmount, p_source: "sales",
          });
          if (fameError) {
            errorCount++;
            console.error("Failed batched sales song fame", songId, fameError);
          }
        }

        // Hype decay: 5% per day after first week
        const hypeScoreVal = release.hype_score || 0;
        let resultingHype = hypeScoreVal;
        const releaseDateVal = release.manufacturing_complete_at || release.created_at;
        const daysSinceVal = releaseDateVal ? (Date.now() - new Date(releaseDateVal).getTime()) / (1000 * 60 * 60 * 24) : 999;
        if (daysSinceVal > 7 && hypeScoreVal > 0) {
          const decayedHype = Math.floor(hypeScoreVal * 0.95);
          resultingHype = decayedHype;
        }

        // Apply active campaign hype boosts
        const activeCampaigns = campaignsByRelease.get(release.id) || [];
        
        if (activeCampaigns && activeCampaigns.length > 0) {
          let campaignHypeBoost = 0;
          for (const campaign of activeCampaigns) {
            campaignHypeBoost += (campaign.effects?.hypeBoost || 0);
          }
          if (campaignHypeBoost > 0) {
            resultingHype = Math.min(1000, resultingHype + campaignHypeBoost);
          }
        }
        if (resultingHype !== hypeScoreVal) {
          const { error: hypeError } = await supabaseClient.from("releases")
            .update({ hype_score: resultingHype }).eq("id", release.id);
          if (hypeError) throw hypeError;
        }

      } catch (releaseError) {
        errorCount += 1;
        console.error(`Error processing release ${release.id}:`, releaseError);
      }
    }

    console.log(`Generated ${totalSales} total sales across all releases`);

    // ── Batch credit all bands with accumulated revenue ──
    let bandsCredited = 0;
    for (const [bandId, revenue] of bandRevenueAccumulator.entries()) {
      if (revenue.netRevenue <= 0) continue;

      try {
        const netAmount = Math.round(revenue.netRevenue * 100) / 100;

        // The ledger stores whole dollars. Preserve fractional cents between
        // daily runs in the same transaction that posts the earnings row.
        const { data: creditedDollars, error: earningsError } = await supabaseClient
          .rpc("credit_band_sales_with_carry", {
            p_band_id: bandId,
            p_net_minor: Math.round(revenue.netRevenue * 100),
            p_gross_minor: Math.round(revenue.grossRevenue * 100),
            p_units: revenue.units,
            p_formats: revenue.formats,
          });
        if (earningsError) {
          console.error(`Failed to post exact sales earnings for band ${bandId}:`, earningsError);
          errorCount++;
          continue;
        }
        if (typeof creditedDollars !== "number") {
          console.error(`Sales payout for band ${bandId} was not confirmed`);
          errorCount++;
          continue;
        }

        // The band_earnings AFTER INSERT trigger updates band_balance within the
        // same PostgreSQL transaction. Never credit that balance a second time.
        // Morale is a separate, non-financial side effect.
        const moraleBoost = netAmount >= 1000 ? 3 : netAmount >= 200 ? 2 : netAmount > 0 ? 1 : 0;
        if (moraleBoost > 0) {
          const { data: currentBand, error: moraleReadError } = await supabaseClient
            .from("bands").select("morale").eq("id", bandId).single();
          if (moraleReadError) {
            console.error(`Unable to read morale for band ${bandId}`, moraleReadError);
            errorCount++;
          } else {
            const newMorale = Math.min(100, (currentBand?.morale ?? 50) + moraleBoost);
            const { error: moraleError } = await supabaseClient
              .from("bands").update({ morale: newMorale }).eq("id", bandId);
            if (moraleError) {
              console.error(`Unable to update morale for band ${bandId}`, moraleError);
              errorCount++;
            }
          }
        }

        bandsCredited++;
        console.log(`Credited band ${bandId}: ${creditedDollars}, carried any fractional cents (${revenue.units} units)`);
      } catch (creditError) {
        console.error(`Error crediting band ${bandId}:`, creditError);
        errorCount++;
      }
    }
    console.log(`Credited ${bandsCredited}/${bandRevenueAccumulator.size} bands with sales revenue`);

    // ── Batch credit all labels with accumulated revenue + update recoupment ──
    let labelsCredited = 0;
    for (const [labelKey, labelRevenue] of labelRevenueAccumulator.entries()) {
      if (labelRevenue.labelRevenue <= 0) continue;

      try {
        const [labelId] = labelKey.split(":");
        const labelAmount = Math.round(labelRevenue.labelRevenue);
        const recoupAmount = Math.round(labelRevenue.recoupmentApplied);

        const { error: labelCreditError } = await supabaseClient.rpc("credit_label_revenue_atomic", {
          p_label_id: labelId,
          p_amount: labelAmount,
          p_description: `Daily sales royalty share${recoupAmount > 0 ? ` (includes ${recoupAmount} advance recoupment)` : ''}`,
          p_contract_id: labelRevenue.contractId,
          p_recoup_amount: recoupAmount,
        });
        if (labelCreditError) throw labelCreditError;

        labelsCredited++;
        console.log(`Credited label ${labelId}: $${labelAmount} (recouped: $${recoupAmount})`);
      } catch (labelError) {
        console.error(`Error crediting label ${labelKey}:`, labelError);
        errorCount++;
      }
    }
    console.log(`Credited ${labelsCredited} labels with royalty revenue`);
    console.log(`Processed marketing for ${labelsMarketingProcessed} labels before sales`);

    if (errorCount > 0) {
      await supabaseClient.rpc("finish_daily_release_sale", {
        p_sale_date: saleDate, p_release_id: claimedReleaseId,
        p_status: "failed", p_error: errorCount + " processing or settlement errors",
      });
      await failJobRun({ jobName: "generate-daily-sales", runId, supabaseClient,
        durationMs: Date.now() - startedAt,
        error: new Error(`${errorCount} daily sales or payout operations failed`),
        resultSummary: { releasesProcessed, totalSales, errorCount, bandsCredited, labelsCredited } });
      return new Response(JSON.stringify({ success: false, partial: true, totalSales, releasesProcessed, errors: errorCount,
        bandsCredited, labelsCredited, labelsMarketingProcessed }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const { data: finishConfirmed, error: finishError } = await supabaseClient.rpc("finish_daily_release_sale", {
      p_sale_date: saleDate, p_release_id: claimedReleaseId, p_status: "completed",
    });
    if (finishError || finishConfirmed !== true) throw finishError ?? new Error("Sale completion claim not confirmed");

    await completeJobRun({
      jobName: "generate-daily-sales",
      runId,
      supabaseClient,
      durationMs: Date.now() - startedAt,
      processedCount: releasesProcessed,
      errorCount,
      resultSummary: {
        releasesProcessed,
        totalSales,
        errorCount,
        bandsCredited,
        labelsCredited,
        labelsMarketingProcessed,
      },
    });

    return new Response(
      JSON.stringify({
        success: true,
        totalSales,
        releasesProcessed,
        errors: errorCount,
        bandsCredited,
        labelsCredited,
        labelsMarketingProcessed,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    await failJobRun({
      jobName: "generate-daily-sales",
      runId,
      supabaseClient,
      durationMs: Date.now() - startedAt,
      error,
      resultSummary: {
        totalSales,
        releasesProcessed,
        errorCount,
      },
    });

    if (claimedReleaseId) {
      const { error: markError } = await supabaseClient.rpc("finish_daily_release_sale", {
        p_sale_date: saleDate, p_release_id: claimedReleaseId, p_status: "failed",
        p_error: getErrorMessage(error),
      });
      if (markError) console.error("Unable to mark sales claim as failed", markError);
    }
    console.error("Error generating sales:", error);
    return new Response(
      JSON.stringify({ error: getErrorMessage(error) }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 500 }
    );
  }
});
