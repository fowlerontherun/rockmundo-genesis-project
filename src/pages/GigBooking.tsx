import "@/components/fm/ui-v2.css";
import { LiveWorkspaceHeader } from "@/components/gig/LiveWorkspaceHeader";
import { matchesVenue, sortVenueCapacity, liveWorkspaceCounts } from "@/components/gig/livePresentation";
import { Input } from "@/components/ui/input";
import { uiV2Class } from "@/config/uiV2";
import { ArtworkFrame } from "@/components/game-art/GameArtwork";
import { venueScene } from "@/components/game-art/registry";
import { OverviewGrid, OverviewPanel } from "@/components/hub/OverviewPanel";
import { gigDisplayStatus } from '@/utils/gigDisplayStatus';
import { TourProposalsPanel } from '@/features/support-bands/TourProposalsPanel';
import { SupportMarketplacePanel } from '@/features/support-bands/SupportMarketplacePanel';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Calendar, CheckCircle, CheckCircle2, Clock, DollarSign, Filter, Flag, MapPin, Music, PlayCircle, RefreshCw, Sparkles, Star, Ticket, Users, XCircle } from 'lucide-react';
import { BandLiveWorkflowNav } from "@/components/band/BandLiveWorkflowNav";
import { GigLocationWarning } from "@/components/notifications/GigLocationWarning";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { SummaryTab, SummaryTabsList } from '@/components/hub/SummaryTabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useActiveProfile } from '@/hooks/useActiveProfile';
import { useGameData } from '@/hooks/useGameData';
import { useToast } from '@/hooks/use-toast';
import { useTranslation } from '@/hooks/useTranslation';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllVenues } from '@/utils/fetchAllVenues';
import type { Database } from '@/lib/supabase-types';
import { resolveGigsTab } from '@/lib/gigsTab';
import { useSetlists } from '@/hooks/useSetlists';
import { GigBookingDialog, GigBookingSubmission } from '@/components/gig/GigBookingDialog';
import { GigHistoryTab } from '@/components/band/GigHistoryTab';
import { getSlotById, getSlotBadgeVariant } from '@/utils/gigSlots';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { checkBandLockout } from '@/utils/bandLockout';
import { getVenueCooldowns, type VenueCooldownResult, VENUE_COOLDOWN_DAYS_EXPORT } from '@/utils/venueCooldown';
import { format, formatDistanceToNow } from 'date-fns';
import { appearanceDetailHref, FESTIVAL_APPEARANCE_HIGHLIGHT, formatFestivalSetTime, isFutureFestivalAppearance, localFestivalDate } from '@/features/festivals/appearances/bandFestivalAppearances';
import { useMyBandFestivalAppearances } from '@/features/festivals/appearances/useMyBandFestivalAppearances';
import { TicketSalesDisplay } from '@/components/gig/TicketSalesDisplay';
import { getGigBookingPlayerError, type GigBookingErrorLike } from '@/utils/gigBookingErrors';
import { formatMerchCurrency } from '@/lib/api/merch';
import { GigCancellationDialog } from '@/components/gig/GigCancellationDialog';

type VenueRow = Database['public']['Tables']['venues']['Row'];
type GigRow = Database['public']['Tables']['gigs']['Row'];
type BandRow = Database['public']['Tables']['bands']['Row'];
type CityRow = Database['public']['Tables']['cities']['Row'];

type VenueWithCity = VenueRow & { cities?: CityRow | null };
type GigWithVenue = GigRow & { venues: VenueRow | null };

const DEFAULT_GIG_OFFSET_DAYS = 7;
const UPCOMING_GIG_LOAD_RETRY_DELAYS_MS = [250, 750];

const VENUE_SIZE_FILTERS = [
  { label: 'All Sizes', value: 'all', min: 0, max: Infinity },
  { label: 'Small (<200)', value: 'small', min: 0, max: 199 },
  { label: 'Medium (200-1000)', value: 'medium', min: 200, max: 999 },
  { label: 'Large (1000-5000)', value: 'large', min: 1000, max: 4999 },
  { label: 'Arena (5000+)', value: 'arena', min: 5000, max: Infinity }
];

