import { cleanup,render,screen,within } from "@testing-library/react";
import { afterEach,describe,expect,it } from "vitest";
import { ANIMAL_SKILL_PLAN,missingAnimalSkillPrerequisites } from "./animalSkillPlan";
import { AnimalSkillPlanPreview } from "./AnimalSkillPlanPreview";
afterEach(cleanup);
describe("animal skill plan",()=>{
  it("defines sixteen unique stable skill identifiers and acyclic prerequisites",()=>{
    expect(ANIMAL_SKILL_PLAN).toHaveLength(16);
    const seen=new Set<string>();
    for(const skill of ANIMAL_SKILL_PLAN){
      expect(skill.slug).toMatch(/^animal_[a-z_]+$/);
      expect(seen.has(skill.slug)).toBe(false);
      expect(skill.routes.length).toBeGreaterThan(0);
      for(const req of skill.prerequisites){
        expect(seen.has(req.slug)).toBe(true);
        expect(req.level).toBeGreaterThan(0);
        expect(req.level).toBeLessThanOrEqual(100);
      }
      seen.add(skill.slug);
    }
  });
  it("requires all prerequisite levels and rejects missing or invalid progress",()=>{
    const skill=ANIMAL_SKILL_PLAN.find(s=>s.slug==="animal_breeding")!;
    expect(missingAnimalSkillPrerequisites(skill,{})).toHaveLength(3);
    expect(missingAnimalSkillPrerequisites(skill,{animal_genetics:15,animal_first_aid:10,animal_handling:9})).toEqual([{slug:"animal_handling",level:10}]);
    expect(missingAnimalSkillPrerequisites(skill,{animal_genetics:15,animal_first_aid:10,animal_handling:10})).toHaveLength(0);
    expect(missingAnimalSkillPrerequisites(skill,{animal_genetics:Infinity,animal_first_aid:NaN,animal_handling:10})).toHaveLength(2);
  });
  it("keeps future species and advanced skills distinct and does not offer learning actions",()=>{
    const {container}=render(<AnimalSkillPlanPreview/>);
    const details=container.querySelector("details")!;
    expect(details.open).toBe(false);
    details.open=true;
    expect(within(screen.getByRole("region",{name:"Foundations"})).getByText("Basic Animal Care")).toBeTruthy();
    expect(within(screen.getByRole("region",{name:"Advanced skills"})).getByText("Animal Breeding")).toBeTruthy();
    expect(within(screen.getByRole("region",{name:"Future species"})).getByText("Horse Riding")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("Planned learning pathways only. Skills, enrolment and XP are not enabled yet.")).toBeTruthy();
  });
});
