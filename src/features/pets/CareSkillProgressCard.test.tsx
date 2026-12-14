import { cleanup,render,screen } from "@testing-library/react";
import { afterEach,describe,expect,it } from "vitest";
import { parseCareSkillStatus,type CareSkillStatus } from "./careSkillStatus";
import { CareSkillProgressCard } from "./CareSkillProgressCard";
afterEach(cleanup);
const sample:CareSkillStatus={rewards_enabled:true,skills:[
  {slug:"animal_basic_care",max_level:20,status:"learning",progress:{level:3,xp:20,required_xp:100}},
  {slug:"animal_nutrition",max_level:20,status:"locked",progress:null},
  {slug:"animal_behaviour",max_level:20,status:"disabled",progress:null},
]};
describe("care skill progress",()=>{
  it("validates all three rows and rejects contradictory progress",()=>{
    expect(parseCareSkillStatus(sample)).toEqual(sample);
    expect(parseCareSkillStatus({...sample,skills:sample.skills.slice(0,2)})).toBeUndefined();
    expect(parseCareSkillStatus({...sample,skills:[sample.skills[0],sample.skills[0],sample.skills[2]]})).toBeUndefined();
    expect(parseCareSkillStatus({...sample,skills:[{...sample.skills[0],progress:{level:3,xp:101,required_xp:100}},...sample.skills.slice(1)]})).toBeUndefined();
    expect(parseCareSkillStatus({...sample,skills:[{...sample.skills[0],status:"mastered"},...sample.skills.slice(1)]})).toBeUndefined();
  });
  it("shows actual levels, progress and locked requirements",()=>{
    render(<CareSkillProgressCard data={sample}/>);
    expect(screen.getByText("Level 3 / 20")).toBeTruthy();
    expect(screen.getByText("20 / 100 XP")).toBeTruthy();
    expect(screen.getByRole("progressbar",{name:"Basic Animal Care XP"})).toBeTruthy();
    expect(screen.getByText("Requirements: Basic Animal Care level 5")).toBeTruthy();
    expect(screen.getByText("Not enabled")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("never invents XP when status is missing or disabled",()=>{
    const {rerender}=render(<CareSkillProgressCard/>);
    expect(screen.getByText("Skill progress unavailable — refresh to check.")).toBeTruthy();
    rerender(<CareSkillProgressCard data={{...sample,rewards_enabled:false}}/>);
    expect(screen.getByText("Care skill XP is not enabled.")).toBeTruthy();
  });
});
