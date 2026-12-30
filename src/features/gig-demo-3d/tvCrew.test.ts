import * as T from 'three';
import { expect, it, vi } from 'vitest';
import { bindTvCrew } from './tvCrew';
import { buildTvStudioProduction } from './tvStudioProduction';
import { resolveVenueProfile } from './venueProfile';

it('aims after moving, switches stages and restores reduced motion without scanning the studio again', () => {
  const root = new T.Group();
  const profile = resolveVenueProfile({ type: 'tv_studio' });
  buildTvStudioProduction(root, profile);
  const update = bindTvCrew(root);
  const camera = root.getObjectByName('totp-camera-handheld')!;
  const head = camera.getObjectByName('totp-handheld-camera-head')!;
  const jib = root.getObjectByName('totp-camera-jib-head')!;
  const base = jib.position.y;
  const runner = root.getObjectByName('totp-runner')!;
  const screen = root.getObjectByName('totp-control-monitor-screen') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
  const traverse = vi.spyOn(root, 'traverse');
  const lookup = vi.spyOn(root, 'getObjectByName');
  for (let t = 1; t <= 120; t++) update(t, false, profile.stageWidth, 0, -3, true);
  expect(jib.position.y).not.toBe(base);
  expect(runner.rotation.z).not.toBe(0);
  expect(head.rotation.y + camera.rotation.y).toBeCloseTo(
    Math.atan2(camera.position.x, camera.position.z + 3) + Math.sin(120 * .22 + 3.3) * .025, 9);
  update(121, true, profile.stageWidth, 7, -1, true);
  expect(head.rotation.y + camera.rotation.y).toBeCloseTo(Math.atan2(camera.position.x - 7, camera.position.z + 1), 9);
  expect(jib.position.y).toBe(base);
  expect(runner.rotation.z).toBe(0);
  expect(screen.material.emissiveIntensity).toBe(.72);
  expect(traverse).not.toHaveBeenCalled();
  expect(lookup).not.toHaveBeenCalled();
});
