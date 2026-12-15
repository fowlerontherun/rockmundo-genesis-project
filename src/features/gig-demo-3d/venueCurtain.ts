import * as T from "three";
import type { VenueProfile } from "./venueProfile";

export function curtainOpening(at: number, entry: number | undefined, exit: number | undefined, reduced: boolean): number {
  if (entry === undefined || !Number.isFinite(at)) return 1;
  const ease = (n: number) => { const t = Math.max(0, Math.min(1, n)); return t * t * (3 - 2 * t); };
  if (exit !== undefined && at >= exit) return reduced ? 0 : 1 - ease((at - exit) / 3000);
  return reduced ? Number(at >= entry) : ease((at - entry + 2500) / 2500);
}

export function buildFrontCurtain(scene: T.Scene, p: VenueProfile) {
  if (p.outdoor || p.kind !== "theatre") return null;
  const group = new T.Group();
  group.name = "animated-front-curtain";
  const width = p.stageWidth / 2;
  const height = p.rigHeight - p.stageHeight;
  const material = new T.MeshStandardMaterial({ color: "#64233a", roughness: .96, side: T.DoubleSide });
  const panels = [-1, 1].map(side => {
    const geometry = new T.PlaneGeometry(width, height, 36, 1);
    const position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) position.setZ(i, Math.sin(position.getX(i) * 9) * .09);
    geometry.computeVertexNormals();
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(side * width / 2, p.stageHeight + height / 2, .53);
    group.add(mesh);
    return { side, mesh };
  });
  scene.add(group);
  return (opening: number) => {
    const open = Math.max(0, Math.min(1, opening));
    const remaining = 1 - open * .92;
    for (const { side, mesh } of panels) {
      mesh.scale.x = remaining;
      mesh.position.x = side * (width - width * remaining / 2);
      mesh.visible = open < .995;
    }
  };
}
