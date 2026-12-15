import { useEffect, useRef, useState } from 'react';
import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Musician } from '@/features/gig-demo-3d/performers';
import type { InstrumentId } from '@/features/gig-demo-3d/instrumentCatalog';
import type { StageRole } from '@/features/gig-demo-3d/liveTypes';
import type { ResolvedEquippedClothing } from '@/features/clothing-preview/equippedClothing';
import { STYLES, modelFile, type PlayerAppearance } from './appearance';
import { assemblePlayerModel, disposeModel, loadModelLibrary, type ModelLibrary, type PlayerModelPresentation } from './model';
import { visibleTattoosForPresentation, type ResolvedTattooVisual } from './tattoos';
import type { ResolvedMerchWearable } from './merchWearables';
import type { LuthieryInstrumentVisual } from '@/features/luthiery/luthieryInstrument';
import { avatarQualityProfile, recommendedAvatarPreviewQuality, type AvatarVisualQuality } from './avatarVisualQuality';

const EMPTY_CLOTHING: ResolvedEquippedClothing[] = [];
const EMPTY_TATTOOS: ResolvedTattooVisual[] = [];

type TattooCameraPreset = 'neck' | 'torsoFront' | 'torsoBack' | 'leftArm' | 'rightArm' | 'legs';

interface PreviewApi {
  replace: (appearance: PlayerAppearance, role: StageRole, instrument?: InstrumentId, richClothing?: ResolvedEquippedClothing[], tattoos?: ResolvedTattooVisual[], presentation?: PlayerModelPresentation, merchWearable?: ResolvedMerchWearable | null, luthieryInstrument?: LuthieryInstrumentVisual | null) => void;
  rotate: (angle: number) => void;
  zoom: (factor: number) => void;
  reset: () => void;
  focusHead: () => void;
  focusTattoo: (preset: TattooCameraPreset) => void;
}
export function PlayerModelPreview({ appearance, role = 'other', instrument, richClothing = EMPTY_CLOTHING, tattoos = EMPTY_TATTOOS, presentation = 'stage', merchWearable = null, luthieryInstrument = null, onCanvasReady, transparentCapture = false }: { appearance: PlayerAppearance; role?: StageRole; instrument?: InstrumentId; richClothing?: ResolvedEquippedClothing[]; tattoos?: ResolvedTattooVisual[]; presentation?: PlayerModelPresentation; merchWearable?: ResolvedMerchWearable | null; luthieryInstrument?: LuthieryInstrumentVisual | null; onCanvasReady?: (canvas: HTMLCanvasElement) => void; transparentCapture?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null), api = useRef<PreviewApi | null>(null), onCanvasReadyRef = useRef(onCanvasReady), latest = useRef({ appearance, role, instrument, richClothing, tattoos, presentation, merchWearable, luthieryInstrument }); latest.current = { appearance, role, instrument, richClothing, tattoos, presentation, merchWearable, luthieryInstrument };
  useEffect(() => { onCanvasReadyRef.current = onCanvasReady; }, [onCanvasReady]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading'), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!canvas.current) return;
    let alive = true, contextLost = false, raf = 0, seconds = 0, last = 0, actor: Musician | null = null, equipment: T.Group | null = null, library: ModelLibrary | null = null;
    let renderer: T.WebGLRenderer | undefined, environment: T.WebGLRenderTarget | undefined, controls: OrbitControls | undefined, observer: ResizeObserver | undefined;
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(35, 1, .05, 30), element = canvas.current;
    const visualQuality: AvatarVisualQuality = recommendedAvatarPreviewQuality();
    const qualityProfile = avatarQualityProfile(visualQuality);
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onLost = (event: Event) => { event.preventDefault(); contextLost = true; cancelAnimationFrame(raf); if (alive) setStatus('error'); };
    const onVisibility = () => { cancelAnimationFrame(raf); last = 0; if (!document.hidden && alive && !contextLost) raf = requestAnimationFrame(frame); };
    const frame = (now: number) => {
      if (!alive || contextLost || document.hidden) return;
      seconds += last ? Math.min(.05, (now - last) / 1000) : 0; last = now;
      actor?.update(seconds, .55, motion.matches); controls?.update(); renderer?.render(scene, camera); raf = requestAnimationFrame(frame);
    };
    setStatus('loading');
    try {
      renderer = new T.WebGLRenderer({ canvas: element, antialias: true, alpha: transparentCapture, preserveDrawingBuffer: transparentCapture, powerPreference: 'high-performance' });
      renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.3; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
      scene.background = transparentCapture ? null : new T.Color('#101823'); scene.fog = transparentCapture ? null : new T.Fog('#101823', 5, 12);
      const pmrem = new T.PMREMGenerator(renderer), room = new RoomEnvironment(); environment = pmrem.fromScene(room, .04); scene.environment = environment.texture; room.dispose(); pmrem.dispose();
      scene.add(new T.HemisphereLight('#cad9f0', '#253044', 1.4));
      const key = new T.SpotLight('#ffe6cd', 46, 15, .68, .72, 1.45);
      key.position.set(-2.5, 4.5, 4);
      key.target.position.set(0, 1, 0);
      key.castShadow = true;
      key.shadow.mapSize.set(qualityProfile.shadowMapSize, qualityProfile.shadowMapSize);
      key.shadow.normalBias = .018;
      key.shadow.bias = -.00008;
      scene.add(key, key.target);
      const rim = new T.DirectionalLight('#58c8f4', 2.2); rim.position.set(2, 3, -2); scene.add(rim);
      const warm = new T.DirectionalLight('#d784bc', 1.1); warm.position.set(-3, 2, -1); scene.add(warm);
      const faceFill = new T.DirectionalLight('#fff4e8', visualQuality === 'ultra' ? 1.1 : .8);
      faceFill.position.set(.4, 2.1, 3.2);
      scene.add(faceFill);
      if (!transparentCapture) { const floor = new T.Mesh(new T.PlaneGeometry(30, 30), new T.MeshStandardMaterial({ color: '#1c2534', roughness: .78 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -.045; floor.receiveShadow = true; scene.add(floor); }
      const platform = new T.Mesh(new T.CylinderGeometry(1.18, 1.25, .08, 80), new T.MeshStandardMaterial({ color: '#303c4f', roughness: .37, metalness: .5 })); platform.position.y = -.04; platform.receiveShadow = true; if (!transparentCapture) scene.add(platform);
      const ring = new T.Mesh(new T.TorusGeometry(1.21, .007, 8, 96), new T.MeshStandardMaterial({ color: '#53cedb', emissive: '#2e9eb3', emissiveIntensity: 2 })); ring.rotation.x = Math.PI / 2; ring.position.y = -.012; if (!transparentCapture) scene.add(ring);
      camera.position.set(2.1, 1.65, 4.8); controls = new OrbitControls(camera, element); controls.target.set(0, .92, 0); controls.enableDamping = true; controls.enablePan = false; controls.minDistance = 2.4; controls.maxDistance = 7; controls.minPolarAngle = .55; controls.maxPolarAngle = Math.PI / 2; controls.update(); controls.saveState();
      observer = new ResizeObserver(() => {
        const rect = element.getBoundingClientRect();
        renderer!.setPixelRatio(Math.min(window.devicePixelRatio || 1, qualityProfile.previewPixelRatioCap));
        renderer!.setSize(Math.max(1, rect.width), Math.max(1, rect.height), false);
        camera.aspect = Math.max(1, rect.width) / Math.max(1, rect.height);
        camera.updateProjectionMatrix();
      });
      observer.observe(element);
      element.addEventListener('webglcontextlost', onLost); document.addEventListener('visibilitychange', onVisibility);
      raf = requestAnimationFrame(frame);
      const previewFiles = [
        ...(['masculine', 'feminine'] as const).flatMap(frame => STYLES.map(style => modelFile(frame, style))),
      ];
      void loadModelLibrary(previewFiles).then(loaded => {
        if (!alive || contextLost) { loaded.forEach(disposeModel); return; }
        library = loaded;
        api.current = {
          replace: (value, nextRole, nextInstrument, nextRichClothing = [], nextTattoos = [], nextPresentation = 'stage', nextMerchWearable = null, nextLuthieryInstrument = null) => {
            if (actor) disposeModel(actor.root); if (equipment) disposeModel(equipment);
            const shownClothing = nextPresentation === 'tattoo' ? [] : nextRichClothing;
            const shownTattoos = visibleTattoosForPresentation(nextTattoos, { appearance: value, clothing: shownClothing, presentation: nextPresentation });
            const assembled = assemblePlayerModel(
              library!,
              value,
              shownTattoos,
              shownClothing,
              visualQuality,
              nextPresentation,
              nextMerchWearable,
            );
            actor = new Musician(assembled, nextRole, [0, 0, 0], 0, undefined, value, nextInstrument, undefined, shownClothing, undefined, undefined, nextLuthieryInstrument); disposeModel(assembled); scene.add(actor.root);
            equipment = actor.equipment; if(equipment)scene.add(equipment);
          },
          rotate: angle => { camera.position.sub(controls!.target).applyAxisAngle(new T.Vector3(0, 1, 0), angle).add(controls!.target); controls!.update(); },
          zoom: factor => { const offset = camera.position.clone().sub(controls!.target); offset.setLength(T.MathUtils.clamp(offset.length() * factor, controls!.minDistance, 7)); camera.position.copy(controls!.target).add(offset); controls!.update(); },
          reset: () => {
            controls!.minDistance = 2.4;
            camera.fov = 35;
            camera.updateProjectionMatrix();
            if (renderer) renderer.toneMappingExposure = 1.3;
            faceFill.intensity = visualQuality === 'ultra' ? 1.1 : .8;
            controls!.reset();
          },
          focusHead: () => {
            controls!.minDistance = .62;
            controls!.target.set(0, 1.56 * latest.current.appearance.body.height, 0);
            camera.fov = visualQuality === 'ultra' ? 27 : 29;
            camera.updateProjectionMatrix();
            camera.position.copy(controls!.target).add(new T.Vector3(.08, .035, .92));
            if (renderer) renderer.toneMappingExposure = 1.18;
            faceFill.intensity = visualQuality === 'ultra' ? 1.42 : 1.12;
            controls!.update();
          },
          focusTattoo: preset => {
            const height = latest.current.appearance.body.height;
            const views: Record<TattooCameraPreset, { target: T.Vector3; offset: T.Vector3; minDistance: number; fov: number }> = {
              neck: { target: new T.Vector3(0, 1.46 * height, 0), offset: new T.Vector3(.08, .02, 1.02), minDistance: .7, fov: 29 },
              torsoFront: { target: new T.Vector3(0, 1.05 * height, 0), offset: new T.Vector3(0, .02, 1.48), minDistance: 1.0, fov: 30 },
              torsoBack: { target: new T.Vector3(0, 1.05 * height, 0), offset: new T.Vector3(0, .02, -1.48), minDistance: 1.0, fov: 30 },
              leftArm: { target: new T.Vector3(-.34, 1.03 * height, 0), offset: new T.Vector3(-1.34, .02, 1.18), minDistance: 1.0, fov: 29 },
              rightArm: { target: new T.Vector3(.34, 1.03 * height, 0), offset: new T.Vector3(1.34, .02, 1.18), minDistance: 1.0, fov: 29 },
              legs: { target: new T.Vector3(0, .53 * height, 0), offset: new T.Vector3(0, .02, 1.72), minDistance: 1.15, fov: 31 },
            };
            const view = views[preset];
            controls!.minDistance = view.minDistance;
            controls!.target.copy(view.target);
            camera.fov = view.fov;
            camera.updateProjectionMatrix();
            camera.position.copy(view.target).add(view.offset);
            if (renderer) renderer.toneMappingExposure = 1.22;
            faceFill.intensity = visualQuality === 'ultra' ? 1.3 : 1.02;
            controls!.update();
          },
        };
        api.current.replace(latest.current.appearance, latest.current.role, latest.current.instrument, latest.current.richClothing, latest.current.tattoos, latest.current.presentation, latest.current.merchWearable, latest.current.luthieryInstrument); setStatus('ready'); requestAnimationFrame(() => { if (alive && !contextLost) onCanvasReadyRef.current?.(element); });
      }).catch(() => { if (alive) setStatus('error'); });
    } catch { setStatus('error'); }
    return () => {
      alive = false; api.current = null; cancelAnimationFrame(raf); observer?.disconnect(); controls?.dispose();
      element.removeEventListener('webglcontextlost', onLost); document.removeEventListener('visibilitychange', onVisibility);
      scene.traverse(object => { if (object instanceof T.SpotLight) object.shadow.dispose(); });
      disposeModel(scene); library?.forEach(disposeModel); environment?.dispose(); renderer?.dispose();
    };
  }, [attempt, transparentCapture]);
  useEffect(() => {
    try {
      if (!api.current) return;
      api.current.replace(appearance, role, instrument, richClothing, tattoos, presentation, merchWearable, luthieryInstrument);
      if (transparentCapture) {
        const first = requestAnimationFrame(() => {
          requestAnimationFrame(() => { if (canvas.current) onCanvasReadyRef.current?.(canvas.current); });
        });
        return () => cancelAnimationFrame(first);
      }
    } catch { setStatus('error'); }
  }, [appearance, role, instrument, richClothing, tattoos, presentation, merchWearable, luthieryInstrument, transparentCapture]);
  return <div className="player-model-preview">
    <canvas ref={canvas} tabIndex={0} role="img" aria-label="Your animated 3D stage model. Drag to rotate, scroll to zoom, or use the buttons below." onKeyDown={event => { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); api.current?.rotate(event.key === 'ArrowLeft' ? -.25 : .25); } if (event.key === '+' || event.key === '-') { event.preventDefault(); api.current?.zoom(event.key === '+' ? .9 : 1.1); } }} />
    <div className="player-model-preview__label" aria-hidden="true">ROCKMUNDO <span>{presentation === 'tattoo' ? 'TATTOO PARLOUR / UNCLOTHED PREVIEW' : 'BACKSTAGE / FITTING ROOM'}</span></div>
    {status !== 'ready' && <div className="player-model-preview__overlay" role={status === 'error' ? 'alert' : 'status'}><strong>{status === 'error' ? 'The model could not load' : 'Preparing your fitting room…'}</strong>{status === 'error' && <><p>Check your connection and try again.</p><button type="button" onClick={() => setAttempt(value => value + 1)}>Retry preview</button></>}</div>}
    <div className="player-model-preview__controls" aria-label={presentation === 'tattoo' ? 'Tattoo inspection camera' : 'Model camera'}>
      <button type="button" onClick={() => api.current?.rotate(-Math.PI / 4)} aria-label="Rotate model left">↶</button>
      <button type="button" onClick={() => api.current?.rotate(Math.PI / 4)} aria-label="Rotate model right">↷</button>
      <button type="button" onClick={() => api.current?.zoom(.85)} aria-label="Zoom in">＋</button>
      <button type="button" onClick={() => api.current?.zoom(1.15)} aria-label="Zoom out">−</button>
      {presentation === 'tattoo' ? <>
        <button type="button" onClick={() => api.current?.focusTattoo('neck')}>Neck</button>
        <button type="button" onClick={() => api.current?.focusTattoo('torsoFront')}>Front torso</button>
        <button type="button" onClick={() => api.current?.focusTattoo('torsoBack')}>Back</button>
        <button type="button" onClick={() => api.current?.focusTattoo('leftArm')}>Left arm</button>
        <button type="button" onClick={() => api.current?.focusTattoo('rightArm')}>Right arm</button>
        <button type="button" onClick={() => api.current?.focusTattoo('legs')}>Legs</button>
      </> : <button type="button" onClick={() => api.current?.focusHead()}>Face close-up</button>}
      <button type="button" onClick={() => api.current?.reset()}>Full body</button>
    </div>
  </div>;
}
