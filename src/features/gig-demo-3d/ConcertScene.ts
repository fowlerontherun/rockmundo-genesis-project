import { soloSupportCue } from './soloSupport';
import { songBridgeLighting } from './songLightingTransition';
import { fabricReflection } from './garmentPerformance';
import { buildFrontCurtain } from "./venueCurtain";
import { stageTravelYaw, approachTravelYaw, finalePresentation } from "./finalePose";
import { CameraCollisionWorld, safeCameraPose, cameraLensFootprint, type CameraBlocker } from './cameraCollision';
import { productionLayout, stageLightPositions } from './venueProduction';
import { crowdMerchChance } from '@/features/player-model/merchWearables';
import { concertLightingBalance, planVenueLighting, venueBeamCue, genreLightAccent, nightSpotCue, concertShadowIndices, concertAtmosphere, dramaticLightCue } from './venueLightShow';
import { aimMotorizedHead } from './venueProductionQuality';
import { updateTvStudioMonitors } from './tvStudioProduction';
import { resolveTotpStudioStageGeometry, totpStudioStageCenter } from './totpStudioGeometry';
import { updateVenueAudience } from './venueAudience';
import * as T from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildVenue, cylinder, rod, matte } from './stage';
import { loadBand, type Musician, type DemoCrowd } from './performers';
import { smoothMotion, pairedStringYaw, duetInteraction, duetStageOffset, pairedOutwardYaw, drumTransitionAccent, sharedMicCue, guitaristVocalCue, backToBackPose, guitarDuelCue } from './performanceMotion';
import type { CrowdTuningOptions } from '@/features/gig-experience/viewer/engine/CrowdTuning';
import { resolveVenueProfile, stagePosition, stageTransform, type VenueProfile } from './venueProfile';
import { djClubCameraPose, type DjClubCameraShot } from './djClubCamera';
import type { ConcertOptions, ConcertFrame } from './liveTypes';
import type { AvatarVisualQuality } from '@/features/player-model/avatarVisualQuality';
import { DEFAULT_SETTINGS, LOOKS, seededRandom, type DemoSettings, type DemoStats, type CameraShot } from './config';
import { sectionLight } from './showMotion';
import { buildStageMist, stageMistCue } from './stageAtmosphere';
import { bindStageScreenMotion, stageScreenCue } from './stageScreenMotion';
import { buildStageScreenFeed, screenFeedSubject } from './stageScreenFeed';
import { bindCrowdDepthShading } from './crowdDepthShading';
import { buildStageContact, stageFloorFinish } from './stageContact';
import { performerSurface, performerReflection, type AvatarSurface } from './performerFaceLighting';
import { audienceSweepFixture, audienceSweepCue } from './audienceLighting';
import { performanceAccent } from './performanceAccents';
import { ensembleJump, ensembleLightLift, songLightPalette } from './ensembleAccents';
import { stageFlourish } from './stageFlourish';
import { soloKneelAmount, instrumentReflectionMultiplier } from './soloKneel';
import { directGigCamera, gigTrackingOffset } from './gigCameraSequence';
import { actionCameraSubjects, frameActionSolo } from './actionCamera';
import { automaticSingalong } from './audienceInteraction';
import { frameVenueBand, frameVenuePerformer } from './venueCameraAngles';
import { frameTvPerformance, studioPerformerMotion, TV_PERFORMANCE_SHOTS } from './tvPerformanceDirection';
import { buildFestivalOutdoorAtmosphere } from './festivalOutdoorAtmosphere';

const CAMERAS = {
  front: { position: [0.4, 2.8, 6.7], target: [0, 2.4, -1.9], fov: 42 },
  guitar: { position: [-4, 2.35, 1.2], target: [-2.0, 2.05, -1.5], fov: 49 },
  drums: { position: [3.5, 3.65, -4.45], target: [0.7, 2.15, -2.65], fov: 55 },
  stage: { position: [-3.7, 2.75, -4.1], target: [1.25, 1.65, 6], fov: 58 },
  band_medium: { position: [1.2, 2.8, 5.5], target: [0, 1.75, -1.6], fov: 43 },
  lead_close: { position: [.7, 2.1, 2.65], target: [0, 1.7, -1.55], fov: 39 },
  bass_close: { position: [-2.15, 2.15, 2.9], target: [-.8, 1.83, -1.65], fov: 37 },
  backline_reverse: { position: [-2.35, 3.15, -3.3], target: [0, 1.8, 1.35], fov: 54 },
  side_pit: { position: [-3.5, 1.1, 2.7], target: [0, 1.85, -1.55], fov: 46 },
  side_stage: { position: [-4.1, 2.6, -2.65], target: [0, 1.75, -1.6], fov: 48 },
  crane: { position: [4.3, 6.8, 6.5], target: [0, 1.65, -1.75], fov: 52 },
  dj_booth: { position: [.7, 2.1, 2.65], target: [0, 1.2, -1.65], fov: 38 },
  dj_overhead: { position: [0, 5.5, .5], target: [0, 1.2, -1.65], fov: 53 },
  dj_dancefloor: { position: [-2.5, 1.5, 5], target: [0, 1.3, -1.65], fov: 58 },
  dj_reverse: { position: [-.7, 2.3, -3], target: [0, 1.3, 4.5], fov: 57 },
  tv_presenter_wide: { position: [-5.1, 2.8, 4.8], target: [-3.2, 1.75, -0.4], fov: 46 },
  tv_presenter_close: { position: [-4.25, 2.15, 2.05], target: [-3.2, 1.72, -0.45], fov: 34 },
  tv_crane: { position: [6.8, 6.6, 6.5], target: [0, 1.75, -1.2], fov: 50 },
  tv_overhead: { position: [0, 10.5, 1.8], target: [0, 0.6, -0.9], fov: 48 },
  tv_audience_reverse: { position: [0, 2.15, -3.1], target: [0, 1.55, 7.0], fov: 58 },
  tv_tracking: { position: [-5.8, 2.35, 3.45], target: [0, 1.55, -1.5], fov: 46 },
  tv_low_angle: { position: [0.3, 0.95, 3.65], target: [0, 1.95, -1.6], fov: 46 },
  tv_lead_close: { position: [0.7, 2.05, 3.35], target: [0, 1.63, -1.55], fov: 30 },
  tv_lead_medium: { position: [-1.5, 2.35, 4.25], target: [0, 1.62, -1.55], fov: 39 },
  tv_instrument_left: { position: [-3.0, 1.95, 3.1], target: [-1.45, 1.35, -1.5], fov: 34 },
  tv_drummer_close: { position: [2.15, 2.55, 1.0], target: [0, 1.55, -3.0], fov: 36 },
  tv_push_in: { position: [0, 2.0, 3.95], target: [0, 1.58, -1.55], fov: 35 },
  tv_pull_back: { position: [0, 3.1, 6.4], target: [0, 1.58, -1.55], fov: 48 },
  tv_instrument_right: { position: [3, 1.95, 3.1], target: [1.45, 1.35, -1.5], fov: 34 },
  tv_band_two: { position: [1.1, 2.8, 5.5], target: [0, 1.75, -1.6], fov: 46 },
  tv_orbit: { position: [0, 2.1, 3.8], target: [0, 1.7, -1.55], fov: 39 },
} as const;

const TV_CAMERA_SHOTS = new Set<CameraShot>([
  'tv_presenter_wide', 'tv_presenter_close', 'tv_crane', 'tv_overhead',
  'tv_audience_reverse', 'tv_tracking', 'tv_low_angle', 'tv_lead_close',
  'tv_lead_medium', 'tv_instrument_left', 'tv_drummer_close', 'tv_push_in',
  'tv_pull_back', 'tv_instrument_right', 'tv_band_two', 'tv_orbit',
]);