const GigBooking = () => {
  const { profileId, isLoading: isActiveProfileLoading } = useActiveProfile();
  const { profile, skills, attributes, addActivity, currentCity } = useGameData();
  const { toast } = useToast();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedBandId = searchParams.get('bandId');
  const linkedProposalId = searchParams.get('section') === 'offers' ? searchParams.get('proposalId') : null;
  const showAllInvitations = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('proposalId');
    setSearchParams(next, { replace: true });
  };
  const [bookingTab, setBookingTab] = useState(() => resolveGigsTab(searchParams.get('tab')));
  useEffect(() => { setBookingTab(resolveGigsTab(searchParams.get('tab'))); }, [searchParams]);
  const changeBookingTab = (tab: string) => {
    const resolved = resolveGigsTab(tab);
    setBookingTab(resolved);
    const next = new URLSearchParams(searchParams);
    next.set('tab', resolved);
    if (tab !== 'play-together') {
      next.delete('section');
      next.delete('proposalId');
    }
    setSearchParams(next);
  };
  const requestedCityId = searchParams.get('cityId');
  const requestedCity = searchParams.get('city');
  const requestedCountry = searchParams.get('country');

  const [loading, setLoading] = useState(true);
  const [venues, setVenues] = useState<VenueWithCity[]>([]);
  const [band, setBand] = useState<BandRow | null>(null);
  const [upcomingGigsError, setUpcomingGigsError] = useState(false);
  const [upcomingGigs, setUpcomingGigs] = useState<GigWithVenue[]>([]);
  const upcomingRequest = useRef(0);
  const activeGigProfile = useRef(profileId);
  activeGigProfile.current = profileId;
  const {
    data: allFestivalAppearances = [],
    refetch: refetchFestivalAppearances,
    isError: festivalAppearancesUnavailable,
    isLoading: festivalAppearancesLoading,
  } = useMyBandFestivalAppearances(profileId);
  const bandFestivalAppearances = allFestivalAppearances.filter((appearance) => appearance.bandId === band?.id);
  // The appearance date, not a prematurely written annual result, determines
  // whether a confirmed booking belongs under Upcoming or History.
  const upcomingFestivals = bandFestivalAppearances.filter((appearance) =>
    isFutureFestivalAppearance(appearance)
  );
  const pastFestivals = bandFestivalAppearances.filter((appearance) =>
    !isFutureFestivalAppearance(appearance)
  );
  const [bookingVenue, setBookingVenue] = useState<VenueRow | null>(null);
  const [cancellingGig, setCancellingGig] = useState<GigWithVenue | null>(null);
  const [isBooking, setIsBooking] = useState(false);
  const bookingInFlight = useRef(false);
  const [bandLockout, setBandLockout] = useState<{ isLocked: boolean; lockedUntil?: Date; reason?: string }>({ isLocked: false });
  const [venueCooldowns, setVenueCooldowns] = useState<Map<string, VenueCooldownResult>>(new Map());
  
  // Filter state
  const [selectedCountry, setSelectedCountry] = useState<string>('all');
  const [selectedCity, setSelectedCity] = useState<string>('all');
  const [selectedVenueSize, setSelectedVenueSize] = useState<string>('all');
  const [venueSearch, setVenueSearch] = useState('');
  const [venueOrder, setVenueOrder] = useState('default');
  const [countries, setCountries] = useState<string[]>([]);
  const [playerCountry, setPlayerCountry] = useState<string | null>(null);
  const [playerCity, setPlayerCity] = useState<string | null>(null);

  const { data: setlists } = useSetlists(band?.id || null);
  const bookingSetlists = useMemo(() => (setlists ?? []).map(s => ({ id: s.id, name: s.name, song_count: s.song_count || 0 })), [setlists]);
  const eligibleSetlists = useMemo(() => (setlists ?? []).filter((sl) => (sl.song_count ?? 0) >= 6), [setlists]);
  const hasEligibleSetlists = eligibleSetlists.length > 0;


  const performanceSkill = skills?.performance ?? 0;
  const stagePresence = attributes?.stage_presence ?? 0;
  const crowdEngagement = attributes?.crowd_engagement ?? 0;
  const fame = profile?.fame ?? 0;

  const readinessScore = useMemo(() => {
    const attributeAverage = (stagePresence + crowdEngagement) / 2;
    const attributeScore = Math.min(100, Math.round(attributeAverage * 10));
    const fameScore = Math.min(100, Math.round(fame / 50));
    const combined = (performanceSkill + attributeScore + fameScore) / 3;

    if (!Number.isFinite(combined)) {
      return 0;
    }

    return Math.max(0, Math.min(100, Math.round(combined)));
  }, [performanceSkill, stagePresence, crowdEngagement, fame]);

  // Set player's country/city as default filter when currentCity loads
  useEffect(() => {
    if (currentCity?.country && !playerCountry) {
      setPlayerCountry(currentCity.country);
      setSelectedCountry(currentCity.country);
    }
    if (currentCity?.name && !playerCity) {
      setPlayerCity(currentCity.name);
      setSelectedCity(currentCity.name);
    }
  }, [currentCity, playerCountry, playerCity]);

  const loadVenues = useCallback(async () => {
    let venueData: VenueWithCity[] = [];
    try {
      venueData = await fetchAllVenues<VenueWithCity>(
        `
        *,
        cities!city_id (id, name, country, timezone)
      `,
        { column: 'prestige_level', ascending: true },
      );
    } catch (error) {
      console.error('Error loading venues:', error);
      toast({
        title: 'Unable to load venues',
        description: 'There was a problem loading the available venues. Please try again later.',
        variant: 'destructive',
      });
      return;
    }

    setVenues(venueData);

    if (requestedCityId || requestedCity) {
      const requestedVenue = venueData.find(v =>
        (requestedCityId && v.city_id === requestedCityId) ||
        (requestedCity && v.cities?.name === requestedCity && (!requestedCountry || v.cities?.country === requestedCountry))
      );
      if (requestedVenue?.cities) {
        setSelectedCountry(requestedVenue.cities.country ?? 'all');
        setSelectedCity(requestedVenue.cities.name ?? 'all');
      }
    }
    
    // Extract unique countries from venues
    const uniqueCountries = [...new Set(
      venueData
        .map(v => v.cities?.country)
        .filter((c): c is string => !!c)
    )].sort();
    setCountries(uniqueCountries);
  }, [toast, requestedCityId, requestedCity, requestedCountry]);

  // Cities available under the selected country
  const availableCities = useMemo(() => {
    const filtered = selectedCountry === 'all'
      ? venues
      : venues.filter(v => v.cities?.country === selectedCountry);
    return [...new Set(
      filtered.map(v => v.cities?.name).filter((c): c is string => !!c)
    )].sort();
  }, [venues, selectedCountry]);

  // Filter venues based on selected country, city and size
  const filteredVenues = useMemo(() => {
    const matching = venues.filter(venue => {
      if (uiV2Class && !matchesVenue(venue, venueSearch)) return false;
      // Country filter
      if (selectedCountry !== 'all') {
        const venueCountry = venue.cities?.country;
        if (venueCountry !== selectedCountry) return false;
      }

      // City filter
      if (selectedCity !== 'all') {
        const venueCity = venue.cities?.name;
        if (venueCity !== selectedCity) return false;
      }

      // Size filter
      if (selectedVenueSize !== 'all') {
        const sizeFilter = VENUE_SIZE_FILTERS.find(s => s.value === selectedVenueSize);
        if (sizeFilter && venue.capacity) {
          if (venue.capacity < sizeFilter.min || venue.capacity > sizeFilter.max) return false;
        }
      }

      return true;
    });
    return uiV2Class && venueOrder !== "default" ? sortVenueCapacity(matching, venueOrder === "capacity-asc") : matching;
  }, [venues, selectedCountry, selectedCity, selectedVenueSize, venueSearch, venueOrder]);

  const resolveBand = useCallback(async (): Promise<BandRow | null> => {
    if (!profileId) {
      return null;
    }

    // Check if user is a band leader with an active band
    const { data: leaderBand, error: leaderError } = await supabase
      .from('bands')
      .select('*')
      .eq('leader_id', profileId)
      .eq('status', 'active')
      .maybeSingle();

    if (leaderError && leaderError.code !== 'PGRST116') {
      console.error('Error loading band leadership info:', leaderError);
    }

    if (leaderBand) {
      return leaderBand as BandRow;
    }

    // Check if user is a band member in an active band
    const { data: memberRecord, error: memberError } = await supabase
      .from('band_members')
      .select('band_id, bands:bands!band_members_band_id_fkey(*)')
      .eq('profile_id', profileId)
      .eq('bands.status', 'active')
      .maybeSingle();

    if (memberError && memberError.code !== 'PGRST116') {
      console.error('Error loading band membership info:', memberError);
    }

    if (memberRecord?.bands) {
      return memberRecord.bands as any;
    }

    return null;
  }, [profileId]);

  const loadUpcomingGigs = useCallback(async (bandId: string) => {
    const request = ++upcomingRequest.current;
    const requestedProfile = activeGigProfile.current;
    const isCurrent = () => request === upcomingRequest.current && requestedProfile === activeGigProfile.current;
    let lastError: GigBookingErrorLike | null = null;

    for (let attempt = 0; attempt <= UPCOMING_GIG_LOAD_RETRY_DELAYS_MS.length; attempt += 1) {
      const { data, error } = await supabase
        .from('gigs')
        .select(`
          *,
          venues:venues!gigs_venue_id_fkey (*)
        `)
        .eq('band_id', bandId)
        .in('status', ['scheduled', 'confirmed', 'in_progress', 'ready_for_completion', 'processing_outcome' as any])
        .order('scheduled_date', { ascending: true });

      if (!isCurrent()) return;
      if (!error) {
        setUpcomingGigsError(false);
        setUpcomingGigs((data ?? []) as any);
        return;
      }

      lastError = error as GigBookingErrorLike;
      console.warn('Upcoming gigs load attempt failed', {
        bandId,
        attempt: attempt + 1,
        code: lastError.code,
        message: lastError.message,
        details: lastError.details,
        hint: lastError.hint,
      });

      const retryDelay = UPCOMING_GIG_LOAD_RETRY_DELAYS_MS[attempt];
      if (retryDelay !== undefined) {
        await new Promise((resolve) => window.setTimeout(resolve, retryDelay));
      }
    }

    if (!isCurrent()) return;
    setUpcomingGigsError(true);
    console.error('Error loading gigs after retries:', lastError);
    toast({
      title: 'Unable to load gigs',
      description: 'We could not fetch your scheduled performances. Please try again.',
      variant: 'destructive',
    });
  }, [toast]);

  const updateBandLockout = useCallback(async (bandId: string) => {
    const lockout = await checkBandLockout(bandId);
    setBandLockout(lockout);
  }, []);

  const updateVenueCooldowns = useCallback(async (bandId: string, venueList: VenueRow[]) => {
    const venueIds = venueList.map(v => v.id);
    const cooldowns = await getVenueCooldowns(bandId, venueIds);
    setVenueCooldowns(cooldowns);
  }, []);

  const loadData = useCallback(async () => {
    if (!profileId) {
      return;
    }

    const requestedProfile = profileId;
    setLoading(true);
    setUpcomingGigs([]);
    setUpcomingGigsError(false);
    setBand(null);

    try {
      await loadVenues();
      const resolvedBand = await resolveBand();
      if (activeGigProfile.current !== requestedProfile) return;
      setBand(resolvedBand);

      if (resolvedBand) {
        await Promise.all([
          loadUpcomingGigs(resolvedBand.id),
          updateBandLockout(resolvedBand.id)
        ]);
      } else {
        setUpcomingGigs([]);
        setBandLockout({ isLocked: false });
        setVenueCooldowns(new Map());
      }
    } finally {
      if (activeGigProfile.current === requestedProfile) setLoading(false);
    }
  }, [profileId, loadVenues, resolveBand, loadUpcomingGigs, updateBandLockout]);

  // Initial page load should only run once the active character is known.
  useEffect(() => {
    if (isActiveProfileLoading || !profileId) {
      return;
    }

    void loadData();
  }, [isActiveProfileLoading, profileId, loadData]);

  // Refresh gig status without re-running the whole page initialisation when band state changes.
  useEffect(() => {
    if (!band?.id) {
      return;
    }

    const interval = setInterval(() => {
      void loadUpcomingGigs(band.id);
      void updateBandLockout(band.id);
    }, 10000);

    return () => clearInterval(interval);
  }, [band?.id, loadUpcomingGigs, updateBandLockout]);

  // Load venue cooldowns when band and venues are available
  useEffect(() => {
    if (band?.id && venues.length > 0) {
      updateVenueCooldowns(band.id, venues);
    }
  }, [band?.id, venues, updateVenueCooldowns]);
  
  const getNextAvailableDateForVenue = useCallback((venueId: string) => {
    const now = new Date();
    const candidateTimes: number[] = [now.getTime()];

    const venueGigTimes = upcomingGigs
      .filter((gig) => gig.venue_id === venueId)
      .map((gig) => new Date(gig.scheduled_date))
      .filter((date) => !Number.isNaN(date.getTime()))
      .map((date) => date.getTime());

    if (venueGigTimes.length) {
      const latestGigTime = Math.max(...venueGigTimes);
      const nextAfterLatest = new Date(latestGigTime);
      nextAfterLatest.setDate(nextAfterLatest.getDate() + DEFAULT_GIG_OFFSET_DAYS);
      candidateTimes.push(nextAfterLatest.getTime());
    } else {
      const defaultDate = new Date(now);
      defaultDate.setDate(defaultDate.getDate() + DEFAULT_GIG_OFFSET_DAYS);
      candidateTimes.push(defaultDate.getTime());
    }

    if (bandLockout.lockedUntil) {
      candidateTimes.push(bandLockout.lockedUntil.getTime());
    }

    // Check venue-specific cooldown
    const venueCooldown = venueCooldowns.get(venueId);
    if (venueCooldown?.isOnCooldown && venueCooldown.cooldownEndsAt) {
      candidateTimes.push(venueCooldown.cooldownEndsAt.getTime());
    }

    const target = new Date(Math.max(...candidateTimes));
    target.setHours(20, 0, 0, 0);
    return target;
  }, [upcomingGigs, bandLockout.lockedUntil, venueCooldowns]);

  const handleBookingDialogConfirm = useCallback(async ({
    setlistId,
    ticketPrice,
    selectedDate,
    selectedSlot,
    attendanceForecast,
    estimatedRevenue,
    paymentSource,
    personalTopUpMinor,
    ticketOperatorId,
    riderId,
  }: GigBookingSubmission) => {
    if (!band || !bookingVenue) return;

    if (bookingInFlight.current) return;
    bookingInFlight.current = true;
    setIsBooking(true);
    const requestId = crypto.randomUUID();
    let failedStage = 'early_validation';

    try {
      const { getSlotById } = await import('@/utils/gigSlots');
      const { checkBandLockout } = await import('@/utils/bandLockout');
      const { checkVenueCooldown } = await import('@/utils/venueCooldown');
      
      // Check band lockout
      const lockout = await checkBandLockout(band.id);
      if (lockout.isLocked) {
        toast({
          title: 'Band is busy',
          description: lockout.reason,
          variant: 'destructive'
        });
        setIsBooking(false);
        return;
      }

      // Check venue cooldown
      const venueCooldown = await checkVenueCooldown(band.id, bookingVenue.id);
      if (venueCooldown.isOnCooldown) {
        toast({
          title: 'Venue on cooldown',
          description: `You played here recently. You can book again in ${venueCooldown.daysRemaining} day${venueCooldown.daysRemaining !== 1 ? 's' : ''}.`,
          variant: 'destructive'
        });
        setIsBooking(false);
        return;
      }

      const slot = getSlotById(selectedSlot);
      if (!slot) {
        throw new Error('Invalid slot selected');
      }

      // Combine date with slot start time in the VENUE's timezone
      // so "8 PM" means 8 PM in Nashville, not 8 PM in the user's browser
      failedStage = 'atomic_rpc';
      const localDate = `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, '0')}-${String(selectedDate.getDate()).padStart(2, '0')}`;
      const args = {
        p_band_id: band.id, p_venue_id: bookingVenue.id, p_setlist_id: setlistId,
        p_local_date: localDate, p_slot: selectedSlot, p_ticket_price: ticketPrice,
        p_request_id: requestId, p_rider_id: riderId || undefined,
        p_ticket_operator_id: ticketOperatorId || undefined,
      };
      const { data, error } = paymentSource === 'personal'
        ? await (supabase as any).rpc('book_gig_with_personal_funding', {
            ...args, p_topup_minor: personalTopUpMinor ?? 0,
          })
        : await supabase.rpc('book_gig', args);
      if (error) throw error;
      const result = data as { gig?: GigRow; booking_fee?: number; scheduled_start?: string } | null;
      if (!result?.gig) throw { code: 'INVALID_RPC_RESPONSE', message: 'book_gig returned no gig' };
      const scheduledDateTime = new Date(result.scheduled_start || result.gig.scheduled_date);
      const bookingFee = result.booking_fee ?? result.gig.booking_fee ?? 0;

      // The activity feed is informational. The required member schedule blocks were
      // already created transactionally by book_gig, so feed failure cannot orphan a gig.
      void addActivity(
        'gig_booking',
        `Booked ${slot.name} at ${bookingVenue.name} for ${band.name} (booking fee: ${formatMerchCurrency(bookingFee)})`,
        bookingFee,
        {
          venue_id: bookingVenue.id,
          scheduled_date: scheduledDateTime.toISOString(),
          estimated_revenue: estimatedRevenue,
          time_slot: selectedSlot,
          attendance_forecast: attendanceForecast as any
        },
      ).catch((activityError) => {
        if (import.meta.env.DEV) console.warn('Gig booked but activity feed logging failed', { requestId, activityError });
      });

      failedStage = 'post_booking_refresh';
      await Promise.all([loadUpcomingGigs(band.id), updateBandLockout(band.id), updateVenueCooldowns(band.id, venues)]);
      const refreshedBand = await resolveBand();
      if (refreshedBand) setBand(refreshedBand);
      toast({
        title: 'Gig booked!',
        description: `${slot.name} at ${bookingVenue.name} on ${scheduledDateTime.toLocaleString()}.`,
      });
      setBookingVenue(null);
    } catch (error) {
      const supabaseError = error as GigBookingErrorLike;
      if (import.meta.env.DEV) {
        console.groupCollapsed('Gig booking database failure');
        console.error({
          context: 'book_gig',
          stage: failedStage,
          code: supabaseError.code,
          message: supabaseError.message,
          details: supabaseError.details,
          hint: supabaseError.hint,
          requestId,
        });
        console.groupEnd();
      }
      const playerError = getGigBookingPlayerError(supabaseError);
      toast({
        ...playerError,
        variant: 'destructive',
      });
    } finally {
      bookingInFlight.current = false;
      setIsBooking(false);
    }
  }, [band, bookingVenue, toast, addActivity, loadUpcomingGigs, updateBandLockout, updateVenueCooldowns, venues, resolveBand]);

  const getGigStatusConfig = useCallback((status: string) => {
    switch (status) {
      case 'in_progress':
        return {
          badgeVariant: 'default' as const,
          badgeLabel: 'Live Now',
          icon: <PlayCircle className="h-3 w-3" />,
          buttonLabel: 'Watch Live',
          buttonVariant: 'default' as const,
        };
      case 'processing_outcome':
      case 'ready_for_completion':
        return {
          badgeVariant: 'outline' as const,
          badgeLabel: 'Processing Results',
          icon: <Flag className="h-3 w-3" />,
          buttonLabel: 'Check Results',
          buttonVariant: 'default' as const,
        };
      case 'completed':
        return {
          badgeVariant: 'secondary' as const,
          badgeLabel: 'Completed',
          icon: <CheckCircle2 className="h-3 w-3" />,
          buttonLabel: 'View Report',
          buttonVariant: 'outline' as const,
        };
      default:
        return {
          badgeVariant: 'secondary' as const,
          badgeLabel: status,
          icon: <Clock className="h-3 w-3" />,
          buttonLabel: 'View Details',
          buttonVariant: 'outline' as const,
        };
    }
  }, []);

  const renderRequirements = (requirements: VenueRow['requirements']) => {
    if (!requirements || typeof requirements !== 'object') {
      return null;
    }

    const entries = Object.entries(requirements as Record<string, unknown>);
    if (!entries.length) {
      return null;
    }

    return (
      <div className="mt-3 space-y-2 text-xs text-muted-foreground">
        <p className="font-medium text-foreground">Requirements</p>
        <ul className="list-disc space-y-1 pl-4">
          {entries.map(([key, value]) => (
            <li key={key}>
              <span className="capitalize">{key.replace(/_/g, ' ')}</span>: {String(value)}
            </li>
          ))}
        </ul>
      </div>
    );
  };

  if (loading) {
    return (
      <FMPageScaffold title={t('gigs.title')} icon={Ticket} backTo="/hub/band-live">
        <div className="flex h-64 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
        </div>
      </FMPageScaffold>
    );
  }

  return (
    <FMPageScaffold
      className={uiV2Class}
      title={t('gigs.title')}
      subtitle={t('gigs.bookGig', 'Book performances, grow your fanbase, and earn rewards.')}
      backTo="/hub/band-live"
      backLabel="Back to Band & Live"
      icon={Ticket}
      headerActions={
        band ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm"><Link to="/gigs/live">Live gigs</Link></Button>
            <Badge variant="secondary" className="w-fit">
              {t('band.title', 'Managing gigs for')} {band.name}
            </Badge>
          </div>
        ) : (
          <Button asChild variant="outline" size="sm">
            <Link to="/band">{t('band.createBand')}</Link>
          </Button>
        )
      }
    >

      <BandLiveWorkflowNav current="gigs" />
      {uiV2Class && <LiveWorkspaceHeader title={band ? `${band.name} · Live performances` : "Live performances"} description="Plan the next show, prepare your band and review performance results." scene="arena" metrics={liveWorkspaceCounts(band && !upcomingGigsError && !isActiveProfileLoading ? upcomingGigs : null)} actionLabel="Browse venues" onAction={() => changeBookingTab("book")} secondaryHref="/gigs/live" secondaryLabel="Live gigs" />}
      <Tabs value={bookingTab} onValueChange={changeBookingTab} className="space-y-3">
        <SummaryTabsList label="Gig management sections" className="xl:grid-cols-4">
          <SummaryTab tab="book" title="Book a gig" icon={MapPin}
            description="Browse venues and available dates" />
          <SummaryTab tab="upcoming" title="My bookings" icon={Calendar}
            value={!band ? "No band" : upcomingGigsError || festivalAppearancesUnavailable ? "Unavailable" : festivalAppearancesLoading ? "Loading…" : upcomingGigs.length + upcomingFestivals.length}
            description="Open gigs and upcoming festival appearances" />
          <SummaryTab tab="history" title="Gig history" icon={CheckCircle}
            description="Completed shows and performance reports" />
          {(band || requestedBandId) && <SummaryTab tab="play-together" title="Play Together" icon={Users}
            description="Support opportunities and invitations" />}
        </SummaryTabsList>
        <div className="flex flex-wrap gap-2" aria-label="Other performance destinations">
          <Button asChild variant="outline" size="sm"><Link to="/festivals"><Sparkles className="mr-1 h-4 w-4" aria-hidden="true" />Festivals</Link></Button>
          {!band && <Button asChild variant="outline" size="sm"><Link to="/gigs/live"><PlayCircle className="mr-1 h-4 w-4" aria-hidden="true" />Live gigs</Link></Button>}
        </div>

        {(band || requestedBandId) && (
          <TabsContent value="play-together">
            {requestedBandId && requestedBandId !== band?.id ? (
              <p role="alert">This notification is for another band. Switch to that band’s character before responding.</p>
            ) : band && (
              linkedProposalId ? (
                <div className="space-y-4">
                  <Button variant="outline" onClick={showAllInvitations}>Back to all invitations</Button>
                  <TourProposalsPanel key={`${band.id}:${linkedProposalId}`} bandId={band.id} proposalId={linkedProposalId} />
                </div>
              ) : <SupportMarketplacePanel key={band.id} bandId={band.id} />
            )}
          </TabsContent>
        )}

        <TabsContent value="book" className={uiV2Class ? "space-y-3" : "space-y-4"}>
          {/* Performance potential Card */}
          <Card>
            <CardHeader className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Star className="h-5 w-5 text-primary" />
                Performance potential
              </CardTitle>
              <CardDescription>
                An estimate based on character skill, attributes and fame. This is not a booking or travel readiness check.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <div className="flex items-center justify-between text-sm font-medium">
                  <span>Estimated performance potential</span>
                  <span>{readinessScore}%</span>
                </div>
                <Progress aria-label="Estimated performance potential" value={readinessScore} className="mt-2 h-2" />
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm text-muted-foreground">
                <div className="flex items-center gap-2">
                  <Music className="h-4 w-4" />
                  Performance skill: {skills?.performance ?? 0}
                </div>
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4" />
                  Crowd engagement: {attributes?.crowd_engagement ?? 0}
                </div>
                <div className="flex items-center gap-2">
                  <Star className="h-4 w-4" />
                  Stage presence: {attributes?.stage_presence ?? 0}
                </div>
                <div className="flex items-center gap-2">
                  <DollarSign className="h-4 w-4" />
                  Fame: {profile?.fame ?? 0}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Venue Filters */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Filter className="h-5 w-5 text-primary" />
                Filter Venues
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-4">
                <div className="flex-1 min-w-[min(100%,200px)]">
                  <label className="text-sm font-medium mb-2 block">Country</label>
                  <Select
                    value={selectedCountry}
                    onValueChange={(val) => {
                      setSelectedCountry(val);
                      setSelectedCity('all');
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select country" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Countries</SelectItem>
                      {countries.map(country => (
                        <SelectItem key={country} value={country}>
                          {country} {country === playerCountry && '(Your Location)'}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex-1 min-w-[min(100%,200px)]">
                  <label className="text-sm font-medium mb-2 block">City</label>
                  <Select value={selectedCity} onValueChange={setSelectedCity}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select city" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Cities</SelectItem>
                      {availableCities.map(city => (
                        <SelectItem key={city} value={city}>
                          {city} {city === playerCity && '(Your City)'}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex-1 min-w-[min(100%,200px)]">
                  <label className="text-sm font-medium mb-2 block">Venue Size</label>
                  <Select value={selectedVenueSize} onValueChange={setSelectedVenueSize}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select size" />
                    </SelectTrigger>
                    <SelectContent>
                      {VENUE_SIZE_FILTERS.map(size => (
                        <SelectItem key={size.value} value={size.value}>
                          {size.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {uiV2Class && <div className="mt-3 flex flex-wrap items-end gap-2">
                <div className="min-w-[min(100%,180px)] flex-1"><label htmlFor="venue-search" className="text-xs font-medium">Find a venue</label><Input id="venue-search" value={venueSearch} onChange={e => setVenueSearch(e.target.value)} placeholder="Venue, location or type" /></div>
                <div className="min-w-[140px]"><label htmlFor="venue-order" className="text-xs font-medium">Capacity order</label><Select value={venueOrder} onValueChange={setVenueOrder}><SelectTrigger id="venue-order"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="default">Default</SelectItem><SelectItem value="capacity-asc">Smallest first</SelectItem><SelectItem value="capacity-desc">Largest first</SelectItem></SelectContent></Select></div>
                <Button variant="outline" size="sm" onClick={() => { setVenueSearch(""); setVenueOrder("default"); setSelectedCountry("all"); setSelectedCity("all"); setSelectedVenueSize("all"); }}>Clear filters</Button>
              </div>}
              <p className="text-xs text-muted-foreground mt-2">
                Showing {filteredVenues.length} of {venues.length} venues
              </p>
            </CardContent>
          </Card>

          {/* Available Venues */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <MapPin className="h-5 w-5 text-primary" />
                Available Venues
              </CardTitle>
              <CardDescription>
                Choose a venue that fits your level. We'll automatically schedule the next available slot.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {band && !hasEligibleSetlists && (
                <Alert className="mb-4">
                  <AlertTitle>No qualifying setlists yet</AlertTitle>
                  <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <span>Create a setlist with at least six songs to unlock venue bookings.</span>
                    <Button asChild size="sm">
                      <Link to="/setlists">Create setlist</Link>
                    </Button>
                  </AlertDescription>
                </Alert>
              )}
              {filteredVenues.length ? (
                <div className={uiV2Class ? "grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3" : "grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"}>
                  {filteredVenues.map((venue) => {
                    const nextSlotDate = getNextAvailableDateForVenue(venue.id);
                    const cooldownLabel = bandLockout.isLocked && bandLockout.lockedUntil
                      ? formatDistanceToNow(bandLockout.lockedUntil, { addSuffix: true })
                      : null;
                    const venueCooldown = venueCooldowns.get(venue.id);
                    const isVenueOnCooldown = venueCooldown?.isOnCooldown ?? false;

                    return (
                      <Card key={venue.id} className={`flex flex-col border-border/70 ${uiV2Class ? "rm-game-panel rounded-lg min-w-0" : "rounded-xl"} ${isVenueOnCooldown ? 'opacity-75' : ''}`}>
                        <CardHeader className={uiV2Class ? "space-y-2 p-3" : "space-y-2"}>
                          <div className="flex items-start justify-between gap-2">
                            {uiV2Class && <ArtworkFrame format="tile" scene={venueScene(venue.venue_type)} sizes="66px" className="w-[66px] shrink-0 rounded-sm" />}
                            <div className="min-w-0">
                              <CardTitle className={uiV2Class ? "text-base break-words" : "text-lg break-words"}>{venue.name}</CardTitle>
                              {(venue.location || venue.cities?.name) ? (
                                <CardDescription className="flex items-center gap-1">
                                  <MapPin className="h-3 w-3" />
                                  {venue.cities?.name && venue.cities?.country 
                                    ? `${venue.cities.name}, ${venue.cities.country}`
                                    : venue.location}
                                </CardDescription>
                              ) : null}
                            </div>
                            <Badge variant="outline" className="shrink-0">Prestige {venue.prestige_level ?? 'N/A'}</Badge>
                          </div>
                          <div className="grid grid-cols-2 gap-3 text-xs text-muted-foreground">
                            <div className="flex items-center gap-1">
                              <Users className="h-3 w-3" />
                              Capacity {venue.capacity ?? '—'}
                            </div>
                            <div className="flex items-center gap-1">
                              <DollarSign className="h-3 w-3" />
                              Base pay {(uiV2Class ? venue.base_payment != null : !!venue.base_payment) ? `${venue.base_payment?.toLocaleString()}` : 'TBD'}
                            </div>
                            <div className="flex items-center gap-1">
                              <Music className="h-3 w-3" />
                              {venue.venue_type ? venue.venue_type.replace(/_/g, ' ') : 'Concert'}
                            </div>
                            <div className="flex items-center gap-1">
                              <Calendar className="h-3 w-3" />
                              Next slot {nextSlotDate.toLocaleDateString()}
                            </div>
                          </div>
                          {isVenueOnCooldown && venueCooldown && (
                            <div className="flex items-center gap-1 text-xs text-amber-600 bg-amber-500/10 p-2 rounded">
                              <Clock className="h-3 w-3" />
                              Venue cooldown: {venueCooldown.daysRemaining} day{venueCooldown.daysRemaining !== 1 ? 's' : ''} remaining ({VENUE_COOLDOWN_DAYS_EXPORT} day minimum between gigs)
                            </div>
                          )}
                          {bandLockout.isLocked && !isVenueOnCooldown && (
                            <div className="flex items-center gap-1 text-xs text-amber-600">
                              <Clock className="h-3 w-3" />
                              Band cooldown ends {cooldownLabel ?? 'soon'}
                            </div>
                          )}
                          {renderRequirements(venue.requirements)}
                        </CardHeader>
                        <CardContent className={uiV2Class ? "mt-auto p-3 pt-0" : "mt-auto"}>
                          <Button
                            className="w-full min-h-11"
                            size="sm"
                            onClick={() => setBookingVenue(venue)}
                            disabled={!band || isBooking || bandLockout.isLocked || isVenueOnCooldown || !hasEligibleSetlists}
                          >
                            {isVenueOnCooldown ? 'On Cooldown' : 'Book Gig'}
                          </Button>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                  No venues match your current filters. Try adjusting your filters above.
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="upcoming" className="space-y-3">
          <GigLocationWarning />
          <section aria-label="Gig preparation" className="space-y-2">
            <h2 className="text-base font-semibold">Prepare for your next show</h2>
            <p className="text-xs text-muted-foreground">Review each requirement. These links do not confirm readiness.</p>
            <OverviewGrid>
              <OverviewPanel title="Setlist" icon={Music} to="/setlists" description="Review songs and running order" />
              <OverviewPanel title="Rehearsals" icon={Users} to="/rehearsals" description="Review practice and attendance" />
              <OverviewPanel title="Equipment & crew" icon={Ticket} to="/band-crew" description="Review production requirements" />
              <OverviewPanel title="Travel" icon={MapPin} to="/travel" description="Review your travel plans" />
              {uiV2Class && <OverviewPanel title="Band availability" icon={Users} to="/band" description="Review line-up and member availability" />}
              {uiV2Class && <OverviewPanel title="Stage equipment" icon={Music} to="/stage-equipment" description="Review instruments and stage gear" />}
            </OverviewGrid>
          </section>
          <Card>
            <CardHeader className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Calendar className="h-5 w-5 text-primary" />
                    Upcoming Gigs
                  </CardTitle>
                  <CardDescription>
                    Manage club gigs and confirmed Festival appearances in one place.
                  </CardDescription>
                </div>
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={() => { if (band?.id) void loadUpcomingGigs(band.id); void refetchFestivalAppearances(); }}
                >
                  <RefreshCw className="h-4 w-4 mr-1" />
                  Refresh
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {upcomingGigsError && <Alert className="mb-3"><AlertTitle>Gig bookings could not be refreshed</AlertTitle><AlertDescription>Previously loaded bookings may be out of date. Use Refresh to try again.</AlertDescription></Alert>}
              {festivalAppearancesUnavailable && (
                <Alert className="mb-4 border-amber-500/50 bg-amber-500/5">
                  <AlertTitle>Festival bookings could not be loaded</AlertTitle>
                  <AlertDescription className="mt-1 flex flex-wrap items-center justify-between gap-2">
                    <span>Ordinary gigs are still shown, but confirmed Festival appearances may be missing.</span>
                    <Button size="sm" variant="outline" onClick={() => void refetchFestivalAppearances()}>
                      <RefreshCw className="mr-1 h-4 w-4" /> Retry Festivals
                    </Button>
                  </AlertDescription>
                </Alert>
              )}
              {band ? (
                <div className="space-y-4">
                  {festivalAppearancesLoading && <p role="status" className="text-sm text-muted-foreground">Checking festival bookings…</p>}
                  {!festivalAppearancesUnavailable && upcomingFestivals.map((appearance) => (
                    <div
                      key={appearance.bookingId}
                      className={`relative overflow-hidden rounded-xl border p-4 ${FESTIVAL_APPEARANCE_HIGHLIGHT}`}
                    >
                      <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-fuchsia-400/10 blur-2xl" aria-hidden="true" />
                      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <Sparkles className="h-5 w-5 text-fuchsia-600 dark:text-fuchsia-300" aria-hidden="true" />
                            <span className="text-lg font-bold">{appearance.festivalName}</span>
                            <Badge className="border-fuchsia-300/70 bg-fuchsia-500/20 font-bold text-fuchsia-800 hover:bg-fuchsia-500/20 dark:text-fuchsia-100" variant="outline">
                              ✦ FESTIVAL
                            </Badge>
                            <Badge variant="secondary" className="capitalize">
                              {appearance.festivalStatus === 'live' ? 'Festival underway' : appearance.bookingStatus.replace(/_/g, ' ')}
                            </Badge>
                          </div>
                          <p className="text-sm font-medium">{appearance.bandName} · {appearance.billingPosition.replace(/_/g, ' ')}</p>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                            <span className="flex items-center gap-1"><Calendar className="h-4 w-4" />{format(localFestivalDate(appearance.festivalDate), 'EEE, d MMM yyyy')}</span>
                            <span className="flex items-center gap-1"><Clock className="h-4 w-4" />
                              {formatFestivalSetTime(appearance)}
                            </span>
                            {appearance.stageName && <span className="flex items-center gap-1"><Music className="h-4 w-4" />{appearance.stageName}</span>}
                            {appearance.cityName && <span className="flex items-center gap-1"><MapPin className="h-4 w-4" />{appearance.cityName}</span>}
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col">
                          <Button asChild size="sm" className="bg-fuchsia-600 text-white hover:bg-fuchsia-700">
                            <Link to={appearanceDetailHref(appearance)}>Festival details</Link>
                          </Button>
                          <Button asChild size="sm" variant="outline" className="border-fuchsia-400/50 bg-background/50">
                            <Link to="/festival-opportunities">Manage or cancel booking</Link>
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                  {upcomingGigs.length ? (
                    [...upcomingGigs].sort((a, b) => Number(["in_progress", "ready_for_completion", "processing_outcome"].includes(b.status ?? "")) - Number(["in_progress", "ready_for_completion", "processing_outcome"].includes(a.status ?? "")) || Date.parse(a.scheduled_date) - Date.parse(b.scheduled_date)).map((gig) => {
                      const venue = gig.venues;
                      const scheduledDate = new Date(gig.scheduled_date);
                      const status = gig.status ?? 'scheduled';
                      const statusConfig = getGigStatusConfig(gigDisplayStatus(gig as typeof gig & { scheduled_end?: string; result_ready_at?: string }));

                      return (
                        <div
                          key={gig.id}
                          className={uiV2Class ? "rm-game-panel flex min-w-0 flex-wrap items-start gap-3 rounded-lg border bg-card p-3" : "flex flex-col gap-3 rounded-lg border border-border bg-muted/20 p-4 sm:flex-row sm:items-start sm:justify-between"}
                        >
                          {uiV2Class && <ArtworkFrame format="tile" scene={venueScene(venue?.venue_type)} sizes="96px" className="w-24 shrink-0 rounded-sm" />}
                          <div className="space-y-2 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-sm font-semibold break-words">
                              <Music className="h-4 w-4 text-primary" />
                              {venue?.name ?? 'Unassigned Venue'}
                              {gig.time_slot && (
                                <Badge variant={getSlotBadgeVariant(gig.time_slot)}>
                                  {getSlotById(gig.time_slot)?.name || gig.time_slot}
                                </Badge>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                              <Calendar className="h-4 w-4" />
                              {scheduledDate.toLocaleDateString()}
                            </div>
                            {gig.slot_start_time && gig.slot_end_time && (
                              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                <Clock className="h-4 w-4" />
                                {gig.slot_start_time} - {gig.slot_end_time}
                              </div>
                            )}
                            {venue?.location ? (
                              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                <MapPin className="h-4 w-4" />
                                {venue.location}
                              </div>
                            ) : null}
                            
                            {/* Ticket Sales Display - Prominent */}
                            {(gig.status === 'scheduled' || gig.status === 'confirmed') && gig.tickets_sold != null && gig.predicted_tickets != null && !!venue?.capacity && (
                              <div className={uiV2Class ? "mt-2" : "mt-3 p-3 bg-card rounded-lg border"}>
                                {!uiV2Class && <div className="flex items-center gap-2 text-sm font-medium mb-2">
                                  <Ticket className="h-4 w-4 text-primary" />
                                  Ticket Sales
                                </div>}
                                <TicketSalesDisplay
                                  ticketsSold={gig.tickets_sold ?? 0}
                                  predictedTickets={gig.predicted_tickets}
                                  venueCapacity={venue.capacity}
                                />
                              </div>
                            )}
                          </div>
                          <div className="flex flex-col gap-2 sm:items-end">
                            <Badge variant={statusConfig.badgeVariant} className="flex items-center gap-1 capitalize w-fit">
                              {statusConfig.icon}
                              {statusConfig.badgeLabel}
                            </Badge>
                            <Button
                              size="sm"
                              variant={statusConfig.buttonVariant}
                              onClick={() => navigate(`/gigs/perform/${gig.id}`)}
                            >
                              {statusConfig.buttonLabel}
                            </Button>
                            {(status === 'scheduled' || status === 'confirmed') && scheduledDate.getTime() > Date.now() && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                disabled={upcomingGigsError}
                                onClick={() => setCancellingGig(gig)}
                              >
                                <XCircle className="mr-1 h-3.5 w-3.5" />
                                Cancel show
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  ) : !upcomingFestivals.length && !upcomingGigsError && !festivalAppearancesUnavailable && !festivalAppearancesLoading ? (
                    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                      <CheckCircle className="h-5 w-5 text-primary" />
                      No gigs or festivals scheduled yet. Book a venue or apply to perform at a Festival.
                      <Button size="sm" className="mt-2" onClick={() => changeBookingTab("book")}>Browse venues</Button>
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                  Join or create a band to start booking gigs.
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history">
          {band ? (
            <div className="space-y-4">
              {pastFestivals.length > 0 && (
                <Card className="border-fuchsia-400/50 shadow-[0_0_20px_rgba(217,70,239,0.10)]">
                  <CardHeader><CardTitle className="flex items-center gap-2"><Sparkles className="h-5 w-5 text-fuchsia-500" />Festival appearances</CardTitle></CardHeader>
                  <CardContent className="space-y-2">
                    {pastFestivals.map((appearance) => (
                      <div key={appearance.bookingId}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-fuchsia-400/40 bg-fuchsia-500/5 p-3">
                        <Link to={appearanceDetailHref(appearance)} className="flex flex-1 flex-wrap items-center justify-between gap-2 hover:underline">
                          <span className="font-semibold">{appearance.festivalName}</span>
                          <span className="text-sm text-muted-foreground">{format(localFestivalDate(appearance.festivalDate), 'd MMM yyyy')} · {appearance.bandName}</span>
                        </Link>
                        <Button asChild size="sm" variant="outline">
                          <Link to="/festival-opportunities">Manage or cancel booking</Link>
                        </Button>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
              <GigHistoryTab bandId={band.id} />
            </div>
          ) : (
            <Card>
              <CardContent className="pt-6">
                <p className="text-center text-muted-foreground">Join or create a band to view gig history</p>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      {bookingVenue && setlists && band && (
        <GigBookingDialog
          venue={bookingVenue}
          band={band}
          setlists={bookingSetlists}
          onConfirm={handleBookingDialogConfirm}
          onClose={() => setBookingVenue(null)}
          isBooking={isBooking}
          initialDate={getNextAvailableDateForVenue(bookingVenue.id)}
        />
      )}

      <GigCancellationDialog
        gig={cancellingGig ? {
          id: cancellingGig.id,
          venueName: cancellingGig.venues?.name ?? 'Unknown venue',
          scheduledDate: cancellingGig.scheduled_date,
        } : null}
        onClose={() => setCancellingGig(null)}
        onCancelled={async () => {
          if (!band?.id) return;
          await Promise.all([
            loadUpcomingGigs(band.id),
            updateBandLockout(band.id),
            updateVenueCooldowns(band.id, venues),
          ]);
          const refreshedBand = await resolveBand();
          if (refreshedBand) setBand(refreshedBand);
        }}
      />
    </FMPageScaffold>
  );
};

export default GigBooking;
