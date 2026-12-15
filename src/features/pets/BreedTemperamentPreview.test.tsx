import { cleanup,render,screen } from "@testing-library/react";
import { afterEach,describe,expect,it } from "vitest";
import { PET_BREEDS } from "./catalog";
import { PET_PERSONALITIES } from "./petPersonality";
import { getBreedTemperamentPreview } from "./breedTemperament";
import { BreedTemperamentPreview } from "./BreedTemperamentPreview";
afterEach(cleanup);
describe("breed temperament preview",()=>{
  it("covers all fifty breeds with seven possible traits",()=>{
    expect(PET_BREEDS).toHaveLength(50);
    for(const breed of PET_BREEDS){
      const preview=getBreedTemperamentPreview(breed.id)!;
      expect(Object.keys(preview.weights).sort()).toEqual(Object.keys(PET_PERSONALITIES).sort());
      expect(Object.values(preview.weights).every(w=>Number.isInteger(w)&&w>0)).toBe(true);
      if(preview.favoured){
        expect(new Set(preview.favoured).size).toBe(2);
        expect(Object.values(preview.weights).reduce((a,b)=>a+b,0)).toBe(100);
        for(const trait of preview.favoured)expect(preview.weights[trait]).toBe(20);
      }else expect(Object.values(preview.weights)).toEqual(Array(7).fill(1));
    }
    expect(PET_BREEDS.filter(b=>getBreedTemperamentPreview(b.id)?.favoured)).toHaveLength(47);
  });
  it("preserves uniform Syrian and mixed-breed previews and rejects unknown breeds",()=>{
    for(const id of ["hamster:syrian","dog:mixed","rabbit:mixed"])expect(getBreedTemperamentPreview(id)?.favoured).toBeNull();
    expect(getBreedTemperamentPreview("unknown")).toBeUndefined();
    expect(getBreedTemperamentPreview("__proto__")).toBeUndefined();
  });
  it("shows the fictional preview only, with no assignment actions",()=>{
    const {container}=render(<BreedTemperamentPreview breedId="dog:border-collie"/>);
    container.querySelector("details")!.open=true;
    expect(screen.getByText("Curious and Energetic slightly favoured.")).toBeTruthy();
    expect(screen.getAllByText("20%")).toHaveLength(2);
    expect(screen.getAllByText("12%")).toHaveLength(5);
    expect(screen.getByText(/Fictional game balance/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
