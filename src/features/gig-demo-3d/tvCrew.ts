import * as T from 'three';

const cameraNames = ['pedestal-left', 'pedestal-right', 'handheld', 'shoulder-left', 'stage-b'];
const phases = [0, 1.8, 3.3, 4.6, 5.7];
const operatorNames = ['left', 'right', 'handheld', 'shoulder-left', 'stage-b', 'jib'];
const idleNames = ['camera-assistant-left', 'camera-assistant-right', 'floor-manager', 'floor-assistant',
  'boom-operator', 'producer', 'lighting-tech', 'sound-tech', 'runner', 'stagehand'];

// The production rig lives for one venue. Bind once, including duplicate crew names.
export function bindTvCrew(studio: T.Object3D) {
  const nodes = new Map<string, T.Object3D>();
  const idle: { crew: T.Object3D; index: number; head?: T.Object3D }[] = [];
  const screens: T.MeshStandardMaterial[] = [];
  studio.traverse(node => {
    if (node.name && !nodes.has(node.name)) nodes.set(node.name, node);
    if (node.userData.crew) {
      const index = idleNames.findIndex(name => node.name === 'totp-' + name);
      if (index >= 0) idle.push({ crew: node, index, head: node.getObjectByName('totp-camera-operator-head') });
    }
    if (node.name === 'totp-control-monitor-screen' && node instanceof T.Mesh &&
        node.material instanceof T.MeshStandardMaterial) screens.push(node.material);
  });
  const cameras = cameraNames.map((name, index) => {
    const camera = nodes.get('totp-camera-' + name);
    return { camera, head: camera?.children.find(child => child.name.includes('camera-head')), phase: phases[index] };
  });
  const operators = operatorNames.map(name => nodes.get('totp-operator-' + name));
  const handheld = nodes.get('totp-camera-handheld');
  const jibHead = nodes.get('totp-camera-jib-head');
  const boomRig = nodes.get('totp-boom-rig');
  const world = new T.Vector3();

  return (t: number, reduced: boolean, stageWidth: number, targetX: number, targetZ: number, liftJib: boolean) => {
    if (handheld) {
      handheld.position.x = stageWidth * .24 + (reduced ? 0 : Math.sin(t * .34) * .12);
      handheld.position.z = 2.4 + (reduced ? 0 : Math.cos(t * .27) * .08);
    }
    for (const { camera, head, phase } of cameras) {
      if (!camera || !head) continue;
      camera.getWorldPosition(world);
      const desired = Math.atan2(world.x - targetX, world.z - targetZ) - camera.rotation.y;
      head.rotation.y = desired + (reduced ? 0 : Math.sin(t * .22 + phase) * .025);
      head.rotation.x = reduced ? 0 : Math.sin(t * .18 + phase) * .012;
    }
    if (jibHead) {
      jibHead.rotation.y = reduced ? 0 : Math.sin(t * .2) * .18;
      jibHead.rotation.x = reduced ? 0 : -.08 + Math.sin(t * .16 + .8) * .05;
      const jibBaseY = Number(jibHead.userData.baseY ?? jibHead.position.y);
      jibHead.userData.baseY = jibBaseY;
      jibHead.position.y = jibBaseY + (!reduced && liftJib ? Math.sin(t * .24) * .025 : 0);
    }

    operators.forEach((operator, index) => {
      if (!operator) return;
      operator.getWorldPosition(world);
      const dx = targetX - world.x;
      const dz = targetZ - world.z;
      const desired = Math.atan2(dx, dz);
      operator.rotation.y = desired + (reduced ? 0 : Math.sin(t * .19 + index) * .025);
      operator.rotation.z = reduced ? 0 : Math.sin(t * .65 + index * 1.7) * .01;
    });

    for (const { crew, index, head } of idle) {
      const baseYaw = Number(crew.userData.baseYaw ?? crew.rotation.y);
      crew.rotation.y = baseYaw + (reduced ? 0 : Math.sin(t * (.16 + index * .004) + index * .74) * .055);
      crew.rotation.z = reduced ? 0 : Math.sin(t * .52 + index * 1.13) * .008;
      crew.position.y = reduced ? 0 : Math.max(0, Math.sin(t * .9 + index * .66)) * .006;
      if (head) {
        head.rotation.y = reduced ? 0 : Math.sin(t * .24 + index * .81) * .06;
        head.rotation.x = reduced ? 0 : Math.sin(t * .31 + index * .47) * .018;
      }
    }
    if (boomRig) {
      const baseYaw = Number(boomRig.userData.baseYaw ?? 0);
      boomRig.rotation.y = baseYaw + (reduced ? 0 : Math.sin(t * .18) * .025);
      boomRig.rotation.z = reduced ? 0 : Math.sin(t * .23 + .7) * .008;
    }

    screens.forEach((material, screenIndex) => {
      material.emissiveIntensity = reduced ? .72 : .62 + (Math.sin(t * .7 + screenIndex * 1.4) * .5 + .5) * .28;
    });
  };
}
