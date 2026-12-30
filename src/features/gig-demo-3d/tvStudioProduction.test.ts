import { describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { buildTvStudioProduction, updateTvStudioMonitors } from './tvStudioProduction';
import { resolveVenueProfile } from './venueProfile';
import { resolveTotpStudioStageGeometry } from './totpStudioGeometry';

describe('Top of the Pops TV studio production', () => {
  it('adds presenter, cameras, operators, jib, monitors and four performance zones to the TV studio', () => {
    const root = new T.Group();
    buildTvStudioProduction(root, resolveVenueProfile({ type: 'tv_studio' }));

    expect(root.getObjectByName('totp-presenter-alex-rayne')).toBeTruthy();
    expect(root.getObjectByName('totp-presenter-left-arm')).toBeTruthy();
    expect(root.getObjectByName('totp-presenter-right-arm')).toBeTruthy();
    expect(root.getObjectByName('totp-presenter-microphone')).toBeTruthy();
    expect(root.getObjectByName('totp-camera-pedestal-left')).toBeTruthy();
    expect(root.getObjectByName('totp-camera-pedestal-right')).toBeTruthy();
    expect(root.getObjectByName('totp-camera-handheld')).toBeTruthy();
    expect(root.getObjectByName('totp-camera-jib')).toBeTruthy();
    expect(root.getObjectByName('totp-camera-jib-head')).toBeTruthy();
    expect(root.getObjectByName('totp-camera-shoulder-left')).toBeTruthy();
    expect(root.getObjectByName('totp-camera-stage-b')).toBeTruthy();
    expect(root.getObjectByName('totp-camera-pedestal-left')?.getObjectByName('totp-pedestal-camera-head')).toBeTruthy();
    expect(root.getObjectByName('totp-camera-pedestal-right')?.getObjectByName('totp-pedestal-camera-head')).toBeTruthy();
    expect(root.getObjectByName('totp-camera-handheld')?.getObjectByName('totp-handheld-camera-head')).toBeTruthy();
    expect(root.getObjectByName('totp-operator-left')).toBeTruthy();
    expect(root.getObjectByName('totp-operator-right')).toBeTruthy();
    expect(root.getObjectByName('totp-operator-handheld')).toBeTruthy();
    expect(root.getObjectByName('totp-operator-shoulder-left')).toBeTruthy();
    expect(root.getObjectByName('totp-operator-stage-b')).toBeTruthy();
    expect(root.getObjectByName('totp-operator-jib')).toBeTruthy();
    expect(root.getObjectByName('totp-camera-assistant-left')).toBeTruthy();
    expect(root.getObjectByName('totp-camera-assistant-right')).toBeTruthy();
    expect(root.getObjectByName('totp-floor-manager')).toBeTruthy();
    expect(root.getObjectByName('totp-floor-assistant')).toBeTruthy();
    expect(root.getObjectByName('totp-boom-operator')).toBeTruthy();
    expect(root.getObjectByName('totp-producer')).toBeTruthy();
    expect(root.getObjectByName('totp-lighting-tech')).toBeTruthy();
    expect(root.getObjectByName('totp-sound-tech')).toBeTruthy();
    expect(root.getObjectByName('totp-runner')).toBeTruthy();
    expect(root.getObjectByName('totp-stagehand')).toBeTruthy();
    expect(root.getObjectByName('totp-operator-left')?.getObjectByName('totp-camera-operator-head')).toBeTruthy();
    expect(root.getObjectByName('totp-operator-right')?.getObjectByName('totp-camera-operator-head')).toBeTruthy();
    expect(root.getObjectByName('totp-operator-handheld')?.getObjectByName('totp-camera-operator-head')).toBeTruthy();
    expect(root.getObjectByName('totp-zone-main-stage')).toBeTruthy();
    expect(root.getObjectByName('totp-zone-stage-b')).toBeTruthy();
    expect(root.getObjectByName('totp-zone-rock-stage')).toBeTruthy();
    expect(root.getObjectByName('totp-zone-studio-floor')).toBeTruthy();
    expect(root.getObjectByName('totp-stage-b-ring')).toBeTruthy();
    expect(root.getObjectByName('totp-rock-amp-stack')).toBeTruthy();
    expect(root.getObjectByName('totp-studio-floor-ring-outer')).toBeTruthy();
    expect(root.getObjectByName('totp-studio-infrastructure')).toBeTruthy();
    expect(root.getObjectByName('totp-studio-floor-texture')).toBeTruthy();
    expect(root.getObjectByName('totp-softbox-key-left')).toBeTruthy();
    expect(root.getObjectByName('totp-dolly-track')).toBeTruthy();
    expect(root.getObjectByName('totp-road-case-left')).toBeTruthy();
    expect(root.getObjectByName('totp-cable-reel')).toBeTruthy();
    expect(root.getObjectByName('totp-boom-microphone')).toBeTruthy();
    expect(root.getObjectByName('totp-on-air-lightbox')).toBeTruthy();
    expect(root.getObjectByName('totp-studio-shell')).toBeTruthy();
    expect(root.getObjectByName('totp-studio-drape-rear')).toBeTruthy();
    expect(root.getObjectByName('totp-studio-drape-left')).toBeTruthy();
    expect(root.getObjectByName('totp-studio-drape-right')).toBeTruthy();
    expect(root.getObjectByName('totp-backstage-flat-left')).toBeTruthy();
    expect(root.getObjectByName('totp-production-control-area')).toBeTruthy();
    expect(root.getObjectByName('totp-vision-mix-desk')).toBeTruthy();
    expect(root.getObjectByName('totp-audio-rack')).toBeTruthy();
    expect(root.getObjectByName('totp-lighting-console')).toBeTruthy();
    expect(root.getObjectByName('totp-coiled-cable-left')).toBeTruthy();
    expect(root.getObjectByName('totp-speaker-wedge-left')).toBeTruthy();
    expect(root.getObjectByName('totp-spare-camera-tripod')).toBeTruthy();
    expect(root.getObjectByName('totp-utility-cart')).toBeTruthy();

    const teleprompters: T.Object3D[] = [];
    root.traverse(object => {
      if (object.name === 'totp-camera-teleprompter') teleprompters.push(object);
    });
    expect(teleprompters).toHaveLength(2);

    const controlScreens: T.Object3D[] = [];
    root.traverse(object => {
      if (object.name === 'totp-control-monitor-screen') controlScreens.push(object);
    });
    expect(controlScreens).toHaveLength(4);

    const mainStage = root.getObjectByName('totp-zone-main-stage') as T.Mesh;
    expect((mainStage.material as T.MeshStandardMaterial).map).toBeInstanceOf(T.DataTexture);
    expect(root.getObjectByName('totp-special-christmas')).toBeFalsy();
    expect(root.getObjectByName('totp-special-anniversary')).toBeFalsy();

    const venue = resolveVenueProfile({ type: 'tv_studio' });
    for (const [stage, objectName] of [
      ['main_stage', 'totp-zone-main-stage'],
      ['stage_b', 'totp-zone-stage-b'],
      ['rock_stage', 'totp-zone-rock-stage'],
      ['studio_floor', 'totp-zone-studio-floor'],
    ] as const) {
      const geometry = resolveTotpStudioStageGeometry(stage, venue);
      const deck = root.getObjectByName(objectName)!;
      expect(deck.position.x).toBeCloseTo(geometry.centerX, 4);
      expect(deck.position.z).toBeCloseTo(geometry.centerZ, 4);
    }

    const monitors = root.children.filter((child) => child.name === 'totp-studio-monitor');
    expect(monitors).toHaveLength(3);
    const screens = monitors.map((monitor) => monitor.getObjectByName('totp-studio-monitor-screen'));
    expect(screens.every(Boolean)).toBe(true);
  });

  it('builds the locked guest presenter instead of Alex for guest-host editions', () => {
    const root = new T.Group();
    buildTvStudioProduction(root, resolveVenueProfile({ type: 'tv_studio', presenterKey: 'maya_stone', showVariant: 'guest_host' }));

    const maya = root.getObjectByName('totp-presenter-maya-stone');
    expect(maya).toBeTruthy();
    expect(maya?.userData.presenterKey).toBe('maya_stone');
    expect(maya?.userData.presenterDisplayName).toBe('Maya Stone');
    expect(root.getObjectByName('totp-presenter-alex-rayne')).toBeFalsy();
  });

  it('adds Christmas-only set dressing for Christmas specials', () => {
    const root = new T.Group();
    buildTvStudioProduction(root, resolveVenueProfile({ type: 'tv_studio', showVariant: 'christmas' }));

    const special = root.getObjectByName('totp-special-christmas');
    expect(special).toBeTruthy();
    expect(special?.userData.showVariant).toBe('christmas');
    expect(root.getObjectByName('totp-christmas-tree-topper')).toBeTruthy();
    expect(root.getObjectByName('totp-christmas-present-red')).toBeTruthy();
    expect(root.getObjectByName('totp-special-anniversary')).toBeFalsy();
  });

  it('adds anniversary-only gold set dressing for anniversary specials', () => {
    const root = new T.Group();
    buildTvStudioProduction(root, resolveVenueProfile({ type: 'tv_studio', showVariant: 'anniversary' }));

    const special = root.getObjectByName('totp-special-anniversary');
    expect(special).toBeTruthy();
    expect(special?.userData.showVariant).toBe('anniversary');
    expect(root.getObjectByName('totp-anniversary-header')).toBeTruthy();
    expect(root.getObjectByName('totp-anniversary-emblem')).toBeTruthy();
    expect(root.getObjectByName('totp-special-christmas')).toBeFalsy();
  });

  it('selects a deterministic illuminated set from the replay seed', () => {
    const names = new Set<string>();
    for (let seed = 1; seed <= 9; seed += 1) {
      const root = new T.Group();
      buildTvStudioProduction(root, resolveVenueProfile({ type: 'tv_studio', seed }));
      const set = root.children.find((child) => child.name.startsWith('totp-set-variant-'));
      expect(set).toBeTruthy();
      names.add(set!.name);
    }
    expect(names.size).toBeGreaterThan(1);

    const first = new T.Group();
    const second = new T.Group();
    buildTvStudioProduction(first, resolveVenueProfile({ type: 'tv_studio', seed: 4242 }));
    buildTvStudioProduction(second, resolveVenueProfile({ type: 'tv_studio', seed: 4242 }));
    expect(first.children.find((child) => child.name.startsWith('totp-set-variant-'))?.name)
      .toBe(second.children.find((child) => child.name.startsWith('totp-set-variant-'))?.name);
  });

  it('falls back to Alex Rayne for unknown presenter keys', () => {
    const root = new T.Group();
    buildTvStudioProduction(root, resolveVenueProfile({ type: 'tv_studio', presenterKey: 'unknown_host' }));
    expect(root.getObjectByName('totp-presenter-alex-rayne')).toBeTruthy();
  });

  it('does not add television production props or stage zones to normal gig venues', () => {
    const root = new T.Group();
    buildTvStudioProduction(root, resolveVenueProfile({ type: 'rock_club' }));
    expect(root.children).toHaveLength(0);
  });
});
it('shares rigid crew geometry within one studio while preserving independent animation and shadows', () => {
  const profile = resolveVenueProfile({ type: 'tv_studio' });
  const first = new T.Group(), second = new T.Group();
  buildTvStudioProduction(first, profile);
  buildTvStudioProduction(second, profile);
  const left = first.getObjectByName('totp-operator-left')!;
  const right = first.getObjectByName('totp-operator-right')!;
  const body = (root: T.Object3D) => root.getObjectByName('totp-crew-body') as T.Mesh;
  expect(body(left).geometry).toBe(body(right).geometry);
  expect(body(left).geometry).not.toBe(body(second).geometry);
  expect(body(left).castShadow).toBe(true);
  expect((left.getObjectByName('totp-crew-details') as T.Mesh).castShadow).toBe(false);
  expect(body(left).geometry.attributes.color.count).toBe(body(left).geometry.attributes.position.count);
  expect(left.children.filter(child => child instanceof T.Mesh)).toHaveLength(3);
  const original = right.getObjectByName('totp-camera-operator-head')!.rotation.x;
  left.getObjectByName('totp-camera-operator-head')!.rotation.x = .2;
  expect(right.getObjectByName('totp-camera-operator-head')!.rotation.x).toBe(original);
  expect(left.getObjectByName('totp-crew-body')).not.toBe(right.getObjectByName('totp-crew-body'));
});

describe('TV studio monitor resource lifetime', () => {
  it('updates one studio material once per distinct content and never modifies the backdrop', () => {
    const root = new T.Group();
    buildTvStudioProduction(root, resolveVenueProfile({ type: 'tv_studio' }));
    const screens = root.children.filter(child => child.name === 'totp-studio-monitor')
      .map(child => child.getObjectByName('totp-studio-monitor-screen') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>);
    expect(screens).toHaveLength(3);
    const material = screens[0].material;
    expect(screens.every(screen => screen.material === material)).toBe(true);
    const backdrop = (root.getObjectByName('totp-presenter-backdrop') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>).material;
    expect(backdrop).not.toBe(material);
    const backdropColour = backdrop.color.getHex();
    const initial = new T.Texture(), replacement = new T.Texture();
    const disposed = vi.spyOn(initial, 'dispose');
    const create = vi.fn().mockReturnValueOnce(initial).mockReturnValueOnce(replacement);
    updateTvStudioMonitors(root, 'Artist', 'Track', 'performance', create);
    expect(create).toHaveBeenCalledTimes(1);
    expect(material.map).toBe(initial);
    expect(material.emissiveMap).toBe(initial);
    for (let i = 0; i < 20; i++) updateTvStudioMonitors(root, 'Artist', 'Track', 'performance', create);
    expect(create).toHaveBeenCalledTimes(1);
    expect(disposed).not.toHaveBeenCalled();
    updateTvStudioMonitors(root, 'Artist', 'Track', 'chart', create);
    expect(create).toHaveBeenCalledTimes(2);
    expect(disposed).toHaveBeenCalledTimes(1);
    expect(material.map).toBe(replacement);
    expect(material.emissiveMap).toBe(replacement);
    expect(backdrop.color.getHex()).toBe(backdropColour);
    expect(backdrop.map).toBeNull();
    expect(backdrop.emissiveMap).toBeNull();
  });

  it('keeps separate studios independent and normalizes blank display content', () => {
    const first = new T.Group(), second = new T.Group();
    const profile = resolveVenueProfile({ type: 'tv_studio' });
    buildTvStudioProduction(first, profile);
    buildTvStudioProduction(second, profile);
    const getMaterial = (root: T.Group) => (root.getObjectByName('totp-studio-monitor-screen') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>).material;
    const texture = new T.Texture();
    const create = vi.fn().mockReturnValue(texture);
    updateTvStudioMonitors(first, '', '', '', create);
    updateTvStudioMonitors(first, 'TOP OF THE POPS', 'LIVE FROM LONDON', 'performance', create);
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith('TOP OF THE POPS', 'LIVE FROM LONDON', 'performance');
    expect(getMaterial(first)).not.toBe(getMaterial(second));
    expect(getMaterial(first).map).toBe(texture);
    expect(getMaterial(second).map).toBeNull();
    updateTvStudioMonitors(new T.Group(), 'Artist', 'Track', 'performance', create);
    expect(create).toHaveBeenCalledTimes(1);
  });
});
