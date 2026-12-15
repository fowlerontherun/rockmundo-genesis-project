import { describe, expect, it } from "vitest";
import * as T from "three";
import { backstageLayout, buildVenueBackstage } from "./venueBackstage";
import { resolveVenueProfile } from "./venueProfile";

describe("venue backstage dressing", () => {
  it("excludes portable stages and TV studios", () => {
    expect(backstageLayout(resolveVenueProfile({ type: "street_corner" }))).toBeNull();
    expect(backstageLayout(resolveVenueProfile({ type: "tv_studio" }))).toBeNull();
  });
  it("scales equipment storage and places cases outside the main deck", () => {
    for (const type of ["rock_club", "theatre", "stadium", "festival_stage"]) {
      const p = resolveVenueProfile({ type });
      const layout = backstageLayout(p)!;
      expect(layout.x - .375).toBeGreaterThan(p.stageWidth / 2);
      expect(layout.caseCount).toBe(p.production === "touring" ? 3 : 1);
      const root = new T.Group();
      buildVenueBackstage(root, p);
      const group = root.getObjectByName("venue-backstage-dressing")!;
      expect(group.children.filter(child => child.name === "backstage-flight-case")).toHaveLength(layout.caseCount * 2);
      group.traverse(obj => {
        if (obj instanceof T.Mesh) obj.geometry.dispose();
      });
      const materials = new Set<T.Material>();
      group.traverse(obj => {
        if (obj instanceof T.Mesh && !Array.isArray(obj.material)) materials.add(obj.material);
      });
      materials.forEach(material => material.dispose());
    }
  });
});