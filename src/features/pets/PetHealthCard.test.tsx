import { render,screen,fireEvent,waitFor,cleanup } from "@testing-library/react";
import { afterEach,describe,it,expect,vi } from "vitest";
import { PetManagementPanel,type PetManagementProps } from "./PetManagementPanel";
import { parsePetHealth,canPerformPetCare,type OwnedPet } from "./petManagement";

afterEach(cleanup);
const health={health:100,energy:80,wellness_check_ready:true,last_wellness_check_at:null};
const pet:OwnedPet={id:"pet",profile_id:"profile",breed_id:"hamster:syrian",name:"Bowie",adopted_at:"2026-12-01",care_status:"approved_home",health,welfare:{nutrition:80,happiness:80,bond:2,feed_ready:true,play_ready:true}};
const props=():PetManagementProps=>({enabled:true,pets:[pet],loading:false,failed:false,refresh:vi.fn(),adopt:vi.fn(),rename:vi.fn(),performCare:vi.fn().mockResolvedValue(true)});
describe("pet health",()=>{
  it("rejects invalid health data",()=>{
    expect(parsePetHealth(health)).toEqual(health);
    for(const value of [null,{}, {...health,health:101},{...health,energy:-1},{...health,wellness_check_ready:"true"},{...health,last_wellness_check_at:"not-a-date"}]) expect(parsePetHealth(value)).toBeUndefined();
    expect(canPerformPetCare({...pet,health:undefined},"wellness_check")).toBe(false);
  });
  it("displays server energy and records a confirmed wellness check",async()=>{
    const p=props();render(<PetManagementPanel {...p}/>);
    expect((screen.getByRole("progressbar",{name:"Energy"}) as HTMLProgressElement).value).toBe(80);
    expect((screen.getByRole("progressbar",{name:"Health"}) as HTMLProgressElement).value).toBe(100);
    fireEvent.click(screen.getByRole("button",{name:"Wellness check",exact:true}));
    await waitFor(()=>expect(p.performCare).toHaveBeenCalledWith({petId:"pet",action:"wellness_check"}));
    expect(await screen.findByText("Wellness check recorded.")).toBeTruthy();
  });
  it("does not permit checks during boarding, cooldown or missing health data",()=>{
    const p=props();
    const {rerender}=render(<PetManagementPanel {...p} pets={[{...pet,care_status:"temporary_boarding"}]}/>);
    const disabled=()=>expect((screen.getByRole("button",{name:"Wellness check",exact:true}) as HTMLButtonElement).disabled).toBe(true);
    disabled();rerender(<PetManagementPanel {...p} pets={[{...pet,health:undefined}]}/>);disabled();
    rerender(<PetManagementPanel {...p} pets={[{...pet,health:{...health,wellness_check_ready:false}}]}/>);disabled();
    expect(p.performCare).not.toHaveBeenCalled();
  });
  it("does not claim a check succeeded if the server returns false",async()=>{
    const p=props();p.performCare=vi.fn().mockResolvedValue(false);
    render(<PetManagementPanel {...p}/>);
    fireEvent.click(screen.getByRole("button",{name:"Wellness check",exact:true}));
    expect(await screen.findByText("Care is on cooldown. Check the updated statistics.")).toBeTruthy();
    expect(screen.queryByText("Wellness check recorded.")).toBeNull();
  });
});