export class ConcertScene {
  private scene = new T.Scene();
  private camera = new T.PerspectiveCamera(42, 1, 0.08, 65);
  private renderer: T.WebGLRenderer;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private settings: DemoSettings = { ...DEFAULT_SETTINGS };
  private actors: Musician[] = [];
  private crowd: DemoCrowd | null = null;
  private lights: T.SpotLight[] = [];
  private updateCurtain: ((opening: number) => void) | null = null;
  private lightBalance = concertLightingBalance(false);
  private nightConcert = false;
  private audienceSweepIndex = -1;
  private houseFill = new T.HemisphereLight('#fff0d9', '#33303b', 0);
  private motorizedHeads: Array<T.Object3D | null> = [];
  private supplementaryHeads = new Map<number,T.Object3D>();
  private beams: T.Mesh[] = [];
  private lenses: T.MeshStandardMaterial[] = [];
  private cymbals: T.Object3D[] = [];
  private particles: T.Points;
  private updateStageMist: ReturnType<typeof buildStageMist> | null = null;
  private updateStageScreens: ReturnType<typeof bindStageScreenMotion> | null = null;
  private stageScreenFeed: ReturnType<typeof buildStageScreenFeed> = null;
  private updateCrowdDepthShade: ReturnType<typeof bindCrowdDepthShading> | null = null;
  private updateStageContact: ReturnType<typeof buildStageContact> | null = null;
  private readonly contactFeet: T.Vector3[] = [];
  private raf = 0;
  private seconds = 0;
  private last = 0;
  private frames = 0;
  private sampleAt = 0;
  private disposed = false;
  private loaded = false;
  private firstFramePending = false;
  private hasContext = true;
  private assetsFailed = false;
  private assetManager = new T.LoadingManager();
  private assetsReady: Promise<void>;
  private environment: T.WebGLRenderTarget;
  private fog = new T.FogExp2('#020307', 0.025);
  private resizeObserver: ResizeObserver;
  private lookAt = new T.Vector3(0, 2.2, -1.9);
  private cameraPos = new T.Vector3();
  private targetPos = new T.Vector3();
  private previewCrowdReaction = 'auto';
  setPreviewCrowdReaction(reaction: string) { this.previewCrowdReaction = reaction; }
  private crowdTuning: Partial<CrowdTuningOptions> = {};
  private renderedAt = 0;
  private readonly leftLightAccent = new T.Color();
  private readonly rightLightAccent = new T.Color();
  private readonly accentScratch = new T.Color();
  private readonly beamDown = new T.Vector3(0, -1, 0);
  private readonly beamDirection = new T.Vector3();
  private viewportSize: { width: number; height: number; ratio: number } | null = null;
  private playback: ConcertFrame | null = null;
  private effectsEnabled = true;
  private effectsIntensity = 1;
  private confetti: T.Points | null = null;
  private venueProfile: VenueProfile | null = null;
  private distantAudience: T.Group | null = null;
  private cameraCollision: CameraCollisionWorld | null = null;
  private sceneKey: CameraShot = 'front';
  private outdoorAtmosphere: ReturnType<typeof buildFestivalOutdoorAtmosphere> | null = null;
  private onStats: (stats: DemoStats) => void;
  constructor(private canvas: HTMLCanvasElement, initial: DemoSettings, onStats: (stats: DemoStats) => void, private onState: (state: 'loading' | 'ready' | 'error', message?: string) => void, private options?: ConcertOptions) {
    this.settings = { ...initial }; this.onStats = onStats;
    this.venueProfile = options ? resolveVenueProfile(options.venue) : null;
    if (this.venueProfile) { this.camera.far = Math.max(220, this.venueProfile.roomDepth * 3); this.fog.density = .7 / this.venueProfile.roomDepth; }
    try {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = T.SRGBColorSpace; this.renderer.toneMapping = T.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 0.9;
    this.renderer.shadowMap.enabled = initial.quality !== 'low'; this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.renderer.info.autoReset = false;
    this.assetsReady = new Promise(resolve => { this.assetManager.onLoad = () => resolve(); });
    this.assetManager.itemStart('rockmundo:concert-model-barrier');
    this.assetManager.onError = () => { this.assetsFailed = true; };
    const pmrem = new T.PMREMGenerator(this.renderer), room = new RoomEnvironment();
    this.environment = pmrem.fromScene(room, 0.04); this.scene.environment = this.environment.texture; room.dispose(); pmrem.dispose();
    const daylight = options?.outdoorDaylight && this.venueProfile?.outdoor;
    this.nightConcert = !daylight && !options?.television && !options?.djClub;
    this.lightBalance = concertLightingBalance(this.nightConcert);
    this.renderer.toneMappingExposure = this.lightBalance.exposure;
    this.scene.background = new T.Color(daylight ? '#8db9d2' : '#010205'); this.scene.fog = this.fog;
    this.scene.add(new T.HemisphereLight(daylight ? '#c3e6ff' : '#526070', daylight ? '#626b49' : '#050406', daylight ? .85 : this.nightConcert ? .065 : .18));
    if (!daylight && !options?.television && !options?.djClub) this.scene.add(this.houseFill);
    const key = new T.DirectionalLight('#f4d5b3', daylight ? 1.5 : this.nightConcert ? (this.venueProfile && this.venueProfile.capacity <= 500 ? .14 : .065) : .22); key.position.set(0, 5, 6); this.scene.add(key);
    const backFill = new T.DirectionalLight('#5f7390', this.nightConcert ? .028 : .08); backFill.position.set(0, 5, -7); this.scene.add(backFill);
    const crowdSignal = options?.merchCrowdSignal ?? null;
    const distantMerch = crowdSignal
      ? options?.performers?.find(p => p.merchWearable?.design_id === crowdSignal.designId)?.merchWearable ?? null
      : null;
    const distantChance = crowdSignal ? crowdMerchChance({
      bandFame: crowdSignal.fameScore,
      merchPopularity: crowdSignal.merchPopularityScore,
      onSale: crowdSignal.onSale,
    }) : 0;
    buildVenue(this.scene, this.assetManager, options?.venue, distantMerch ? { color: distantMerch.garment_color, chance: distantChance } : null);
    if (options?.outdoorAtmosphere && this.venueProfile?.outdoor) {
      const styles = getComputedStyle(canvas);
      this.outdoorAtmosphere = buildFestivalOutdoorAtmosphere(this.scene, this.venueProfile, options.outdoorAtmosphere,
        Boolean(daylight), options.venue.seed, name => styles.getPropertyValue(`--festival-outdoor-${name}`).trim());
    }
    if(this.nightConcert && options?.externalClock) {
      this.updateStageScreens=bindStageScreenMotion(this.scene);
      this.stageScreenFeed=buildStageScreenFeed(this.scene,this.renderer);
    }
    this.distantAudience = this.scene.getObjectByName('venue-distant-audience') as T.Group ?? null;
    this.cameraCollision = options?.television ? null : new CameraCollisionWorld(this.scene);
    if(this.nightConcert && this.venueProfile && options?.externalClock) this.updateStageContact=buildStageContact(this.scene,this.venueProfile);
    if (this.venueProfile && options?.externalClock && !options.television && !options.djClub) this.updateCurtain = buildFrontCurtain(this.scene, this.venueProfile);
    this.buildLighting(); this.particles = this.buildParticles();
    if(this.nightConcert && this.venueProfile && options?.externalClock && this.venueProfile.production!=='portable') {
      this.updateStageMist=buildStageMist(this.scene,this.venueProfile);
    }
    this.composer = new EffectComposer(this.renderer); this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new T.Vector2(1, 1), 0.2, 0.4, 1.18); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
    this.camera.position.set(...CAMERAS.front.position); this.camera.lookAt(this.lookAt);
    this.resizeObserver = new ResizeObserver(() => this.resize()); this.resizeObserver.observe(canvas);
    canvas.addEventListener('webglcontextlost', this.contextLost); canvas.addEventListener('webglcontextrestored', this.contextRestored);
    document.addEventListener('visibilitychange', this.visibilityChanged);
    this.resize(); this.setSettings(initial); this.start();
    void this.load();
    } catch (error) { this.destroy(); throw error; }
  }
  private async load() {
    try {
      const television = !!this.options?.television && this.venueProfile?.kind === 'tv_studio';
      const avatarQuality: AvatarVisualQuality = television
        ? (this.settings.quality === 'high' ? 'ultra' : this.settings.quality === 'balanced' ? 'high' : 'balanced')
        : (this.settings.quality === 'low' ? 'balanced' : 'high');
      // Keep the manager busy through sequential model and garment loads, not just the first batch.
      const barrier = 'rockmundo:concert-model-barrier';
      const bandPromise = loadBand(
        this.scene,
        this.assetManager,
        this.options?.performers,
        this.options?.venue.seed,
        this.venueProfile ?? undefined,
        avatarQuality,
        this.options?.merchCrowdSignal ?? null,
        television ? null : this.options?.crowdGenre ?? null,
      ).finally(() => this.assetManager.itemEnd(barrier));
      const [band] = await Promise.all([bandPromise, this.assetsReady]);
      if (this.disposed) { this.disposeScene(); return; }
      if (this.assetsFailed) throw new Error('Missing demo material');
      // Three r160 uses per-material environment intensity. Apply once after all scene assets load.
      if (this.lightBalance.environment < 1) {
        const materials = new Set<T.MeshStandardMaterial>();
        const audienceMaterials = new Set<T.MeshStandardMaterial>();
        this.scene.traverse(object => {
          if (!(object instanceof T.Mesh)) return;
          for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
            if (material instanceof T.MeshStandardMaterial) {
              materials.add(material);
              if (object.name.startsWith('crowd-variant-') || object.name.startsWith('audience-humans-')) audienceMaterials.add(material);
            }
          }
        });
        const instrumentMaterials = new Set<T.MeshStandardMaterial>();
        for (const actor of band.actors) actor.instrumentRig?.root.traverse(object => {
          if (!(object instanceof T.Mesh)) return;
          for (const material of Array.isArray(object.material)?object.material:[object.material]) {
            if (material instanceof T.MeshStandardMaterial) instrumentMaterials.add(material);
          }
        });
        const performerSurfaces = new Map<T.MeshStandardMaterial,AvatarSurface>();
        for(const actor of band.actors) actor.model.traverse(object=>{
          if(!(object instanceof T.Mesh))return;
          for(const material of Array.isArray(object.material)?object.material:[object.material]){
            if(!(material instanceof T.MeshStandardMaterial))continue;
            const surface=performerSurface(material,object.name);
            if(surface)performerSurfaces.set(material,surface);
          }
        });
        materials.forEach(material => {
          const surface=performerSurfaces.get(material);
          if(surface && !audienceMaterials.has(material) && !instrumentMaterials.has(material)){
            material.envMapIntensity *= performerReflection(surface,this.lightBalance.environment);
            return;
          }
          const coat=material instanceof T.MeshPhysicalMaterial?material.clearcoat:0;
          if(material.userData.avatarGarment===true && !audienceMaterials.has(material) && !instrumentMaterials.has(material)){
            material.envMapIntensity *= fabricReflection(material.roughness,coat,this.lightBalance.environment);
            return;
          }
          material.envMapIntensity *= instrumentMaterials.has(material) && !audienceMaterials.has(material)
            ? instrumentReflectionMultiplier(material.roughness,material.metalness,coat,this.lightBalance.environment)
            : this.lightBalance.environment;
        });
        // Audience instancing has its own materials. Keep phone screens and fixture lenses unchanged.
        audienceMaterials.forEach(material => { material.color.multiplyScalar(.67); material.envMapIntensity *= .68; });
        if(this.nightConcert) materials.forEach(material=>{
          if(material.userData.venueSurfaceRole!=='stage-deck')return;
          const finish=stageFloorFinish(material.userData.venueFloorTreatment);
          material.roughness=finish.roughness;material.metalness=finish.metalness;
          material.bumpScale=finish.bump;material.envMapIntensity=Math.min(material.envMapIntensity,finish.reflection);
        });
        if(this.nightConcert && this.venueProfile) this.updateCrowdDepthShade=bindCrowdDepthShading(audienceMaterials,this.venueProfile.crowdDepth);
      }
      this.actors = band.actors; if (this.options && !this.options.externalClock) this.actors.forEach(actor => { actor.root.visible = true; }); this.crowd = band.crowd; this.cymbals.push(...band.cymbals); this.loaded = true;
      this.firstFramePending = true;
      this.start();
    } catch (error) {
      cancelAnimationFrame(this.raf); this.raf = 0; this.assetsFailed = true;
      if (!this.disposed) this.onState('error', 'A band model or stage material could not load. Retry to reload the stage assets.');
    }
  }
  private buildLighting() {
    const positions = this.venueProfile ? stageLightPositions(this.venueProfile) : [];
    const plan = planVenueLighting(
      this.venueProfile, positions,
      this.venueProfile ? productionLayout(this.venueProfile).tier : 2, 'high',
    );
    const shadowIndices = this.nightConcert && this.venueProfile
      ? concertShadowIndices(this.venueProfile, plan.spotlightIndices.map(i=>positions[i])) : [4,7];
    if(this.nightConcert && this.venueProfile) this.audienceSweepIndex=audienceSweepFixture(this.venueProfile,plan.spotlightIndices.map(i=>positions[i]),shadowIndices,plan.baseBeamCount);
    for (let i = 0; i < plan.physicalSpotlightCount; i++) {
      const back = i < 4, x = -4.4 + (i % 4) * 2.95, z = back ? -4.3 : 0.6;
      const light = new T.SpotLight('#ffe0b8', back ? 90 : 72, 16, back ? 0.24 : 0.34, 0.72, 1.55);
      light.position.set(x, 5.7, z); light.target.position.set(x * 0.5, 1, back ? 1.0 : -2.4);
      if (this.venueProfile) {
        light.position.set(...positions[plan.spotlightIndices[i]]);
        light.target.position.set(x/5*this.venueProfile.stageWidth*.35,this.venueProfile.stageHeight+.8,.65-this.venueProfile.stageDepth*(back?.25:.6));
        light.angle=back?.28:.38;
        light.distance = light.position.distanceTo(light.target.position) * 1.35;
        if (this.venueProfile.production === 'portable') rod(this.scene, [light.position.x, 0, light.position.z], light.position.toArray(), .025, matte('#343b43'));
      }
      if (shadowIndices.includes(i)) {
        light.castShadow = true; light.shadow.mapSize.set(1024, 1024);
        light.shadow.bias = -.0004; light.shadow.normalBias = .025;
        light.shadow.camera.near = .25;
        light.shadow.camera.far = light.distance;
        light.shadow.camera.updateProjectionMatrix();
      }
      this.scene.add(light, light.target); this.lights.push(light);
      const movingHead = this.venueProfile && this.venueProfile.kind !== 'tv_studio'
        ? this.scene.getObjectByName('production-light-' + plan.spotlightIndices[i] + '-head')
        : undefined;
      this.motorizedHeads.push(movingHead ?? null);
      if (movingHead) aimMotorizedHead(movingHead, light.position, light.target.position);
      const fixture = new T.Group(); fixture.position.copy(light.position); fixture.lookAt(light.target.position); if(!this.venueProfile)this.scene.add(fixture);
      if (!this.venueProfile) cylinder(fixture, 0.17, 0.21, 0.34, [0, 0, 0], matte('#10151e')).rotation.x = Math.PI / 2;
      const lens = new T.MeshStandardMaterial({ color: '#f4e9dd', emissive: '#f3dcc8', emissiveIntensity: 2.25 });
      if (!this.venueProfile) cylinder(fixture, 0.145, 0.145, 0.025, [0, 0, 0.19], lens).rotation.x = Math.PI / 2; this.lenses.push(lens);
      if (back) {
        const geometry = new T.CylinderGeometry(0.04, 0.9, 5.6, 28, 1, true); geometry.translate(0, -2.8, 0);
        const material = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
          uniforms: { color: { value: new T.Color('#1ea2dd') }, opacity: { value: 0.045 } },
          vertexShader: 'varying vec2 vUv; varying vec3 vNormal; varying vec3 vView; void main(){vUv=uv;vec4 mv=modelViewMatrix*vec4(position,1.);vNormal=normalize(normalMatrix*normal);vView=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}',
          fragmentShader: 'uniform vec3 color; uniform float opacity; varying vec2 vUv; varying vec3 vNormal; varying vec3 vView; void main(){float edge=pow(abs(dot(normalize(vNormal),normalize(vView))),1.4);float lengthFade=pow(vUv.y,1.2);gl_FragColor=vec4(color,opacity*edge*lengthFade);}' });
        const beam = new T.Mesh(geometry, material);
        beam.position.copy(light.position);
        beam.name = 'venue-haze-beam-' + this.beams.length;
        beam.userData.fixtureIndex = plan.spotlightIndices[i] ?? i;
        this.scene.add(beam); this.beams.push(beam);
      }
    }
    if (this.venueProfile && this.beams[0]) {
      // The high-quality rig allocates at most twenty cheap haze meshes.
      // Balanced and low settings only toggle visibility, so previews can
      // switch quality without rebuilding or losing the saved-gig light cue.
      for (const index of plan.supplementaryBeamIndices) {
        const source = this.beams[0];
        const beam = new T.Mesh(source.geometry, (source.material as T.ShaderMaterial).clone());
        beam.name = 'venue-haze-beam-' + this.beams.length;
        beam.position.set(...positions[index]);
        beam.userData.extraProductionBeam = true;
        beam.userData.fixtureIndex = index;
        if(this.venueProfile.kind !== 'tv_studio') {
          const head=this.scene.getObjectByName('production-light-' + index + '-head');
          if(head) this.supplementaryHeads.set(index,head);
        }
        this.scene.add(beam); this.beams.push(beam);
      }
    }
    for (let i = 0; i < 8; i++) {
      const mat = new T.MeshStandardMaterial({ color: '#ffd09c', emissive: '#ff8844', emissiveIntensity: 2.2 });
      const point = [-5 + i * 1.42, 0.93, 0.4];
      cylinder(this.scene, 0.075, 0.075, 0.05, this.venueProfile ? stageTransform(this.venueProfile, point) : point, mat, 16);
    }
  }
  private buildParticles() {
    const random = seededRandom(44820), coords = new Float32Array(100 * 3);
    for (let i = 0; i < 100; i++) coords.set([(random() - 0.5) * 12, 1 + random() * 5, -4 + random() * 7], i * 3);
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(coords, 3));
    const points = new T.Points(geo, new T.PointsMaterial({ color: '#7d8797', size: 0.012, transparent: true, opacity: 0.16, depthWrite: false })); this.scene.add(points); return points;
  }
  setSettings(next: DemoSettings) {
    const qualityChanged = this.settings.quality !== next.quality;
    this.settings = { ...next };
    const look = LOOKS[next.look];
    this.fog.color.copy(this.outdoorAtmosphere?.sky ?? new T.Color(look.ambient).multiplyScalar(0.18));
    this.scene.fog = next.haze || this.outdoorAtmosphere ? this.fog : null;
    this.lights.forEach((light, i) => { const color = i >= 4 ? look.key : i % 2 === 0 ? look.left : look.right; light.color.set(color); this.lenses[i].emissive.set(color); });
    const positions = this.venueProfile ? stageLightPositions(this.venueProfile) : [];
    const plan = planVenueLighting(
      this.venueProfile, positions,
      this.venueProfile ? productionLayout(this.venueProfile).tier : 2, next.quality,
    );
    this.beams.forEach((beam, i) => {
      const mat = beam.material as T.ShaderMaterial;
      mat.uniforms.color.value.set(beam.position.x <= 0 ? look.left : look.right);
      beam.visible = next.haze && this.venueProfile?.production !== 'portable' && i < plan.activeBeamCount;
    });
    this.scene.traverse(object => {
      if (!(object instanceof T.Mesh) || Array.isArray(object.material)) return;
      const mat = object.material;
      if (!mat.name.startsWith('production-light-lens-')) return;
      const channel = mat.name.slice('production-light-lens-'.length);
      (mat as T.MeshStandardMaterial).emissive.set(channel === 'left' ? look.left : channel === 'right' ? look.right : look.key);
    });
    this.particles.visible = next.haze && !next.reducedMotion && this.venueProfile?.production !== 'portable';
    this.bloom.strength = (next.quality === 'high' ? 0.26 : 0.16) * this.lightBalance.bloom;
    this.renderer.shadowMap.enabled = next.quality !== 'low';
    this.bloom.enabled = next.quality !== 'low';
    if (qualityChanged) this.resize();
    if (next.reducedMotion && this.sceneKey !== 'front') this.sceneKey = 'front';
  }
  setCrowdTuning(tuning: Partial<CrowdTuningOptions>) { this.crowdTuning = tuning; }
  setTelevisionMonitorContent(primary: string | null, secondary: string | null, mode: string) {
    if (!this.options?.television || this.venueProfile?.kind !== 'tv_studio') return;
    updateTvStudioMonitors(this.scene, primary?.trim() || 'TOP OF THE POPS', secondary?.trim() || 'LIVE FROM LONDON', mode);
  }
  setFrame(frame: ConcertFrame) { this.playback = frame; this.seconds = Math.max(0, frame.positionMs / 1000); }
  setEffects(enabled: boolean, intensity = 1) { this.effectsEnabled = enabled; this.effectsIntensity = T.MathUtils.clamp(intensity, 0, 1); }
  restart() { this.seconds = 0; this.last = 0; }
  private resize() {
    if (this.disposed || !this.hasContext) return;
    const rect = this.canvas.getBoundingClientRect(), width = Math.max(1, rect.width), height = Math.max(1, rect.height);
    const ratio = Math.min(window.devicePixelRatio || 1, this.settings.quality === 'high' ? 1.75 : this.settings.quality === 'low' ? .9 : 1.15);
    const previous = this.viewportSize;
    if (previous?.width === width && previous.height === height && previous.ratio === ratio) return;
    this.renderer.setPixelRatio(ratio); this.renderer.setSize(width, height, false); this.composer?.setPixelRatio(ratio); this.composer?.setSize(width, height);
    this.viewportSize = { width, height, ratio };
    this.camera.aspect = width / height; this.camera.updateProjectionMatrix();
  }
  private moveCamera(dt: number) {
    const { camera, reducedMotion } = this.settings;
    // TV broadcasts have their own shot cues. Ordinary gigs use a faster,
    // deterministic grammar with recurring close-ups in large venues.
    const tvSequence = TV_PERFORMANCE_SHOTS;
    const featured = this.actors.find(actor => actor.id === this.playback?.focusId && actor.root.visible);
    let selected = camera === 'director'
      ? this.options?.television
        ? reducedMotion ? 'front' : tvSequence[Math.floor(this.seconds / 6) % tvSequence.length]
        : directGigCamera(this.seconds, this.playback?.section, this.playback?.sectionProgress,
            this.venueProfile?.size === 'large' || this.venueProfile?.size === 'landmark', reducedMotion, featured?.role,
            this.playback && !this.options?.djClub ? { visibleRoles: this.actors.filter(actor => actor.root.visible).map(actor => actor.role), crowdEnergy: this.playback.energy, crowdOccupancy: this.playback.occupancy ?? 0 } : undefined)
      : camera;
    if (camera === 'director' && !reducedMotion && this.options?.television && this.playback?.section === 'release') {
      selected = (this.playback.sectionProgress ?? 0) < .5 ? 'front' : 'tv_audience_reverse';
    }
    const entranceActor = !this.options?.television && !this.options?.djClub && !reducedMotion ? this.actors.find(actor => actor.root.visible && actor.id === this.playback?.entranceFocusId) : undefined;
    if (camera === 'director' && entranceActor) selected = 'band_medium';
    if(camera==='director' && this.playback?.finaleProgress!==undefined && !this.options?.television && !this.options?.djClub) {
      const ending=finalePresentation(this.playback.finaleProgress,reducedMotion);
      selected=ending.wide?'front':'band_medium';
    }
    const actionSubjects = actionCameraSubjects(
      this.actors.map(actor=>{
        const state=this.playback?.performers.find(p=>p.id===actor.id);
        return {id:actor.id,visible:actor.root.visible,role:actor.role,position:actor.root.position.toArray() as [number,number,number],
          reservedRoute:state?.travelDistance!==undefined,partnerId:state?.partnerId,exchanging:state?.exchanging};
      }),this.seconds,this.playback?.section,this.playback?.focusId,
      camera==='director' && !reducedMotion && !!this.venueProfile && !!this.playback?.performing
        && !this.options?.television && !this.options?.djClub && !entranceActor && this.playback?.finaleProgress===undefined);
    if(actionSubjects.length) selected='band_medium';
    const shot = CAMERAS[selected];
    let shotFov: number = shot.fov;
    this.cameraPos.fromArray(shot.position); this.targetPos.fromArray(shot.target);
    if (this.options && (selected === 'guitar' || selected === 'drums')) {
      const soloFocus = camera === 'director' && !this.options?.television && this.playback?.section === 'solo' ? featured : undefined;
      const actor = selected === 'drums' ? soloFocus ?? this.actors.find(p => p.role === 'drums' && p.root.visible) : featured ?? this.actors.find(p => p.role === 'guitar' && p.root.visible) ?? this.actors.find(p => p.id === 'preview-1' && p.root.visible);
      if (actor) { this.targetPos.copy(actor.root.position).add(new T.Vector3(0, 1.2, .1)); this.cameraPos.copy(this.targetPos).add(selected === 'drums' ? new T.Vector3(2.4, 1.6, -1.5) : new T.Vector3(-1.8, .45, 3.1)); }
      else { selected = 'front'; this.cameraPos.fromArray(CAMERAS.front.position); this.targetPos.fromArray(CAMERAS.front.target); }
    }
    if (!reducedMotion && (this.options?.television || !this.venueProfile)) {
      const drift = TV_CAMERA_SHOTS.has(selected) ? 0.055 : 0.16;
      this.cameraPos.x += Math.sin(this.seconds * 0.15) * drift;
      this.cameraPos.y += Math.sin(this.seconds * 0.13) * (TV_CAMERA_SHOTS.has(selected) ? 0.018 : 0.035);
      if (selected === 'tv_crane') {
        this.cameraPos.x += Math.sin(this.seconds * 0.28) * 1.25;
        this.cameraPos.z += Math.cos(this.seconds * 0.2) * 0.6;
      } else if (selected === 'tv_tracking') {
        this.cameraPos.x += Math.sin(this.seconds * 0.42) * 1.4;
      }
    }
    if (this.venueProfile) {
      const p = this.venueProfile;
      if (selected === 'front') {
        this.targetPos.set(0, p.stageHeight + Math.min(4,(p.rigHeight-p.stageHeight)*.32), .65 - p.stageDepth * .42);
        const distance = Math.max(p.stageDepth + 4, p.stageWidth * .62 / (Math.tan(shot.fov * Math.PI / 360) * this.camera.aspect));
        this.cameraPos.set(.4, Math.max(p.stageHeight + Math.min(9, 2 + p.stageWidth * .14), p.seating && distance > p.crowdDepth ? p.seatRows * .48 + 3.2 : 0), this.targetPos.z + distance);
      }
      if (selected === 'drums') { this.cameraPos.z = Math.max(this.cameraPos.z, .65 - p.stageDepth + .4); this.cameraPos.x = T.MathUtils.clamp(this.cameraPos.x, -p.stageWidth / 2 + .3, p.stageWidth / 2 - .3); }
      if (selected === 'stage') {
        this.cameraPos.set(-p.stageWidth * .32, p.stageHeight + 1.9, .65 - p.stageDepth * .85);
        this.targetPos.set(0, 1.5, Math.min(p.crowdDepth * .55, 20));
      }
      if (this.options?.djClub && (
        selected === 'dj_booth' || selected === 'dj_overhead' ||
        selected === 'dj_dancefloor' || selected === 'dj_reverse'
      )) {
        const dj = this.actors.find(actor => actor.role === 'dj' && actor.root.visible);
        const booth = dj?.root.position ?? new T.Vector3(...stagePosition(p, .5, .43));
        const pose = djClubCameraPose(
          selected as DjClubCameraShot, p,
          booth.toArray() as [number, number, number], this.camera.aspect,
        );
        this.cameraPos.fromArray(pose.position);
        this.targetPos.fromArray(pose.target);
      }
      if (p.kind === 'tv_studio') {
        const sx = p.stageWidth / 12, sz = p.stageDepth / 7.2;
        if (selected === 'tv_presenter_wide' || selected === 'tv_presenter_close') {
          this.cameraPos.x *= sx; this.cameraPos.z *= sz;
          this.targetPos.x *= sx; this.targetPos.z *= sz;
        }
        if (selected === 'tv_crane' || selected === 'tv_tracking' || selected === 'tv_low_angle') {
          this.cameraPos.x *= sx; this.cameraPos.z *= sz;
          this.targetPos.set(0, p.stageHeight + 1.25, .65 - p.stageDepth * .45);
        }
        if (selected === 'tv_overhead') {
          this.cameraPos.set(0, Math.min(p.roofHeight - .35, p.rigHeight + 2.2), p.crowdDepth * .24);
          this.targetPos.set(0, p.stageHeight + .3, .65 - p.stageDepth * .35);
        }
        if (selected === 'tv_audience_reverse') {
          this.cameraPos.set(0, 1.85, .65 - p.stageDepth + .55);
          this.targetPos.set(0, 1.35, Math.min(p.crowdDepth * .62, 8.5));
        }
      }
    }
    if (this.venueProfile && !this.options?.television &&
        ['band_medium', 'lead_close', 'bass_close', 'backline_reverse', 'side_pit', 'side_stage', 'crane'].includes(selected)) {
      const p = this.venueProfile;
      const visible = this.actors.filter(actor => actor.root.visible);
      const soloFocus = camera === 'director' && this.playback?.section === 'solo' ? featured : undefined;
      const lead = (selected === 'lead_close' ? soloFocus : undefined) ?? visible.find(actor => actor.hasVocals()) ?? visible.find(actor => actor.role === 'vocals')
        ?? visible.find(actor => actor.id === this.playback?.focusId) ?? visible[0];
      // In the opening frames models may not yet be loaded. Aim at the actual
      // authored stage, then move to the performer as soon as one is visible.
      const subject = lead?.root.position ?? new T.Vector3(...stagePosition(p, .5, .62));
      this.targetPos.copy(subject).add(new T.Vector3(0, 1.32, 0));
      if (selected === 'bass_close' || selected === 'backline_reverse') {
        const bass = (selected === 'bass_close' ? soloFocus : undefined) ?? visible.find(actor => actor.role === 'bass')
          ?? visible.find(actor => actor.role === 'guitar')
          ?? lead;
        const focus = (selected === 'bass_close' ? bass : lead)?.root.position ?? subject;
        const pose = frameVenuePerformer(p, selected, focus.toArray() as [number, number, number], this.camera.aspect);
        this.targetPos.fromArray(pose.target);
        this.cameraPos.fromArray(pose.position);
        shotFov = pose.fov;
      } else if (selected === 'lead_close') {
        this.cameraPos.copy(this.targetPos).add(new T.Vector3(.7, .25, 3.15 / Math.min(1, Math.max(.4, this.camera.aspect))));
      } else if (selected === 'band_medium') {
        const pose = frameVenueBand(p, visible.map(actor => actor.root.position.toArray() as [number, number, number]), this.camera.aspect);
        this.targetPos.fromArray(pose.target);
        this.cameraPos.fromArray(pose.position);
        shotFov = pose.fov;
      } else if (selected === 'side_pit') {
        this.targetPos.y = subject.y + 1.48;
        this.cameraPos.copy(this.targetPos).add(new T.Vector3(-3.45, -Math.min(1.05, p.stageHeight + .5), 4.6));
        this.cameraPos.y = Math.max(2.5, this.cameraPos.y); // see over the front-row heads
      } else if (selected === 'side_stage') {
        this.cameraPos.copy(this.targetPos).add(new T.Vector3(-Math.max(4.6, Math.min(9, p.stageWidth * .24)), 1.25, -1.8));
      } else if (selected === 'crane') {
        this.targetPos.set(0, p.stageHeight + 1.15, .65 - p.stageDepth * .46);
        this.cameraPos.set(p.stageWidth * .29, Math.min(p.roofHeight - .45, p.stageHeight + Math.min(10, 3.5 + p.stageWidth * .2)),
          this.targetPos.z + Math.max(7, p.stageWidth * .35));
        // Outdoor cranes can operate above the nominal indoor roof envelope.
        if (p.outdoor) this.cameraPos.y = p.stageHeight + Math.min(12, 4 + p.stageWidth * .2);
      }
    }
    if (camera === 'director' && entranceActor && this.venueProfile) {
      const subject = entranceActor.root.position.toArray() as [number, number, number];
      const pose = frameVenueBand(this.venueProfile, [subject], this.camera.aspect);
      this.targetPos.fromArray(pose.target); this.cameraPos.fromArray(pose.position); shotFov = pose.fov;
    }
    if(actionSubjects.length && this.venueProfile){
      const pose=actionSubjects.length===1
        ? frameActionSolo(actionSubjects[0].position,this.venueProfile.stageHeight,this.camera.aspect)
        : frameVenueBand(this.venueProfile,actionSubjects.map(s=>s.position),this.camera.aspect);
      this.targetPos.fromArray(pose.target); this.cameraPos.fromArray(pose.position); shotFov=pose.fov;
    }
    if (!this.options && this.camera.aspect < 1.15 && selected === 'front') this.cameraPos.z += (1.15 - this.camera.aspect) * 8;

    if (this.options?.television && this.venueProfile?.kind === 'tv_studio') {
      const stageKey = this.options.television.stageKey ?? 'main_stage';
      const geometry = resolveTotpStudioStageGeometry(stageKey, this.venueProfile);
      const stageX = geometry.centerX;
      const stageZ = geometry.centerZ;

      const stageWideShot = ['front','tv_crane','tv_tracking','tv_low_angle','tv_overhead','tv_audience_reverse'].includes(selected);
      if (stageWideShot && stageKey !== 'main_stage') {
        this.targetPos.x += stageX;
        this.targetPos.z += stageZ;

        // Keep the camera relationship coherent with the active performance zone,
        // but don't drag audience-reverse or overhead cameras fully across the room.
        if (selected === 'front' || selected === 'tv_crane' || selected === 'tv_tracking' || selected === 'tv_low_angle') {
          this.cameraPos.x += stageX * .72;
          this.cameraPos.z += stageZ * .42;
        } else if (selected === 'tv_overhead') {
          this.cameraPos.x += stageX * .45;
          this.cameraPos.z += stageZ * .28;
        }
      }
    }

    if (this.options?.television && (selected === 'tv_presenter_wide' || selected === 'tv_presenter_close')) {
      const presenter = this.scene.getObjectByName(`totp-presenter-${(this.options.television.presenterKey ?? 'alex_rayne').replaceAll('_', '-')}`)
        ?? this.scene.children.find(child => child.name.startsWith('totp-presenter-'));
      if (presenter) {
        const subject = presenter.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, 1.18, 0));
        this.targetPos.copy(subject);
        this.cameraPos.copy(subject).add(
          selected === 'tv_presenter_close'
            ? new T.Vector3(.72, .2, 2.35)
            : new T.Vector3(1.9, .65, 4.2),
        );
      }
    }

    if (this.options?.television) {
      const visible = this.actors.filter(actor => actor.root.visible);
      const vocalist = visible.find(actor => actor.hasVocals()) ?? visible.find(actor => actor.role === 'vocals');
      const instrumentPlayers = visible.filter(actor => actor.role === 'guitar' || actor.role === 'bass');
      const drummer = visible.find(actor => actor.role === 'drums');
      const instrumentSubject = instrumentPlayers.length
        ? instrumentPlayers[selected === 'tv_instrument_right' ? instrumentPlayers.length - 1 : 0]
        : visible.find(actor => actor.role !== 'drums' && !actor.hasVocals());

      const frameActor = (actor: Musician | undefined, offset: T.Vector3, targetHeight = 1.42) => {
        if (!actor) return false;
        this.targetPos.copy(actor.root.position).add(new T.Vector3(0, targetHeight, .04));
        this.cameraPos.copy(this.targetPos).add(offset);
        return true;
      };

      if (selected === 'tv_lead_close') {
        frameActor(vocalist, new T.Vector3(.72, .28, 2.65), 1.48);
      } else if (selected === 'tv_lead_medium') {
        frameActor(vocalist, new T.Vector3(-1.15, .48, 3.55), 1.38);
      } else if (selected === 'tv_push_in') {
        frameActor(vocalist, new T.Vector3(.2, .34, 3.05), 1.42);
      } else if (selected === 'tv_instrument_left') {
        frameActor(instrumentSubject, new T.Vector3(-1.2, .35, 2.55), 1.18);
      } else if (selected === 'tv_drummer_close') {
        frameActor(drummer, new T.Vector3(1.55, .82, 2.15), 1.18);
      }
    }

    if (this.options?.television && this.venueProfile?.kind === 'tv_studio') {
      const geometry = resolveTotpStudioStageGeometry(this.options.television.stageKey ?? 'main_stage', this.venueProfile);
      const visible = this.actors.filter(actor => actor.root.visible);
      const strings = visible.filter(actor => actor.role === 'guitar' || actor.role === 'bass');
      const subject = selected === 'tv_drummer_close' ? visible.find(actor => actor.role === 'drums')
        : selected === 'tv_instrument_left' ? strings[0]
        : selected === 'tv_instrument_right' ? strings[strings.length - 1]
        : visible.find(actor => actor.hasVocals()) ?? visible[0];
      const fallback: [number, number, number] = [geometry.centerX, geometry.floorY, geometry.centerZ];
      const subjectPosition = subject ? subject.root.position.toArray() as [number, number, number] : fallback;
      const pose = frameTvPerformance(selected, geometry, subjectPosition,
        this.settings.televisionShotProgress ?? (this.seconds % 6) / 6, this.camera.aspect, reducedMotion);
      if (pose) {
        this.targetPos.fromArray(pose.target);
        this.cameraPos.fromArray(pose.position);
        shotFov = pose.fov;
      }
    }

    // Television cameras cut between pre-planned positions instead of flying through
    // the stage. Keep every TOTP lens outside a performer safety bubble as a final
    // presentation-only guard against clipping through heads, torsos or instruments.
    if (this.options?.television) {
      const closeShot = ['tv_lead_close','tv_lead_medium','tv_instrument_left','tv_instrument_right','tv_drummer_close','tv_push_in','tv_orbit'].includes(selected);
      const minSubjectDistance = selected === 'guitar' || selected === 'drums' || closeShot ? 1.65 : 1.35;
      for (const actor of this.actors) {
        if (!actor.root.visible) continue;
        const centre = actor.root.position.clone().add(new T.Vector3(0, 1.15, 0));
        const away = this.cameraPos.clone().sub(centre);
        if (away.lengthSq() < minSubjectDistance * minSubjectDistance) {
          if (away.lengthSq() < 0.0001) away.copy(this.cameraPos).sub(this.targetPos);
          if (away.lengthSq() < 0.0001) away.set(0, .3, 1);
          this.cameraPos.copy(centre).add(away.normalize().multiplyScalar(minSubjectDistance));
        }
      }
      const sightline = this.cameraPos.clone().sub(this.targetPos);
      const minimumLensDistance = selected === 'tv_presenter_close' ? 2.2 : 2.8;
      if (sightline.length() < minimumLensDistance) {
        if (sightline.lengthSq() < 0.0001) sightline.set(0, .2, 1);
        this.cameraPos.copy(this.targetPos).add(sightline.normalize().multiplyScalar(minimumLensDistance));
      }
    }

    if (this.venueProfile && !this.options?.television && !this.options?.djClub && camera === 'director') {
      this.cameraPos.add(new T.Vector3(...gigTrackingOffset(selected, this.seconds, reducedMotion)));
    }

    // Guard the extra stage-level gig lenses against passing through performers.
    // This is presentation-only; performer positions and replay state do not change.
    if (this.options && !this.options.television &&
        ['lead_close', 'bass_close', 'backline_reverse', 'band_medium', 'side_pit', 'side_stage', 'guitar', 'drums'].includes(selected)) {
      for (const actor of this.actors) {
        if (!actor.root.visible) continue;
        const centre = actor.root.position.clone().add(new T.Vector3(0, 1.15, 0));
        const away = this.cameraPos.clone().sub(centre);
        if (away.lengthSq() < 1.8 * 1.8) {
          if (away.lengthSq() < .0001) away.set(0, .25, 1);
          this.cameraPos.copy(centre).add(away.normalize().multiplyScalar(1.8));
        }
      }
    }

    if (this.cameraCollision && this.venueProfile && !this.options?.television) {
      const blockers: CameraBlocker[] = this.actors.filter(actor => actor.root.visible).map(actor => ({
        center: actor.root.position.clone().add(new T.Vector3(0, 1.15, 0)), radius: 1.05,
      }));
      // Only detailed foreground fans can engulf a stage lens. Distant instanced
      // stadium spectators do not need per-person collision tests.
      const matrix = new T.Matrix4();
      for (const object of this.scene.children) {
        if (!(object instanceof T.InstancedMesh) || !object.name.startsWith('crowd-variant-')) continue;
        for (let i = 0; i < object.count; i++) {
          object.getMatrixAt(i, matrix);
          // Transform the torso anchor too, so leaning and surfing fans have
          // their safety bubble in the same place as their rendered body.
          const center = new T.Vector3(0, 1.05, 0).applyMatrix4(matrix).applyMatrix4(object.matrixWorld);
          blockers.push({ center, radius: .65 });
        }
      }
      const lens = cameraLensFootprint(this.camera.near, this.camera.aspect);
      const wantedDistance = this.cameraPos.distanceTo(this.targetPos);
      this.cameraPos.copy(safeCameraPose(this.cameraCollision, this.venueProfile, this.cameraPos, this.targetPos, blockers, lens));
      const actualDistance = this.cameraPos.distanceTo(this.targetPos);
      // Preserve the subject's coverage when a wall forces the lens closer,
      // especially on narrow phone displays.
      if (actualDistance > .1 && actualDistance < wantedDistance) {
        shotFov = Math.min(100, 2 * Math.atan(Math.tan(shotFov * Math.PI / 360) * wantedDistance / actualDistance) * 180 / Math.PI);
      }
    }

    // Cut between director lenses: interpolating across the arena travels through
    // the crowd, performers and scenery before arriving at a valid shot.
    const shotCut = selected !== this.sceneKey;
    const lerp = shotCut || this.cameraCollision || this.options?.television || this.options?.externalClock ? 1 : reducedMotion || this.seconds === 0 ? 1 : 1 - Math.exp(-dt * (selected === this.sceneKey ? 2 : 1.1));
    if (lerp === 1) {
      this.camera.position.copy(this.cameraPos); this.lookAt.copy(this.targetPos); this.camera.fov = shotFov;
    } else {
      this.camera.position.lerp(this.cameraPos, lerp); this.lookAt.lerp(this.targetPos, lerp);
      this.camera.fov = T.MathUtils.lerp(this.camera.fov, shotFov, lerp);
    }
    this.camera.updateProjectionMatrix(); this.camera.lookAt(this.lookAt); this.sceneKey = selected;
  }
  private frame = (now: number) => {
    if (this.disposed || !this.hasContext || document.hidden) { this.raf = 0; return; }
    if (this.settings.quality === 'low' && now - this.renderedAt < 1000 / 30) { this.raf = requestAnimationFrame(this.frame); return; }
    this.renderedAt = now;
    const dt = this.last ? Math.min((now - this.last) / 1000, 0.05) : 0; this.last = now;
    if (!this.options?.externalClock && this.settings.playing && this.loaded) this.seconds += dt;
    const t = this.settings.reducedMotion ? 0 : this.seconds;
    this.outdoorAtmosphere?.update(t, this.settings.reducedMotion);
    const rhythm = this.settings.reducedMotion ? 0 : (this.options?.television ? t : this.playback?.rhythmSeconds ?? t);
    const energy = this.playback?.energy ?? this.settings.energy;
    const section = this.playback?.section ?? 'idle';
    const sectionScale = section === 'intro' ? .72
      : section === 'verse' ? .84
      : section === 'chorus' ? 1.08
      : section === 'breakdown' ? .58
      : section === 'solo' ? 1.02
      : section === 'outro' ? 1.12
      : section === 'release' ? .24
      : 1;
    // Resolve blocking from the same playback frame for every actor. Reading
    // previously rendered transforms here made interactions depend on iteration
    // order and replay seeking, and could select a singer as their own partner.
    const states = new Map(this.playback?.performers.map(p => [p.id, p]) ?? []);
    const visibleActors = this.actors.filter(actor => {
      const state = states.get(actor.id);
      return state ? state.visible && !state.walking && !state.turn : actor.root.visible && !actor.walking;
    });
    const singer = visibleActors.find(actor => actor.hasVocals()) ?? visibleActors.find(actor => actor.role === 'vocals');
    const automaticSinger = singer && (!singer.instrumentRig || singer.instrumentRig.family==='voice') ? singer : undefined;
    const automaticState = automaticSinger ? states.get(automaticSinger.id) : undefined;
    const invitation = automaticSingalong(rhythm,section,this.playback?.sectionProgress??0,energy,this.playback?.genre,
      !!automaticState && !!this.playback?.performing && !this.options?.television && !this.options?.djClub && !this.settings.reducedMotion
      && this.playback?.ensembleAccentSeconds===undefined
      && automaticState.travelDistance===undefined && !automaticState.action && ![...states.values()].some(s=>!!s.action)
      && /^(bounce|cheer|roar)$/.test(this.playback?.crowdReaction??''));
    const drummer = visibleActors.find(actor => actor.role === 'drums');
    const stringPlayers = visibleActors.filter(actor => actor.role === 'guitar' || actor.role === 'bass');
    const collectiveElapsed = !this.options?.television && !this.options?.djClub && !this.settings.reducedMotion
      ? this.playback?.ensembleAccentSeconds : undefined;
    const collectiveParticipants = visibleActors.filter(actor => {
      const state=states.get(actor.id);
      return state && !state.action && !actor.instrumentRig?.stationary && !actor.instrumentRig?.seated
        && ['vocals','guitar','bass'].includes(actor.role) && !(actor.hasVocals() && actor.instrumentRig?.family !== 'voice')
        && (state.travelYaw===undefined || Math.abs(state.travelYaw)<.001);
    });
    const collectiveCue = collectiveElapsed !== undefined && collectiveParticipants.length >= 2 && energy > .55 && !/jazz|folk|acoustic|classical/i.test(this.playback?.genre ?? '');
    const interactionClock = ((t % 24) + 24) % 24;
    const active = !this.settings.reducedMotion && (this.playback?.performing ?? true)
      && section !== 'release' && section !== 'intro';
    const interactionWindow = !active || collectiveCue || section === 'breakdown' ? 0
      : smoothMotion((interactionClock - 7.5) / .6) * (1 - smoothMotion((interactionClock - 10.5) / .7));
    const soloProgress = this.playback?.sectionProgress ?? 0;
    const soloWindow = active && section === 'solo'
      ? smoothMotion(soloProgress / .15) * (1 - smoothMotion((soloProgress - .82) / .18)) : 0;
    const drumAccent = active && !this.options?.television && drummer?.instrumentRig?.family === 'kit' ? drumTransitionAccent(section ?? '', soloProgress) : 0;
    const fillWindow = !active || section === 'verse' ? 0
      : smoothMotion((interactionClock - 15.2) / .45) * (1 - smoothMotion((interactionClock - 17.5) / .55));
    const targetPosition = (actor: Musician, height: number) => {
      const state = states.get(actor.id);
      const position = state ? new T.Vector3(...state.position) : actor.root.getWorldPosition(new T.Vector3());
      return position.add(new T.Vector3(0, height, 0));
    };
    const soloist = visibleActors.find(actor => actor.id === this.playback?.focusId);
    const supportMembers=visibleActors.flatMap(actor=>{
      const state=states.get(actor.id);
      return state?[{id:actor.id,position:state.position,available:!state.action && !state.walking && !state.turn && !state.exchanging && state.travelDistance===undefined && (state.partnerBlend??0)<=.001}]:[];
    });
    const support=soloSupportCue(supportMembers.find(member=>member.id===soloist?.id),supportMembers,rhythm,soloProgress,energy,
      active && section==='solo' && !collectiveCue && !this.options?.television && !this.options?.djClub && ![...states.values()].some(state=>!!state.action));
    const paired = !this.options?.television && active && !collectiveCue && section === 'chorus'
      ? stringPlayers.filter(actor => actor.instrumentRig?.family === 'strum' && !actor.instrumentRig.stationary && !actor.hasVocals() && states.has(actor.id) && !states.get(actor.id)?.action && !states.get(actor.id)?.exchanging)
      : [];
    const pair = paired.length >= 2 ? paired.slice(0, 2) : [];
    const pairProgress = this.playback?.sectionProgress ?? 0;
    const outwardPair = new Map<string, number>();
    const duelPair = new Map<string, NonNullable<ReturnType<typeof guitarDuelCue>>>();
    const backPair = new Map<string, NonNullable<ReturnType<typeof backToBackPose>>>();
    if (pair.length === 2) {
      const [first, second] = pair;
      const blockers = this.actors.filter(actor => !pair.includes(actor) && states.get(actor.id)?.visible).map(actor => states.get(actor.id)!.position);
      const a = pairedOutwardYaw(states.get(first.id)!.position, states.get(second.id)!.position, pairProgress, energy, blockers);
      const b = pairedOutwardYaw(states.get(second.id)!.position, states.get(first.id)!.position, pairProgress, energy, blockers);
      if (a && b) { outwardPair.set(first.id, a); outwardPair.set(second.id, b); }
      const firstDuel = guitarDuelCue(states.get(first.id)!.position, states.get(second.id)!.position, pairProgress, energy, false, blockers);
      const secondDuel = guitarDuelCue(states.get(second.id)!.position, states.get(first.id)!.position, pairProgress, energy, true, blockers);
      if (firstDuel && secondDuel) { duelPair.set(first.id, firstDuel); duelPair.set(second.id, secondDuel); }
      const firstPose = backToBackPose(states.get(first.id)!.position, states.get(second.id)!.position, pairProgress, energy, blockers);
      const secondPose = backToBackPose(states.get(second.id)!.position, states.get(first.id)!.position, pairProgress, energy, blockers);
      if (firstPose && secondPose) { backPair.set(first.id, firstPose); backPair.set(second.id, secondPose); }
    }
    const duet = !this.options?.television && active && !collectiveCue && section === 'chorus'
      ? visibleActors.filter(actor => actor.hasVocals() && actor.instrumentRig?.family === 'voice' && !actor.equipment && states.has(actor.id) && !states.get(actor.id)?.action && !states.get(actor.id)?.exchanging).slice(0, 2)
      : [];
    const duetOffsets = new Map<string, ReturnType<typeof duetStageOffset>>();
    let sharedBlend = 0;
    let sharedTarget: T.Vector3 | null = null;
    if (duet.length === 2 && !this.settings.reducedMotion) {
      const a = states.get(duet[0].id)!, b = states.get(duet[1].id)!;
      const blockers = this.actors.filter(actor => !duet.includes(actor) && states.get(actor.id)?.visible).map(actor => states.get(actor.id)!.position);
      if (!a.walking && !b.walking) {
        sharedBlend = sharedMicCue(a.position, b.position, pairProgress, energy, blockers);
        if (sharedBlend > 0) sharedTarget = new T.Vector3((a.position[0]+b.position[0])/2, (a.position[1]+b.position[1])/2 + 1.48, (a.position[2]+b.position[2])/2 + .20);
      }
    }
    if (duet.length === 2) {
      const [first, second] = duet;
      const blockers = this.actors.filter(actor => !duet.includes(actor) && states.get(actor.id)?.visible).map(actor => states.get(actor.id)!.position);
      const a = duetStageOffset(states.get(first.id)!.position, states.get(second.id)!.position, pairProgress, energy, blockers);
      const b = duetStageOffset(states.get(second.id)!.position, states.get(first.id)!.position, pairProgress, energy, blockers);
      if (a.yaw && b.yaw) {
        duetOffsets.set(first.id, a);
        duetOffsets.set(second.id, b);
      }
    }
    // Backing vocalists with guitars stay at their own fixed stand microphone.
    // Reserve the dedicated shared handheld cue for two unencumbered singers.
    let backingPair: [Musician, Musician] | null = null;
    let backingBlend = 0;
    if (!this.options?.television && active && !collectiveCue && section === 'chorus' && sharedBlend === 0) {
      const lead = visibleActors.find(actor => actor.instrumentRig?.family === 'voice' && actor.hasVocals() && states.has(actor.id) && !states.get(actor.id)?.action);
      if (lead) {
        for (const guitarist of stringPlayers) {
          if (!guitarist.hasVocals() || guitarist.instrumentRig?.family !== 'strum' || !states.has(guitarist.id) || (states.get(guitarist.id)?.action || states.get(guitarist.id)?.exchanging)) continue;
          const blockers = visibleActors.filter(actor => actor !== lead && actor !== guitarist && states.has(actor.id)).map(actor => states.get(actor.id)!.position);
          const blend = guitaristVocalCue(states.get(guitarist.id)!.position, states.get(lead.id)!.position, pairProgress, energy, blockers);
          if (blend > backingBlend) { backingBlend = blend; backingPair = [guitarist, lead]; }
        }
      }
    }
    this.actors.forEach(actor => {
      actor.interactionTarget = null;
      actor.interactionStrength = 0;
      actor.soloAcknowledgement = 0;
      actor.pairedStep = null;
      actor.sharedMicBlend = duet.includes(actor) ? sharedBlend : 0;
      actor.sharedMicTarget = actor.sharedMicBlend > 0 ? sharedTarget : null;
      actor.sharedMicGuest = actor.sharedMicBlend > 0 && actor === duet[1];
      if (visibleActors.includes(actor)) {
        let partner: Musician | undefined;
        let strength = 0;
        const duetPartner = duet.length === 2 && duet.includes(actor) ? duet.find(other => other !== actor) : undefined;
        const duetStrength = duetPartner ? duetInteraction(states.get(actor.id)!.position, states.get(duetPartner.id)!.position, this.playback?.sectionProgress ?? 0, energy) : 0;
        if (duetPartner && duetStrength > 0) {
          partner = duetPartner;
          strength = duetStrength;
        } else if (soloWindow > 0 && soloist && actor !== soloist) {
          partner = soloist;
          strength = soloWindow * .85;
          if(support?.id===actor.id){
            strength=Math.max(strength,support.weight*.95);
            actor.soloAcknowledgement=support.weight;
          }
        } else if (drumAccent > 0 && drummer && stringPlayers.includes(actor) && !states.get(actor.id)?.action && !actor.hasVocals()) {
          partner = drummer;
          strength = drumAccent * .55;
        } else if (interactionWindow > 0 && !pair.includes(actor)) {
          const others = stringPlayers.filter(other => other !== actor);
          if (actor === singer && others.length) {
            partner = others[Math.floor(t / 24) % others.length];
            strength = interactionWindow;
          } else if (stringPlayers.includes(actor)) {
            partner = others[0] ?? (singer !== actor ? singer : undefined);
            strength = interactionWindow * .78;
          }
        } else if (fillWindow > 0) {
          partner = actor === drummer ? singer : drummer;
          strength = fillWindow * (actor === singer ? .9 : .7);
        }
        if (partner && partner !== actor) {
          actor.interactionTarget = targetPosition(partner, partner.role === 'drums' ? 1.15 : 1.35);
          actor.interactionStrength = strength;
        }
      }
      if (backingPair?.includes(actor)) {
        const partner = backingPair[0] === actor ? backingPair[1] : backingPair[0];
        actor.interactionTarget = targetPosition(partner, 1.42);
        // Smaller upper-body turn for the guitarist, keeping the stand microphone and fret/pick targets aligned.
        actor.interactionStrength = backingBlend * (actor === backingPair[0] ? .22 : .48);
      }
      const state = states.get(actor.id);
      if (state) {
        const previousPosition = actor.root.position.clone();
        const previousYaw = actor.root.rotation.y;
        const nextPosition = new T.Vector3(...state.position);
        actor.root.visible = state.visible;
        actor.root.position.copy(nextPosition);
        actor.walking = state.walking;
        actor.walkProgress = state.walkProgress;
        actor.travelSpeed = state.travelSpeed;
        actor.stageTurn = state.turn;
        actor.travelDistance = state.travelDistance;
        actor.action = state.action;
        actor.actionProgress = state.actionProgress;
        actor.root.rotation.set(0, 0, 0);
        if (state.partnerId && (state.partnerBlend ?? 0) > 0 && !this.settings.reducedMotion && !this.options?.television) {
          const partner = states.get(state.partnerId);
          if (partner?.visible && !partner.walking) {
            actor.interactionTarget = new T.Vector3(...partner.position).add(new T.Vector3(0,1.35,0));
            actor.interactionStrength = (state.partnerBlend ?? 0) * .85;
          }
        }

        // When the television blocking moves a performer, turn them into the
        // direction of travel so the existing leg cycle reads as walking rather
        // than a character sliding sideways across the studio floor.
        if (state.travelYaw !== undefined && !this.settings.reducedMotion && !this.options?.television) {
          actor.root.rotation.y = state.travelYaw;
        } else if (state.walking && !this.settings.reducedMotion) {
          const travel = nextPosition.clone().sub(previousPosition);
          travel.y = 0;
          actor.root.rotation.y = state.travelDirection && state.walkProgress !== undefined && !this.options?.television
            ? approachTravelYaw(...state.travelDirection, state.walkProgress)
            : stageTravelYaw(travel.x, travel.z, !!this.options?.television, previousYaw);
        }
        if (!this.settings.reducedMotion && state.action === 'dance' && !this.options?.television) {
          actor.root.rotation.y = Math.sin(t * 2) * .24;
          actor.root.position.y += Math.abs(Math.sin(t * 5)) * .06;
        }
        if (!this.settings.reducedMotion && /stage_dive|crowd_surf/.test(state.action ?? '')) { const arc = Math.sin(state.actionProgress * Math.PI); actor.root.position.z += arc * 2.3; actor.root.position.y += arc * .55; actor.root.rotation.x = -arc * Math.PI / 2; }
      }
      actor.restoreEquipmentAnchor();
      actor.performing = this.playback?.performing ?? true;
      actor.performanceSection = section;
      actor.performanceGenre = this.playback?.genre ?? null;
      actor.sectionProgress = this.playback?.sectionProgress ?? 0;
      const focused = !!this.playback?.focusId && actor.id === this.playback.focusId;

      if (!this.options?.television && !this.settings.reducedMotion && actor.performing && !actor.walking && !state?.turn && !state?.exchanging && (state?.travelYaw === undefined || Math.abs(state.travelYaw) < .001)) {
        if (section === 'solo' && focused && !actor.instrumentRig?.stationary) {
          const step = smoothMotion(Math.min(1, (this.playback?.sectionProgress ?? 0) / .18))
            * (1 - smoothMotion(((this.playback?.sectionProgress ?? 0) - .82) / .18));
          actor.root.position.z += .28 * step;
        } else if (section === 'chorus') {
          const crowdOpen = Math.sin(t * .72 + actor.phase) * .045;
          actor.root.rotation.y += crowdOpen;
          if (actor.sharedMicTarget && actor.sharedMicBlend > 0) {
            const direction = Math.sign(actor.sharedMicTarget.x - actor.root.position.x);
            actor.root.position.x += direction * .12 * actor.sharedMicBlend;
            actor.root.rotation.y += direction * .32 * actor.sharedMicBlend;
            actor.interactionTarget = actor.sharedMicTarget;
            actor.interactionStrength = actor.sharedMicBlend * .65;
          }
          const duetOffset = duetOffsets.get(actor.id);
          if (duetOffset) {
            actor.root.position.x += duetOffset.x;
            actor.root.position.z += duetOffset.z;
            actor.root.rotation.y += duetOffset.yaw;
          }
          if (pair.includes(actor)) {
            const other = pair.find(candidate => candidate !== actor)!;
            const baseYaw = pairedStringYaw(states.get(actor.id)!.position, states.get(other.id)!.position, pairProgress, energy);
            const outward = outwardPair.get(actor.id) ?? 0;
            // Blend rather than stack the two poses so the instrument stays
            // within the conservative outward yaw limit.
            const backPose = backPair.get(actor.id);
            const duel = duelPair.get(actor.id);
            if (duel) {
              actor.root.rotation.y += T.MathUtils.lerp(baseYaw, duel.yaw, duel.blend);
              actor.interactionTarget = targetPosition(other, 1.4);
              actor.interactionStrength = duel.blend * .45;
            } else if (backPose) {
              actor.pairedStep = { origin: actor.root.getWorldPosition(new T.Vector3()), dx: backPose.x / backPose.blend, dz: backPose.z / backPose.blend };
              actor.root.position.x += backPose.x;
              actor.root.position.z += backPose.z;
              actor.root.rotation.y += T.MathUtils.lerp(baseYaw, backPose.yaw / backPose.blend, backPose.blend);
            } else {
              actor.root.rotation.y += T.MathUtils.lerp(baseYaw, outward, Math.min(1, Math.abs(outward) / .95));
            }
          }
        } else if (section === 'release') {
          const release = smoothMotion(this.playback?.sectionProgress ?? 0);
          actor.root.rotation.y *= 1 - release;
          if (actor.role === 'vocals') {
            actor.root.position.z += .05 * (1 - release);
          }
        }
      }
      const soloScale = section === 'solo' ? (focused ? 1.2 : .78) : 1;
      const roleScale = section === 'breakdown' && actor.role === 'drums' ? .82
        : section === 'chorus' && (actor.role === 'vocals' || actor.role === 'guitar') ? 1.05
        : section === 'outro' && actor.role === 'drums' ? 1.08
        : 1;
      const actorEnergy = T.MathUtils.clamp(energy * sectionScale * soloScale * roleScale * (1 + .15 * (duelPair.get(actor.id)?.emphasis ?? 0)), 0, 1.25);
      if (this.options?.television && this.venueProfile && state && !actor.walking && actor.performing) {
        const geometry = resolveTotpStudioStageGeometry(this.options.television.stageKey ?? 'main_stage', this.venueProfile);
        const move = studioPerformerMotion(state.position, geometry, t, actor.phase, actorEnergy, section,
          !!actor.equipment || !!actor.instrumentRig?.stationary || !!actor.instrumentRig?.seated, this.settings.reducedMotion);
        actor.root.position.x += move.dx;
        actor.root.position.z += move.dz;
        actor.root.rotation.y += move.yaw;
      }
      actor.audienceInvitation = actor===automaticSinger && invitation && actor.sharedMicBlend<=.001 && !actor.interactionTarget ? invitation : null;
      const expressive = !actor.audienceInvitation && actor.root.visible && actor.performing && !actor.walking && !actor.action && !this.settings.reducedMotion
        && !this.options?.television && !this.options?.djClub && !actor.instrumentRig?.stationary && !actor.instrumentRig?.seated
        && !(state?.partnerBlend && state.partnerBlend > .01) && !actor.pairedStep && actor.sharedMicBlend <= .001 && !duelPair.has(actor.id) && !backPair.has(actor.id)
        && !(actor.hasVocals() && actor.instrumentRig?.family !== 'voice')
        && !state?.turn && (state?.travelYaw === undefined || Math.abs(state.travelYaw) < .001);
      actor.performanceAccent = performanceAccent(t, rhythm, actor.phase, actorEnergy, actor.role, section,
        this.playback?.sectionProgress ?? ((t % 12) / 12), actor.performanceGenre, expressive, !!state);
      const collective = collectiveElapsed !== undefined && state ? ensembleJump(collectiveElapsed, actor.phase, actor.role, actorEnergy,
        this.playback?.sectionProgress ?? 0, actor.performanceGenre, expressive && collectiveCue) : null;
      if (collective) actor.performanceAccent = collective;
      actor.featuredGuitarSolo = expressive && focused && section==='solo' && !state?.exchanging && !collective;
      actor.expressiveVocals = !this.options?.television && !this.options?.djClub;
      actor.responsiveCloth = !this.options?.television && !this.options?.djClub;
      actor.songEndingActive=section==='release' && !!state && state.visible && actor.performing && !state.walking && !state.action && !state.turn && !state.exchanging && state.travelDistance===undefined && !this.settings.reducedMotion && !this.options?.television && !this.options?.djClub && this.playback?.finaleProgress===undefined;
      actor.soloKneel = soloKneelAmount(section,this.playback?.sectionProgress ?? 0,actorEnergy,actor.performanceGenre,
        expressive && focused && !!state && state.travelDistance===undefined && !state.exchanging && !collective
        && actor.instrumentRig?.root.userData.instrumentId==='electric_guitar');
      const drummerFlourish = actor.role === 'drums' && actor.instrumentRig?.family === 'kit' && actor.root.visible && actor.performing
        && !actor.walking && !actor.action && !this.settings.reducedMotion && !this.options?.television && !this.options?.djClub;
      actor.stageFlourish = stageFlourish(t, rhythm, actor.phase, actorEnergy, actor.role, section,
        this.playback?.sectionProgress ?? ((t % 12) / 12), actor.performanceGenre,
        ((expressive && !collective) || drummerFlourish) && !actor.songEndingActive);
      if (drummerFlourish && collectiveCue) actor.stageFlourish.drum = Math.max(actor.stageFlourish.drum, ensembleLightLift(collectiveElapsed,false)*.85);
      // Only replay-driven roots have an immutable base Y each frame. Never accumulate lift in the demo.
      if (state) actor.root.position.y += actor.performanceAccent.lift;
      actor.update(this.playback && !this.playback.performing && !actor.walking ? 0 : t, actorEnergy, this.settings.reducedMotion, this.playback && !this.playback.performing && !actor.walking ? 0 : rhythm);
    });
    if (this.options?.television?.stageKey) this.crowd?.setTelevisionStage(this.options.television.stageKey);
    const releaseProgress = section === 'release' ? (this.playback?.sectionProgress ?? 0) : 0;
    const crowdEnergy = section === 'release'
      ? Math.max(energy, T.MathUtils.lerp(.82, .52, smoothMotion(releaseProgress)))
      : energy;
    const crowdReaction = section === 'release'
      ? 'applause'
      : this.playback?.crowdReaction ?? (this.previewCrowdReaction === 'auto' ? 'bounce' : this.previewCrowdReaction);
    const featuredActor = this.actors.find(actor => actor.id === this.playback?.focusId && actor.root.visible && actor.performing);
    const focusProgress = this.playback?.sectionProgress ?? 0;
    const featuredReaction = !this.options?.television && !this.settings.reducedMotion && section === 'solo' && featuredActor
      ? { x: featuredActor.root.position.x, strength: smoothMotion(focusProgress / .15) * (1 - smoothMotion((focusProgress - .8) / .2)) * T.MathUtils.clamp(crowdEnergy, 0, 1) }
      : undefined;
    const cueSinger = !this.options?.television && !this.settings.reducedMotion
      ? this.actors.find(actor => actor.root.visible && !actor.walking && actor.hasVocals() &&
          (!actor.instrumentRig || actor.instrumentRig.family === 'voice') && /^(wave|singalong|crowd_interaction)$/.test(actor.action ?? ''))
      : undefined;
    const automaticCue = automaticSinger?.audienceInvitation;
    const reach = Math.max(10,Math.min(65,(this.venueProfile?.crowdDepth??10)*.8));
    const singerCue = cueSinger && cueSinger.action
      ? { x: cueSinger.root.position.x, action: cueSinger.action, progress: cueSinger.actionProgress, reach }
      : automaticSinger && automaticCue ? {x:automaticSinger.root.position.x,action:'singalong',...automaticCue,reach} : undefined;
    this.crowd?.setContactShadows(this.nightConcert && !!this.options?.externalClock && this.settings.quality!=='low',this.playback?.houseLight??0);
    this.crowd?.update(t, this.playback?.crowd ?? this.settings.crowd, crowdEnergy, this.settings.reducedMotion, this.crowdTuning, crowdReaction, this.playback?.crowdCueProgress, {
      featuredReaction, singerCue, attendanceMotion: this.playback?.attendanceMotion,
      genre: this.options?.television ? null : this.playback?.genre ?? null,
      rhythmSeconds: rhythm, previousReaction: this.options?.television ? crowdReaction : this.playback?.crowdPreviousReaction, reactionElapsed: this.options?.television ? undefined : this.playback?.crowdReactionElapsed,
    });
    if (this.distantAudience) {
      const occupancy = this.playback?.occupancy ?? this.settings.crowd;
      updateVenueAudience(this.distantAudience, occupancy, t, this.settings.reducedMotion, crowdEnergy, Math.round(160 * (this.playback?.crowd ?? this.settings.crowd)), crowdReaction, {
        singerCue, genre: this.options?.television ? null : this.playback?.genre ?? null, attendanceMotion: this.playback?.attendanceMotion, rhythmSeconds: rhythm, previousReaction: this.options?.television ? crowdReaction : this.playback?.crowdPreviousReaction, reactionElapsed: this.options?.television ? undefined : this.playback?.crowdReactionElapsed,
      });
    }
    this.updateTelevisionPresenter(t);
    this.updateTelevisionCrew(t);
    this.updateEffects();
    this.houseFill.intensity = this.lightBalance.house * T.MathUtils.clamp(this.playback?.houseLight ?? 0, 0, 1);
    this.updateCrowdDepthShade?.(this.playback?.occupancy ?? this.settings.crowd,this.playback?.houseLight??0);
    this.updateCurtain?.(this.playback?.curtainOpening ?? 1);
    const bridge=songBridgeLighting(this.playback?.songLightingBridge??0,this.nightConcert && !this.settings.reducedMotion && !this.playback?.effect && this.playback?.finaleProgress===undefined && !this.playback?.entranceFocusId);
    const playbackLight = T.MathUtils.lerp(this.playback?.lightLevel ?? 1,bridge.level,bridge.blend);
    const baseBeamCount = Math.min(4, this.lights.length);
    const lightingSection = this.options?.television ? undefined : this.playback?.entranceFocusId ? 'solo' : section;
    const lightingShape = lightingSection ? sectionLight(lightingSection, this.playback?.sectionProgress) : { intensity: 1 };
    if (this.nightConcert && this.venueProfile && !this.outdoorAtmosphere) {
      this.fog.density = concertAtmosphere(this.venueProfile, this.settings.reducedMotion ? undefined : lightingSection, this.playback?.sectionProgress ?? 0);
    }
    const accent = genreLightAccent(this.options?.television ? null : this.playback?.genre, lightingSection, this.playback?.sectionProgress ?? 0, this.settings.reducedMotion);
    const look = LOOKS[this.settings.look];
    const leftAccent = this.leftLightAccent.set(look.left), rightAccent = this.rightLightAccent.set(look.right);
    if (accent) {
      leftAccent.lerp(this.accentScratch.set(accent.left), accent.mix);
      rightAccent.lerp(this.accentScratch.set(accent.right), accent.mix);
    }
    const songPalette = this.nightConcert ? songLightPalette(this.playback?.songLightingKey ?? '',this.playback?.genre,section,
      this.playback?.sectionProgress ?? 0,this.settings.reducedMotion) : null;
    if (songPalette) {
      leftAccent.lerp(this.accentScratch.set(songPalette.left),songPalette.mix);
      rightAccent.lerp(this.accentScratch.set(songPalette.right),songPalette.mix);
    }
    if(bridge.blend>0){
      leftAccent.lerp(this.accentScratch.set('#b8c6e0'),bridge.colorMix);
      rightAccent.lerp(this.accentScratch.set('#e1c6a4'),bridge.colorMix);
    }
    const endingWarmth=this.playback?.finaleProgress!==undefined?finalePresentation(this.playback.finaleProgress,this.settings.reducedMotion).warmth:0;
    if(this.nightConcert && endingWarmth>0) {
      leftAccent.lerp(this.accentScratch.set('#ffe1b5'),endingWarmth*.8);
      rightAccent.lerp(this.accentScratch.set('#ffd49a'),endingWarmth*.8);
    }
    this.updateStageScreens?.(stageScreenCue(this.playback?.songLightingKey??'',t,section,this.playback?.sectionProgress??0,energy,playbackLight,this.playback?.genre,
      !!this.playback?.performing && !this.settings.reducedMotion && this.settings.quality!=='low',this.playback?.finaleProgress!==undefined),leftAccent,rightAccent);
    const smokeEffect = this.playback?.effect;
    const explicitSmoke = this.effectsEnabled && smokeEffect && /^(smoke|fog|stage_smoke|dry_ice|haze)$/.test(smokeEffect.type)
      ? Math.sin(Math.PI*T.MathUtils.clamp(smokeEffect.progress,0,1))*smokeEffect.intensity*this.effectsIntensity : 0;
    const mist=stageMistCue(lightingSection,this.playback?.sectionProgress??0,energy,playbackLight,this.playback?.genre,this.settings.quality,
      !!this.updateStageMist && this.settings.haze && !this.settings.reducedMotion && this.playback?.finaleProgress===undefined && !!this.playback?.performing,explicitSmoke);
    this.updateStageMist?.(t,mist,leftAccent,rightAccent);
    const dramatic = dramaticLightCue(lightingSection,this.playback?.sectionProgress ?? 0,this.settings.reducedMotion);
    const audienceSweep=this.venueProfile && this.audienceSweepIndex>=0 ? audienceSweepCue(this.venueProfile,t,section,this.playback?.sectionProgress??0,energy,this.playback?.occupancy??0,
      this.nightConcert && !!this.playback?.performing && this.settings.quality!=='low' && !this.settings.reducedMotion && !collectiveCue && this.playback?.finaleProgress===undefined) : null;
    const collectiveLight = collectiveCue ? ensembleLightLift(collectiveElapsed,this.settings.reducedMotion) : 0;
    // Preserve neutral front lights, and keep each physical beam matched to its lamp.
    this.lights.forEach((light, i) => {
      if (i >= 4) return;
      light.color.copy(i % 2 === 0 ? leftAccent : rightAccent);
      this.lenses[i]?.emissive.copy(light.color);
    });
    this.beams.forEach((beam, i) => {
      const color = i < baseBeamCount ? this.lights[i].color : beam.position.x <= 0 ? leftAccent : rightAccent;
      (beam.material as T.ShaderMaterial).uniforms.color.value.copy(color);
    });
    const focusActor = this.actors.find(actor => actor.root.visible && actor.id === (this.playback?.entranceFocusId ?? this.playback?.focusId));
    const focus = focusActor?.root.position.toArray() as [number, number, number] | undefined;
    const lead = focusActor ?? this.actors.find(actor => actor.root.visible && actor.hasVocals()) ?? this.actors.find(actor => actor.root.visible);
    const secondaryActor = this.actors.find(actor => actor.root.visible && actor !== lead && (actor.role === 'guitar' || actor.role === 'bass')) ?? lead;
    const leadMark = lead?.root.position.toArray() as [number,number,number] | undefined;
    const secondaryMark = secondaryActor?.root.position.toArray() as [number,number,number] | undefined;
    // Spare front keys illuminate other members rather than duplicating the lead spotlight.
    const ensembleMarks = this.actors.filter(actor=>actor.root.visible && actor !== lead && actor !== secondaryActor).map(actor=>actor.root.position.toArray() as [number,number,number]);
    this.lights.forEach((light, i) => {
      const releaseLight = section === 'release' ? T.MathUtils.lerp(T.MathUtils.lerp(1, .72, smoothMotion(releaseProgress)),1,bridge.blend) : 1;
      light.intensity = (i < 4 ? 90 : 72) * (this.venueProfile?.production === 'portable' ? .4 : this.venueProfile ? Math.pow((this.venueProfile.rigHeight - this.venueProfile.stageHeight) / 5.3, 1.3) : 1) * playbackLight * releaseLight * lightingShape.intensity * this.lightBalance.spotlight;
      if (this.nightConcert && this.venueProfile) {
        const cue = nightSpotCue(this.venueProfile, light.position.toArray() as [number,number,number], i, this.lights.length, t,
          lightingSection, this.playback?.sectionProgress ?? 0, this.settings.reducedMotion, leadMark, secondaryMark, ensembleMarks);
        light.target.position.set(...cue.target);
        light.intensity *= cue.strength * (cue.front ? dramatic.front*bridge.front : dramatic.rim*bridge.rim) * (1 + collectiveLight * (cue.front ? .10 : .24));
        const sweep = i===this.audienceSweepIndex && !cue.front ? audienceSweep : null;
        if(sweep){
          light.target.position.lerp(this.beamDirection.set(...sweep.target),sweep.blend);
          // Limit output as the cone enters the audience; never increase global fill.
          light.intensity *= T.MathUtils.lerp(1,sweep.intensity,sweep.blend);
        }
        light.angle = sweep ? T.MathUtils.lerp(cue.angle,sweep.angle,sweep.blend) : cue.angle;
        light.penumbra = sweep ? T.MathUtils.lerp(cue.penumbra,sweep.penumbra,sweep.blend) : cue.penumbra;
        light.distance = light.position.distanceTo(light.target.position) * 1.18;
        // The shadow camera tracks the actual cone and cutoff in SpotLightShadow.updateMatrices.
        // Avoid shadow maps extending far beyond the illuminated stage.
        if (cue.color) light.color.set(cue.color); else light.color.copy(i % 2 === 0 ? leftAccent : rightAccent);
        if(sweep) light.color.lerp(this.accentScratch.set('#c0cde2'),sweep.blend*.55);
        this.lenses[i]?.emissive.copy(light.color);
        const movingHead = this.motorizedHeads[i];
        if (movingHead) aimMotorizedHead(movingHead, light.position, light.target.position);
        if (i < baseBeamCount) {
          const beam = this.beams[i];
          if (beam) {
            const uniforms = (beam.material as T.ShaderMaterial).uniforms;
            uniforms.color.value.copy(light.color);
            uniforms.opacity.value = .035 * bridge.beam * cue.beam * cue.strength * (cue.front ? dramatic.front : dramatic.rim * dramatic.beam * mist.beam) * this.lightBalance.haze * Math.min(1,playbackLight);
            if(sweep) uniforms.opacity.value *= T.MathUtils.lerp(1,.58,sweep.blend);
            const reach = light.position.distanceTo(light.target.position) / 5.6;
            const width = Math.max(.28, reach * Math.tan(light.angle) * 1.9);
            beam.scale.set(width,reach,width);
            beam.quaternion.setFromUnitVectors(this.beamDown,this.beamDirection.subVectors(light.target.position,light.position).normalize());
          }
        }
        return;
      }
      if (i >= baseBeamCount) return;
      const beam = this.beams[i];
      if (this.venueProfile) {
        const cue = venueBeamCue(this.venueProfile, light.position.toArray() as [number, number, number], i, t, playbackLight * releaseLight, this.settings.reducedMotion, lightingSection, this.playback?.sectionProgress, focus);
        light.target.position.set(...cue.target);
        const movingHead = this.motorizedHeads[i];
        if (movingHead) aimMotorizedHead(movingHead, light.position, light.target.position);
        if (beam) (beam.material as T.ShaderMaterial).uniforms.opacity.value = cue.opacity * this.lightBalance.haze;
      } else {
        light.target.position.x = ((i - 1.5) * 1.4 + Math.sin(t * .35 + i * 1.4) * (this.settings.reducedMotion ? 0 : 1.4));
      }
      if (beam) {
        const reach = light.position.distanceTo(light.target.position) / 5.6;
        beam.scale.set(Math.max(1, reach * .62), reach, Math.max(1, reach * .62));
        beam.quaternion.setFromUnitVectors(this.beamDown, this.beamDirection.subVectors(light.target.position, light.position).normalize());
      }
    });
    if (this.venueProfile) this.beams.slice(baseBeamCount).forEach((beam, i) => {
      const p = this.venueProfile!;
      const cue = venueBeamCue(p, beam.position.toArray() as [number, number, number], baseBeamCount + i, t, playbackLight, this.settings.reducedMotion, lightingSection, this.playback?.sectionProgress, focus);
      const target = this.beamDirection.set(...cue.target);
      const head=this.supplementaryHeads.get(beam.userData.fixtureIndex);
      if(head && beam.visible && this.nightConcert) aimMotorizedHead(head,beam.position,target);
      const reach = beam.position.distanceTo(target) / 5.6;
      const width = this.nightConcert ? Math.max(.32,reach*.36) : Math.max(1,reach*.52);
      beam.scale.set(width, reach, width);
      beam.quaternion.setFromUnitVectors(this.beamDown, target.sub(beam.position).normalize());
      (beam.material as T.ShaderMaterial).uniforms.opacity.value = cue.opacity * bridge.beam * this.lightBalance.haze * (this.nightConcert ? dramatic.rim * dramatic.beam * mist.beam : 1);
    });
    this.cymbals.forEach((object, i) => { object.rotation.z = this.settings.reducedMotion ? 0 : Math.sin(rhythm * 12.56 + i) * 0.012 * this.settings.energy; });
    if(this.updateStageContact){
      const enabled=this.loaded && this.settings.quality!=='low';
      let count=0;
      if(enabled) for(const actor of this.actors){
        if(!actor.root.visible)continue;
        for(const side of ['L','R']){
          const foot=actor.bones.get('Foot.'+side);
          if(!foot)continue;
          const point=this.contactFeet[count]??new T.Vector3();
          foot.getWorldPosition(point);this.contactFeet[count++]=point;
        }
      }
      this.contactFeet.length=count;
      this.updateStageContact(this.contactFeet,enabled,this.playback?.houseLight??0);
    }
    this.particles.rotation.y = t * 0.008; this.moveCamera(dt);
    this.renderer.info.reset();
    if(this.stageScreenFeed){
      const enabled=this.loaded && this.settings.quality==='high' && !this.settings.reducedMotion && !!this.playback?.performing
        && this.playback.finaleProgress===undefined && !this.playback.entranceFocusId && section!=='idle' && section!=='release';
      const subject=enabled?screenFeedSubject(this.actors.map(actor=>({id:actor.id,role:actor.role,position:actor.root.position.toArray() as [number,number,number],visible:actor.root.visible,vocals:actor.hasVocals()})),t,section,this.playback?.focusId??null):undefined;
      this.stageScreenFeed.update(t,subject,enabled);
    }
    this.composer.render();
    if (this.firstFramePending && this.loaded && this.hasContext) {
      this.firstFramePending = false;
      this.onState('ready');
    }
    this.frames++;
    if (now - this.sampleAt >= 1000) { this.onStats({ fps: this.sampleAt ? Math.round(this.frames * 1000 / (now - this.sampleAt)) : 0, drawCalls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles, seconds: this.seconds }); this.sampleAt = now; this.frames = 0; }
    this.raf = requestAnimationFrame(this.frame);
  };
  private updateTelevisionPresenter(t: number) {
    if (!this.options?.television || this.venueProfile?.kind !== 'tv_studio') return;
    const presenter = this.scene.getObjectByName(`totp-presenter-${(this.options.television.presenterKey ?? 'alex_rayne').replaceAll('_', '-')}`)
      ?? this.scene.children.find(child => child.name.startsWith('totp-presenter-'));
    if (!presenter) return;

    const onCamera = this.settings.camera === 'tv_presenter_wide' || this.settings.camera === 'tv_presenter_close';
    const reduced = this.settings.reducedMotion;
    const energy = onCamera ? 1 : .28;
    const phrase = reduced ? 0 : Math.sin(t * 1.35);
    const emphasis = reduced ? 0 : Math.max(0, Math.sin(t * 2.15));

    presenter.rotation.y = Math.PI * .08 + phrase * .045 * energy;
    presenter.rotation.z = phrase * .012 * energy;
    presenter.position.y = reduced ? 0 : Math.max(0, Math.sin(t * 2.7)) * .012 * energy;

    const leftArm = presenter.getObjectByName('totp-presenter-left-arm');
    const rightArm = presenter.getObjectByName('totp-presenter-right-arm');
    const mic = presenter.getObjectByName('totp-presenter-microphone');

    if (leftArm) {
      leftArm.rotation.z = -.18 - emphasis * .42 * energy;
      leftArm.rotation.y = phrase * .16 * energy;
    }
    if (rightArm) {
      rightArm.rotation.z = .08 + emphasis * .16 * energy;
      rightArm.rotation.y = -phrase * .08 * energy;
    }
    if (mic) {
      mic.rotation.y = -phrase * .04 * energy;
      mic.rotation.z = emphasis * .05 * energy;
    }

    if (onCamera && !reduced) {
      const stageKey = this.options.television.stageKey ?? 'main_stage';
      const [stageX] = totpStudioStageCenter(stageKey, this.venueProfile);
      presenter.rotation.y += T.MathUtils.clamp(stageX / 18, -.22, .22) * emphasis;
    }
  }

  private updateTelevisionCrew(t: number) {
    if (!this.options?.television || this.venueProfile?.kind !== 'tv_studio') return;
    const reduced = this.settings.reducedMotion;
    const stageKey = this.options.television.stageKey ?? 'main_stage';
    const [targetX, targetY, targetZ] = totpStudioStageCenter(stageKey, this.venueProfile);
    const target = new T.Vector3(targetX, targetY, targetZ);

    const panHead = (cameraName: string, phase: number) => {
      const camera = this.scene.getObjectByName(cameraName);
      if (!camera) return;
      const head = camera.children.find(child => child.name.includes('camera-head'));
      if (!head) return;
      const world = camera.getWorldPosition(new T.Vector3());
      const dx = target.x - world.x;
      const dz = target.z - world.z;
      const desired = Math.atan2(-dx, -dz) - camera.rotation.y;
      head.rotation.y = desired + (reduced ? 0 : Math.sin(t * .22 + phase) * .025);
      head.rotation.x = reduced ? 0 : Math.sin(t * .18 + phase) * .012;
    };

    panHead('totp-camera-pedestal-left', 0);
    panHead('totp-camera-pedestal-right', 1.8);
    panHead('totp-camera-handheld', 3.3);
    panHead('totp-camera-shoulder-left', 4.6);
    panHead('totp-camera-stage-b', 5.7);

    const handheld = this.scene.getObjectByName('totp-camera-handheld');
    if (handheld) {
      const baseX = this.venueProfile.stageWidth * .24;
      handheld.position.x = baseX + (reduced ? 0 : Math.sin(t * .34) * .12);
      handheld.position.z = 2.4 + (reduced ? 0 : Math.cos(t * .27) * .08);
    }

    const jibHead = this.scene.getObjectByName('totp-camera-jib-head');
    if (jibHead) {
      jibHead.rotation.y = reduced ? 0 : Math.sin(t * .2) * .18;
      jibHead.rotation.x = reduced ? 0 : -.08 + Math.sin(t * .16 + .8) * .05;
      const jibBaseY = Number(jibHead.userData.baseY ?? jibHead.position.y);
      jibHead.userData.baseY = jibBaseY;
      jibHead.position.y = jibBaseY + (!reduced && (this.settings.camera === 'tv_crane' || this.settings.camera === 'front') ? Math.sin(t * .24) * .025 : 0);
    }

    const operators = [
      this.scene.getObjectByName('totp-operator-left'),
      this.scene.getObjectByName('totp-operator-right'),
      this.scene.getObjectByName('totp-operator-handheld'),
      this.scene.getObjectByName('totp-operator-shoulder-left'),
      this.scene.getObjectByName('totp-operator-stage-b'),
      this.scene.getObjectByName('totp-operator-jib'),
    ].filter(Boolean) as T.Object3D[];

    operators.forEach((operator, index) => {
      const world = operator.getWorldPosition(new T.Vector3());
      const dx = target.x - world.x;
      const dz = target.z - world.z;
      const desired = Math.atan2(dx, dz);
      operator.rotation.y = desired + (reduced ? 0 : Math.sin(t * .19 + index) * .025);
      operator.rotation.z = reduced ? 0 : Math.sin(t * .65 + index * 1.7) * .01;
    });

    const idleCrewNames = [
      'totp-camera-assistant-left',
      'totp-camera-assistant-right',
      'totp-floor-manager',
      'totp-floor-assistant',
      'totp-boom-operator',
      'totp-producer',
      'totp-lighting-tech',
      'totp-sound-tech',
      'totp-runner',
      'totp-stagehand',
    ];
    this.scene.traverse(crew => {
      if (!crew.userData.crew) return;
      const index = idleCrewNames.indexOf(crew.name);
      if (index < 0) return;
      const baseYaw = Number(crew.userData.baseYaw ?? crew.rotation.y);
      crew.rotation.y = baseYaw + (reduced ? 0 : Math.sin(t * (.16 + index * .004) + index * .74) * .055);
      crew.rotation.z = reduced ? 0 : Math.sin(t * .52 + index * 1.13) * .008;
      crew.position.y = reduced ? 0 : Math.max(0, Math.sin(t * .9 + index * .66)) * .006;
      const head = crew.getObjectByName('totp-camera-operator-head');
      if (head) {
        head.rotation.y = reduced ? 0 : Math.sin(t * .24 + index * .81) * .06;
        head.rotation.x = reduced ? 0 : Math.sin(t * .31 + index * .47) * .018;
      }
    });

    const boomRig = this.scene.getObjectByName('totp-boom-rig');
    if (boomRig) {
      const baseYaw = Number(boomRig.userData.baseYaw ?? 0);
      boomRig.rotation.y = baseYaw + (reduced ? 0 : Math.sin(t * .18) * .025);
      boomRig.rotation.z = reduced ? 0 : Math.sin(t * .23 + .7) * .008;
    }

    const controlArea = this.scene.getObjectByName('totp-production-control-area');
    if (controlArea) {
      let screenIndex = 0;
      controlArea.traverse(object => {
        if (!(object instanceof T.Mesh) || object.name !== 'totp-control-monitor-screen') return;
        const material = object.material;
        if (material instanceof T.MeshStandardMaterial) {
          material.emissiveIntensity = reduced ? .72 : .62 + (Math.sin(t * .7 + screenIndex * 1.4) * .5 + .5) * .28;
        }
        screenIndex += 1;
      });
    }
  }

  private updateEffects() {
    const effect = this.playback?.effect;
    const visible = !!effect && this.effectsEnabled && !this.settings.reducedMotion;
    if (visible && !this.confetti) {
      const random = seededRandom(this.options?.venue.seed ?? 712), positions = new Float32Array(180 * 3), colors = new Float32Array(180 * 3);
      for (let i = 0; i < 180; i++) { positions.set([(random() - .5) * 11, random() * 5, -4 + random() * 4], i * 3); colors.set(new T.Color().setHSL(random(), .8, .6).toArray(), i * 3); }
      const geometry = new T.BufferGeometry(); geometry.setAttribute('position', new T.BufferAttribute(positions, 3)); geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
      this.confetti = new T.Points(geometry, new T.PointsMaterial({ vertexColors: true, size: .045, transparent: true, depthWrite: false })); this.scene.add(this.confetti);
    }
    if (this.confetti) {
      this.confetti.visible = visible && /confetti|special_effect/.test(effect?.type ?? '');
      if (effect) { this.confetti.position.y = 5 - effect.progress * 6; this.confetti.rotation.y = effect.progress * .4; (this.confetti.material as T.PointsMaterial).opacity = Math.sin(effect.progress * Math.PI) * effect.intensity * this.effectsIntensity; }
    }
    this.bloom.strength = (this.settings.quality === 'high' ? .26 : .16) * this.lightBalance.bloom + (visible && effect ? Math.sin(effect.progress * Math.PI) * effect.intensity * this.effectsIntensity * .25 : 0);
  }
  private start() { if (!this.raf && !this.disposed && !this.assetsFailed && this.hasContext && !document.hidden) { this.last = 0; this.sampleAt = 0; this.frames = 0; this.renderedAt = 0; this.raf = requestAnimationFrame(this.frame); } }
  private visibilityChanged = () => { if (document.hidden) { cancelAnimationFrame(this.raf); this.raf = 0; } else this.start(); };
  private contextLost = (event: Event) => { event.preventDefault(); this.hasContext = false; cancelAnimationFrame(this.raf); this.raf = 0; this.onState('error', 'The graphics connection was interrupted. Retry to restore the scene.'); };
  private contextRestored = () => { this.onState('error', 'The graphics connection is restored. Retry to rebuild the stage lighting and materials.'); };
  private disposeScene() {
    this.stageScreenFeed?.dispose(); this.stageScreenFeed=null;
    this.updateCrowdDepthShade=null;this.updateStageContact=null;this.contactFeet.length=0;
    this.crowd?.dispose();
    this.cameraCollision = null;
    const geometries = new Set<T.BufferGeometry>(), materials = new Set<T.Material>(), textures = new Set<T.Texture>();
    this.scene.traverse(object => {
      const mesh = object as T.Mesh; if (mesh.geometry) geometries.add(mesh.geometry);
      if (mesh.material) (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach(mat => { materials.add(mat); Object.values(mat).forEach(value => { if (value instanceof T.Texture) textures.add(value); }); });
      if (object instanceof T.SkinnedMesh) object.skeleton.dispose();
      if (object instanceof T.SpotLight) object.shadow.dispose();
    });
    geometries.forEach(g => g.dispose()); textures.forEach(t => t.dispose()); materials.forEach(m => m.dispose()); this.scene.clear();
  }
  destroy() {
    if (this.disposed) return;
    this.disposed = true; cancelAnimationFrame(this.raf); this.resizeObserver?.disconnect(); document.removeEventListener('visibilitychange', this.visibilityChanged);
    this.canvas.removeEventListener('webglcontextlost', this.contextLost); this.canvas.removeEventListener('webglcontextrestored', this.contextRestored);
    this.disposeScene(); this.environment?.dispose(); this.composer?.passes.forEach(pass => pass.dispose()); this.composer?.dispose(); this.renderer?.dispose();
  }
}
