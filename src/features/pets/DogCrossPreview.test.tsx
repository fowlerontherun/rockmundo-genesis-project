import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { DogCrossPreview } from "./DogCrossPreview";
import { DogPortrait, hasDogPortrait } from "./DogPortrait";
import crosses from "./dogCrosses.json";

it("matches every private pairing and renders a distinct local portrait", () => {
  const sql = readFileSync("supabase/proposals/animal_kingdom_dog_crosses.sql", "utf8");
  const portraits = new Set<string>();
  const pairs = new Set<string>();
  for (const { shape, coat, name } of crosses) {
    expect(sql).toContain("('" + shape + "','" + coat + "','" + name + "')");
    expect(hasDogPortrait(shape) && hasDogPortrait(coat)).toBe(true);
    expect(shape).not.toBe(coat);
    pairs.add([shape, coat].sort().join("/"));
    const svg = renderToStaticMarkup(<DogPortrait breedId={shape} coatBreedId={coat} name="Cross" />);
    expect(svg).toContain("<svg");
    expect(svg).not.toContain("<image");
    portraits.add(svg);
    const alternate = renderToStaticMarkup(<DogPortrait breedId={coat} coatBreedId={shape} name="Cross" />);
    expect(alternate).toContain("<svg");
    portraits.add(alternate);
  }
  expect(pairs.size).toBe(32);
  expect(portraits.size).toBe(64);
  expect(renderToStaticMarkup(<DogCrossPreview />)).toContain("Poodle × Labrador Retriever");
});
