import { cleanup,render,screen } from "@testing-library/react";
import { afterEach,describe,expect,it } from "vitest";
import { PET_BREEDS } from "./catalog";
import { ANIMAL_TRAINING_PLAN,getSpeciesTrainingPlan,getTrainingLearningSkill } from "./animalTrainingPlan";
import { SpeciesTrainingPreview } from "./SpeciesTrainingPreview";
afterEach(cleanup);
describe("species training plan",()=>{
  it("covers each catalogue species with unique activities and valid skill references",()=>{
    expect(ANIMAL_TRAINING_PLAN).toHaveLength(15);
    expect(new Set(ANIMAL_TRAINING_PLAN.map(a=>a.id)).size).toBe(15);
    for(const species of new Set(PET_BREEDS.map(b=>b.species))){
      const activities=getSpeciesTrainingPlan(species);
      expect(activities).toHaveLength(3);
      for(const a of activities){
        expect(a.id.startsWith(species+":")).toBe(true);
        expect(getTrainingLearningSkill(a)).toBeDefined();
        expect(a.welfare.length).toBeGreaterThan(10);
      }
    }
  });
  it("shows selected species only and does not expose play or reward actions",()=>{
    const {container,rerender}=render(<SpeciesTrainingPreview species="dog"/>);
    container.querySelector("details")!.open=true;
    expect(screen.getByText("Reward-based cue practice")).toBeTruthy();
    expect(screen.getAllByRole("article")).toHaveLength(3);
    expect(screen.queryByText("Burrow exploration")).toBeNull();
    rerender(<SpeciesTrainingPreview species="hamster"/>);
    expect(screen.getByText("Burrow exploration")).toBeTruthy();
    expect(screen.queryByText("Reward-based cue practice")).toBeNull();
    expect(screen.getByText(/ordinary play progression remains unchanged/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    expect(container.querySelector("a,form")).toBeNull();
  });
});
