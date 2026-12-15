import { sampleAdaptiveQuality, type AdaptiveQualityState } from "../engine/AdaptiveQuality";
import { GigEntryLoading } from "../GigEntryLoading";
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { resolveVenueProfile } from '@/features/gig-demo-3d/venueProfile';
import { ConcertScene } from '@/features/gig-demo-3d/ConcertScene';
import type { MerchCrowdSignal } from '@/features/gig-demo-3d/liveTypes';
import { DEFAULT_SETTINGS, type CameraShot, type DemoSettings } from '@/features/gig-demo-3d/config';
import { useGigPlayerModels, type GigPlayerModelsData } from '@/features/player-model/usePlayerModel';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import type { PlayerAppearance } from '@/features/player-model/appearance';
import type { ResolvedEquippedClothing } from '@/features/clothing-preview/equippedClothing';
import type { ResolvedTattooVisual } from '@/features/player-model/tattoos';
import type { ResolvedInstrumentSkinVisual } from '@/features/instrument-skins/instrumentSkin';
import type { LuthieryInstrumentVisual } from '@/features/luthiery/luthieryInstrument';
import type { TotpCameraShot, TotpStageKey } from '@/features/top-of-the-pops/broadcastProfile';
import { resolveTotpPresenter, totpVariantLabel } from '@/features/top-of-the-pops/presenters';
import { totpAudienceChoreography } from '@/features/top-of-the-pops/studioAudience';
import type { GigViewerReplay } from '../../events/types';
import type { GigExperienceDTO } from '../../types';
import type { DerivedPlaybackState } from '../engine/PlaybackController';
import type { CrowdTuningOptions } from '../engine/CrowdTuning';
import type { GigViewerCameraMode } from '../engine/CameraDirector';
import type { PerformanceTier } from '../engine/ViewerDiagnostics';
import { buildStagePlan, concertFrame, concertOptions, type ConcertPresentationMode } from './presentation';

const EMPTY_APPEARANCES: Record<string, PlayerAppearance> = {};
const EMPTY_RICH_CLOTHING: Record<string, ResolvedEquippedClothing[]> = {};
const EMPTY_TATTOOS: Record<string, ResolvedTattooVisual[]> = {};
const EMPTY_INSTRUMENT_SKINS: Record<string, ResolvedInstrumentSkinVisual[]> = {};
const EMPTY_LUTHIERY_INSTRUMENTS: Record<string, LuthieryInstrumentVisual[]> = {};
const CAMERAS: Record<GigViewerCameraMode, CameraShot> = {
  venue_wide: 'front', stage_focus: 'band_medium', auto: 'director', drums: 'drums', band_pov: 'stage',
  lead_close: 'lead_close', pit_view: 'side_pit', crane_view: 'crane',
};
const TOTP_CAMERAS: Record<TotpCameraShot, CameraShot> = {
  presenter_wide: 'tv_presenter_wide', presenter_close: 'tv_presenter_close', crane_sweep: 'tv_crane', studio_master: 'front',
  lead_close: 'tv_lead_close', lead_medium: 'tv_lead_medium', instrument_close: 'tv_instrument_left', drummer_close: 'tv_drummer_close', side_tracking: 'tv_tracking',
  low_angle: 'tv_low_angle', audience_reverse: 'tv_audience_reverse', audience_dance: 'tv_audience_reverse', overhead: 'tv_overhead',
  push_in: 'tv_push_in', pull_back: 'tv_pull_back', finale_wide: 'tv_crane',
  instrument_right: 'tv_instrument_right', band_two: 'tv_band_two', orbit: 'tv_orbit',
};

