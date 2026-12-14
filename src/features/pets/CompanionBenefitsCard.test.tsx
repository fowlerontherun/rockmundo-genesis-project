import { cleanup,render,screen,within } from "@testing-library/react";
import { afterEach,describe,expect,it,vi } from "vitest";
import { parseCompanionBenefitStatus,type CompanionBenefitStatus } from "./companionBenefits";
import { CompanionBenefitsCard } from "./CompanionBenefitsCard";
import { PetManagementPanel } from "./PetManagementPanel";
import type { OwnedPet } from "./petManagement";

afterEach(cleanup);
const receipt={earned_at:"2026-12-14T12:00:00Z",happiness:1,mood:0,stress:-1};
const status:CompanionBenefitStatus={status:"cooldown",next_reward_at:"2026-12-15T12:00:00Z",last_reward:receipt};
describe("companion benefits",()=>{
  it("accepts only bounded, server-confirmed receipts",()=>{
    expect(parseCompanionBenefitStatus(status)).toEqual(status);
    expect(parseCompanionBenefitStatus({status:"disabled",next_reward_at:null,last_reward:null})).toBeDefined();
    for(const invalid of [null,{}, {...status,last_reward:{...receipt,happiness:5}}, {...status,last_reward:{...receipt,stress:1}}, {...status,last_reward:null}, {...status,next_reward_at:"invalid"}, {...status,next_reward_at:receipt.earned_at}, {...status,status:"within_limit"}]) expect(parseCompanionBenefitStatus(invalid)).toBeUndefined();
  });
  it("shows actual clamped deltas and cooldown instead of promised maximums",()=>{
    render(<CompanionBenefitsCard benefit={status}/>);
    const card=screen.getByRole("region",{name:"Companion benefits"});
    expect(within(card).getByText("+1")).toBeTruthy();
    expect(within(card).getByText("0")).toBeTruthy();
    expect(within(card).getByText("-1")).toBeTruthy();
    expect(within(card).getByText("Daily companion reward already earned.")).toBeTruthy();
    expect(card.querySelector('time[datetime="2026-12-15T12:00:00Z"]')).toBeTruthy();
  });
  it("shows confirmed fatigue recovery and preserves older receipts without inventing gains",()=>{
    const updated={...status,last_reward:{...receipt,fatigue:-2}};
    expect(parseCompanionBenefitStatus(updated)).toEqual(updated);
    expect(parseCompanionBenefitStatus({...status,last_reward:{...receipt,fatigue:-3}})).toBeUndefined();
    expect(parseCompanionBenefitStatus({...status,last_reward:{...receipt,fatigue:null}})).toBeUndefined();
    const {rerender}=render(<CompanionBenefitsCard benefit={updated}/>);
    expect(screen.getByText("Fatigue")).toBeTruthy();
    expect(screen.getByText("-2")).toBeTruthy();
    rerender(<CompanionBenefitsCard benefit={status}/>);
    expect(screen.queryByText("Fatigue")).toBeNull();
  });
  it("does not promise rewards when status is missing or disabled",()=>{
    const {rerender}=render(<CompanionBenefitsCard/>);
    expect(screen.getByText("Benefit status unavailable — refresh to check.")).toBeTruthy();
    expect(screen.queryByText("Happiness")).toBeNull();
    rerender(<CompanionBenefitsCard benefit={{status:"disabled",next_reward_at:null,last_reward:null}}/>);
    expect(screen.getByText("Companion rewards are not enabled.")).toBeTruthy();
    rerender(<CompanionBenefitsCard benefit={{status:"wellness_cap",next_reward_at:null,last_reward:null}}/>);
    expect(screen.getByText("Daily wellness limit reached.")).toBeTruthy();
  });
  it("displays one profile-wide card without blocking free care",()=>{
    const pet:OwnedPet={id:"a",profile_id:"profile",breed_id:"hamster:syrian",name:"Ziggy",adopted_at:receipt.earned_at,care_status:"approved_home",welfare:{nutrition:100,happiness:100,bond:50,feed_ready:true,play_ready:true}};
    render(<PetManagementPanel enabled pets={[pet,{...pet,id:"b",name:"Bowie"}]} companionBenefit={status} loading={false} failed={false} refresh={vi.fn()} adopt={vi.fn()} rename={vi.fn()} performCare={vi.fn()}/>);
    expect(screen.getAllByRole("region",{name:"Companion benefits"})).toHaveLength(1);
    for(const button of screen.getAllByRole("button",{name:"Play"}))expect((button as HTMLButtonElement).disabled).toBe(false);
  });
});
