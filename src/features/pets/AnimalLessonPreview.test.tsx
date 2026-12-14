import { cleanup,render,screen } from "@testing-library/react";
import { afterEach,describe,expect,it } from "vitest";
import { ANIMAL_LESSONS } from "./animalLessons";
import { ANIMAL_SKILL_PLAN } from "./animalSkillPlan";
import { AnimalLessonPreview } from "./AnimalLessonPreview";
afterEach(cleanup);
describe("animal PooTube preview",()=>{
  it("provides two distinct fictional lessons for each pilot skill",()=>{
    expect(ANIMAL_LESSONS).toHaveLength(6);
    expect(new Set(ANIMAL_LESSONS.map(l=>l.key)).size).toBe(6);
    for(const slug of ["animal_basic_care","animal_nutrition","animal_behaviour"]){
      expect(ANIMAL_SKILL_PLAN.some(s=>s.slug===slug)).toBe(true);
      expect(ANIMAL_LESSONS.filter(l=>l.slug===slug)).toHaveLength(2);
    }
  });
  it("shows lesson topics without external links or reward actions",()=>{
    const {container}=render(<AnimalLessonPreview/>);
    container.querySelector("details")!.open=true;
    expect(screen.getAllByRole("article")).toHaveLength(6);
    expect(screen.getByText("Preparing for Your First Companion")).toBeTruthy();
    expect(screen.getByText("Fictional in-game lesson previews. Watching and XP are not enabled.")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    expect(container.querySelector("a,iframe,video")).toBeNull();
  });
});