export default function GigStage3D({ replay, experience, playbackState, reducedMotion, cameraMode, tier, archetype, tuning, pyrotechnics, pyroIntensity, presentationMode = 'gig', totpCameraShot, totpShotProgress = 0, totpStage = 'main_stage', totpPresenterKey = 'alex_rayne', totpShowVariant = 'regular', totpAudienceReaction = 0, totpCueType = 'performance', totpMonitorPrimary = null, totpMonitorSecondary = null, playerModelsSnapshot = null, merchCrowdSignalSnapshot = null, immersive = false, adaptiveQuality = false, onStageReady, onRecoverLowQuality, onTextMode, onOpenReport }: {
  replay: GigViewerReplay; experience: GigExperienceDTO | null; playbackState: DerivedPlaybackState;
  reducedMotion: boolean; cameraMode: GigViewerCameraMode; tier: PerformanceTier; archetype: string;
  tuning: CrowdTuningOptions; pyrotechnics: boolean; pyroIntensity: number;
  presentationMode?: ConcertPresentationMode; totpCameraShot?: TotpCameraShot | null; totpShotProgress?: number; totpStage?: TotpStageKey;
  totpPresenterKey?: string | null; totpShowVariant?: string | null; totpAudienceReaction?: number | null; totpCueType?: 'presenter' | 'graphic' | 'performance' | 'audience'; totpMonitorPrimary?: string | null; totpMonitorSecondary?: string | null;
  /** Frozen render-only performer models, used by historical broadcasts instead of current player cosmetics. */
  playerModelsSnapshot?: GigPlayerModelsData | null;
  merchCrowdSignalSnapshot?: MerchCrowdSignal | null;
  immersive?: boolean;
  adaptiveQuality?: boolean;
  onStageReady?: (ready: boolean) => void;
  onRecoverLowQuality?: () => void;
  onTextMode?: () => void;
  onOpenReport?: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null), renderer = useRef<ConcertScene | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading'), [message, setMessage] = useState(''), [attempt, setAttempt] = useState(0);
  const [adaptiveTier, setAdaptiveTier] = useState<PerformanceTier>(tier);
  const qualitySample = useRef<AdaptiveQualityState>({ tier, slowSamples: 0 });
  const effectiveTier = adaptiveQuality ? adaptiveTier : tier;
  useEffect(() => { qualitySample.current = { tier, slowSamples: 0 }; setAdaptiveTier(tier); }, [tier, adaptiveQuality, replay.id]);
  const sampling = useRef(false);
  sampling.current = adaptiveQuality && playbackState.isPlaying && status === 'ready';
  const plan = useMemo(() => buildStagePlan(replay, experience), [replay, experience]);
  const frozenPlayerModels = playerModelsSnapshot ?? replay.playerModelsSnapshot ?? null;
  const livePlayerModels = useGigPlayerModels(frozenPlayerModels ? [] : plan.entities.flatMap(p => p.profileId ? [p.profileId] : []));
  const resolvedPlayerModels = frozenPlayerModels ?? livePlayerModels.data ?? null;
  const merchCrowdSignal = useQuery({
    queryKey: ['gig-merch-crowd-signal', experience?.gig.id],
    enabled: !!experience?.gig.id && !frozenPlayerModels && !merchCrowdSignalSnapshot,
    queryFn: async () => {
      // This RPC is newer than the generated Supabase client types.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any).rpc('get_gig_merch_crowd_signal', { p_gig_id: experience!.gig.id });
      if (error) throw error;
      const row = data?.[0];
      return row ? { designId: row.design_id, fameScore: row.fame_score, merchPopularityScore: row.merch_popularity_score, onSale: row.on_sale } : null;
    },
    staleTime: 5 * 60_000,
  });
  const options = useMemo(() => {
    const base = concertOptions(
      plan,
      resolvedPlayerModels?.appearances ?? EMPTY_APPEARANCES,
      replay,
      experience,
      archetype,
      resolvedPlayerModels?.richClothing ?? EMPTY_RICH_CLOTHING,
      presentationMode,
      totpStage,
      resolvedPlayerModels?.tattoos ?? EMPTY_TATTOOS,
      resolvedPlayerModels?.instrumentSkins ?? EMPTY_INSTRUMENT_SKINS,
      resolvedPlayerModels?.merchWearables ?? {},
      replay.luthieryInstruments
        ? Object.fromEntries(Object.entries(replay.luthieryInstruments).map(([profileId, visual]) => [profileId, [visual]]))
        : resolvedPlayerModels?.luthieryInstruments ?? EMPTY_LUTHIERY_INSTRUMENTS,
    );
    base.merchCrowdSignal = merchCrowdSignalSnapshot ?? merchCrowdSignal.data ?? null;
    if (presentationMode !== 'totp') return base;
    return {
      ...base,
      venue: { ...base.venue, presenterKey: totpPresenterKey ?? 'alex_rayne', showVariant: totpShowVariant ?? 'regular' },
      television: { presenterKey: totpPresenterKey ?? 'alex_rayne', showVariant: totpShowVariant ?? 'regular', stageKey: totpStage },
    };
  }, [plan, resolvedPlayerModels, replay, experience, archetype, presentationMode, totpStage, totpPresenterKey, totpShowVariant, merchCrowdSignal.data, merchCrowdSignalSnapshot]);
  const optionsKey = JSON.stringify(options);
  const venueProfile = resolveVenueProfile(options.venue);
  const baseFrame = concertFrame(plan, replay, experience, playbackState, reducedMotion, tuning, options.venue, presentationMode, totpStage);
  const frame = presentationMode === 'totp'
    ? {
        ...baseFrame,
        crowd: Math.max(.9, baseFrame.crowd),
        crowdReaction: reducedMotion
          ? 'still'
          : totpCueType === 'audience'
            ? 'tv_roaring'
            : totpCueType === 'presenter'
              ? 'tv_warm'
              : totpAudienceChoreography(Number(totpAudienceReaction ?? 0)),
      }
    : baseFrame;
  const resolvedCamera: CameraShot = presentationMode === 'totp' && totpCameraShot ? TOTP_CAMERAS[totpCameraShot] : CAMERAS[cameraMode];
  const totpEnergy = presentationMode === 'totp'
    ? Math.min(1, frame.energy + (totpCueType === 'audience' ? .14 : totpCueType === 'performance' ? .07 : 0))
    : frame.energy;
  const totpLook = presentationMode !== 'totp'
    ? frame.look
    : totpStage === 'rock_stage'
      ? 'amber'
      : totpStage === 'stage_b'
        ? 'encore'
        : totpStage === 'studio_floor'
          ? 'encore'
          : 'electric';
  const settings: DemoSettings = { ...DEFAULT_SETTINGS, playing: playbackState.isPlaying, camera: reducedMotion && presentationMode === 'totp' ? 'front' : resolvedCamera, televisionShotProgress: totpShotProgress, reducedMotion, quality: effectiveTier === 'high' ? 'high' : effectiveTier === 'low' ? 'low' : 'balanced', look: totpLook, energy: totpEnergy, crowd: frame.crowd, haze: effectiveTier !== 'low' };
  const latest = useRef({ settings, frame, pyrotechnics, pyroIntensity, tuning }); latest.current = { settings, frame, pyrotechnics, pyroIntensity, tuning };
  const waiting = !frozenPlayerModels && livePlayerModels.isFetching && !livePlayerModels.data && !livePlayerModels.isError;

  useEffect(() => {
    onStageReady?.(status === "ready" && !waiting);
  }, [status, waiting, onStageReady]);

  useEffect(() => {
    if (!canvas.current || waiting) return;
    let alive = true;
    onStageReady?.(false);
    setStatus('loading'); setMessage('');
    const watchdog = window.setTimeout(() => { if (alive) { setStatus('error'); setMessage('The stage is taking longer than expected. Try again or continue without graphics.'); } }, 20000);
    try {
      const scene = new ConcertScene(canvas.current, latest.current.settings, stats => {
        if (!alive) return;
        const next = sampleAdaptiveQuality(qualitySample.current, stats.fps, sampling.current && document.visibilityState === 'visible');
        if (next.tier !== qualitySample.current.tier) setAdaptiveTier(next.tier);
        qualitySample.current = next;
      }, (state, error) => { if (alive) { if (state !== 'loading') window.clearTimeout(watchdog); setStatus(state); setMessage(error ?? ''); } }, options);
      renderer.current = scene; scene.setFrame(latest.current.frame); scene.setEffects(latest.current.pyrotechnics, latest.current.pyroIntensity); scene.setCrowdTuning(latest.current.tuning); scene.setTelevisionMonitorContent(totpMonitorPrimary, totpMonitorSecondary, totpCueType);
    } catch { window.clearTimeout(watchdog); setStatus('error'); setMessage('3D graphics could not start on this device. Try again or use the timeline and playback controls below.'); }
    return () => { alive = false; window.clearTimeout(watchdog); renderer.current?.destroy(); renderer.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [optionsKey, attempt, waiting]);

  useEffect(() => { renderer.current?.setSettings(settings); renderer.current?.setFrame(frame); renderer.current?.setEffects(pyrotechnics, pyroIntensity); renderer.current?.setCrowdTuning(tuning); });
  useEffect(() => { renderer.current?.setTelevisionMonitorContent(totpMonitorPrimary, totpMonitorSecondary, totpCueType); }, [totpCueType, totpMonitorPrimary, totpMonitorSecondary]);

  const isTotp = presentationMode === 'totp';
  const presenter = resolveTotpPresenter(totpPresenterKey);
  const variantLabel = totpVariantLabel(totpShowVariant);
  const venueLabel = isTotp ? 'RockMundo Television Centre · London' : experience?.gig.venue.name ?? 'Live performance';
  const ariaLabel = isTotp
    ? `Top of the Pops television performance presented by ${presenter.displayName} on ${totpStage.replaceAll('_', ' ')}. ${plan.entities.map(p => `${p.displayName}, ${p.roleLabel}`).join('; ')}.`
    : `3D performance at ${experience?.gig.venue.name ?? 'the venue'}. ${plan.entities.map(p => `${p.displayName}, ${p.roleLabel}`).join('; ')}. Use the timeline for commentary.`;

  return <div className="relative h-full min-h-0 w-full bg-slate-950" data-renderer="three" data-renderer-status={status} data-effective-quality={effectiveTier} data-presentation-mode={presentationMode} data-totp-camera-shot={totpCameraShot ?? undefined} data-totp-stage={isTotp ? totpStage : undefined} data-totp-presenter={isTotp ? presenter.key : undefined} data-totp-show-variant={isTotp ? totpShowVariant ?? 'regular' : undefined} data-totp-audience-choreography={isTotp ? frame.crowdReaction : undefined} data-player-model-source={playerModelsSnapshot ? 'snapshot' : 'live'}>
    <canvas ref={canvas} className={`block h-full min-h-0 w-full ${immersive && !reducedMotion ? "motion-safe:transition-opacity motion-safe:duration-500" : ""} ${immersive && (status !== "ready" || waiting) ? "opacity-0" : "opacity-100"}`} role="img" aria-label={ariaLabel} />
    {!isTotp && <div className="pointer-events-none absolute inset-x-4 top-4 flex items-start justify-between gap-3 text-xs text-white/80" aria-hidden="true">
      <span className="rounded bg-black/40 px-3 py-2 backdrop-blur">{venueLabel}</span>
      <span className="rounded bg-black/40 px-3 py-2">{`${venueProfile.label}${options.venue.capacity && options.venue.capacity > 0 ? ` · ${options.venue.capacity.toLocaleString()} capacity` : ''}`}</span>
    </div>}
    {immersive && status !== 'error' && (status !== 'ready' || waiting) ? <GigEntryLoading fullscreen={false} reducedMotion={reducedMotion} venueName={venueLabel} venueType={experience?.gig.venue.type} capacity={experience?.gig.venue.capacity} stage={waiting ? 'Preparing performer appearances' : 'Preparing stage graphics'} /> : (status !== 'ready' || waiting) && <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/95 p-8 text-center text-slate-100" role={status === 'error' ? 'alert' : 'status'}>
      <strong className="text-lg">{status === 'error' ? 'The stage could not load' : isTotp ? `Preparing ${presenter.displayName}'s television studio` : 'Setting the stage'}</strong>
      <p className="max-w-md text-sm text-slate-300">{status === 'error' ? message : isTotp ? 'Loading the performers, outfits, tattoos, studio lights, cameras and audience…' : 'Loading the performers, outfits, tattoos, lighting and venue materials…'}</p>
      {status === 'error' && <div className="flex flex-wrap justify-center gap-2"><button className="rounded-lg bg-cyan-300 px-5 py-2 font-semibold text-slate-950" onClick={() => setAttempt(n => n + 1)}>Retry 3D stage</button>{onRecoverLowQuality && tier !== 'low' && <button className="rounded-lg border px-4 py-2" onClick={() => { onRecoverLowQuality(); setAttempt(n => n + 1); }}>Try low graphics</button>}{onTextMode && <button className="rounded-lg border px-4 py-2" onClick={onTextMode}>Continue with audio and commentary</button>}{onOpenReport && <button className="rounded-lg border px-4 py-2" onClick={onOpenReport}>View report</button>}</div>}
    </div>}
    {!frozenPlayerModels && livePlayerModels.isError && <div role="status" className="absolute bottom-3 left-3 right-3 rounded bg-slate-950/90 p-2 text-xs text-slate-200">Saved character visuals could not load; starter models are shown. <button className="underline" onClick={() => void livePlayerModels.refetch()}>Reload character visuals</button></div>}
    {status === 'ready' && !livePlayerModels.isError && !isTotp && !immersive && <Link to="/avatar-designer" className="absolute bottom-3 right-3 rounded bg-black/60 px-3 py-2 text-xs text-white hover:bg-black/80">Edit my stage model</Link>}
  </div>;
}