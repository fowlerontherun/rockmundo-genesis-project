import * as T from "three";
import type { VenueProfile } from "./venueProfile";

export function backstageLayout(p: VenueProfile) {
  if (p.kind === "tv_studio" || p.production === "portable" || p.kind === "park_bandstand") return null;
  const wing = p.production === "touring";
  const half = p.stageWidth / 2;
  const x = half + (wing ? 3.25 : 1.65);
  const z = .65 - p.stageDepth + .7;
  return { x, z, wing, caseCount: wing ? 3 : 1, style: p.outdoor || p.kind === "festival_tent" ? "touring" : p.kind === "theatre" ? "theatre" : "house" };
}

/** Decorative staging only. Keep the main deck and existing stair lanes clear. */
export function buildVenueBackstage(root: T.Group, p: VenueProfile) {
  const layout = backstageLayout(p);
  if (!layout) return;
  const group = new T.Group();
  group.name = "venue-backstage-dressing";
  group.userData.style = layout.style;
  root.add(group);
  const black = new T.MeshStandardMaterial({ color: "#20252b", roughness: .85 });
  const metal = new T.MeshStandardMaterial({ color: "#899099", metalness: .65, roughness: .4 });
  const fabric = new T.MeshStandardMaterial({ color: layout.style === "theatre" ? "#462333" : "#171b22", roughness: 1 });
  const glow = new T.MeshStandardMaterial({ color: "#d5eac9", emissive: "#89b77a", emissiveIntensity: .65 });
  const box = (name: string, size: [number, number, number], pos: [number, number, number], material: T.Material) => {
    const mesh = new T.Mesh(new T.BoxGeometry(...size), material);
    mesh.name = name; mesh.position.set(...pos); group.add(mesh); return mesh;
  };
  for (const side of [-1, 1]) {
    const x = side * layout.x;
    const floor = layout.wing ? p.stageHeight : 0;
    for (let i = 0; i < layout.caseCount; i++) {
      const z = layout.z + i * .82;
      box("backstage-flight-case", [.72, .64, .65], [x, floor + .32, z], black);
      for (const dy of [.055, .585]) box("flight-case-metal-edge", [.75, .045, .68], [x, floor + dy, z], metal);
      box("flight-case-handle", [.22, .08, .025], [x, floor + .34, z + .339], metal);
    }
    // A short side masking panel, parallel to the route rather than across it.
    const height = Math.min(2.5, p.rigHeight - p.stageHeight);
    const screenX = side * (layout.x + .6);
    box("backstage-masking-panel", [.08, height, 1.15], [screenX, floor + height / 2, layout.z], fabric);
    box("backstage-marker", [.12, .17, .42], [screenX, floor + height + .08, layout.z], glow);
  }
}
